import type { Color, PieceSymbol } from 'chess.js'
import type { EngineLine } from '../engine/uci'
import { openPosition } from '../lib/chess960'
import { winPercent } from '../lib/review'
import { attackersOf } from '../lib/tacticalMotifs'

export const MAIA_TENSOR_PLANES = 112
export const MAIA_TENSOR_SIZE = MAIA_TENSOR_PLANES * 8 * 8

const PIECE_ORDER: readonly PieceSymbol[] = ['p', 'n', 'b', 'r', 'q', 'k']
const PIECE_VALUE: Record<PieceSymbol, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 100 }
const FILES = 'abcdefgh'

/**
 * Encodes a chess position into the standard Lc0 / Maia 112-plane [1, 112, 8, 8] Float32 tensor
 * oriented from the perspective of the side to move.
 */
export function encodeMaiaInput(fen: string, chess960 = false): Float32Array {
  const tensor = new Float32Array(MAIA_TENSOR_SIZE)
  const board = openPosition(fen, chess960)
  const turn = board.turn()
  const opp: Color = turn === 'w' ? 'b' : 'w'
  const flipRank = turn === 'b'

  // Plane layout for current board (slice 0 of 8 history frames):
  // 0..5 = us (P, N, B, R, Q, K), 6..11 = them (p, n, b, r, q, k)
  const grid = board.board()
  for (let r = 0; r < 8; r++) {
    for (let f = 0; f < 8; f++) {
      const cell = grid[r][f]
      if (!cell) continue
      const pieceIdx = PIECE_ORDER.indexOf(cell.type)
      if (pieceIdx < 0) continue
      const plane = (cell.color === turn ? 0 : 6) + pieceIdx
      const rankIdx = flipRank ? r : 7 - r
      tensor[plane * 64 + rankIdx * 8 + f] = 1
    }
  }

  // Castling rights planes (104..107)
  const parts = fen.split(' ')
  const castling = parts[2] ?? '-'
  const usRights = turn === 'w' ? ['Q', 'K'] : ['q', 'k']
  const themRights = opp === 'w' ? ['Q', 'K'] : ['q', 'k']
  const fillPlane = (plane: number, value: number) => {
    tensor.fill(value, plane * 64, (plane + 1) * 64)
  }
  if (castling.includes(usRights[0])) fillPlane(104, 1)
  if (castling.includes(usRights[1])) fillPlane(105, 1)
  if (castling.includes(themRights[0])) fillPlane(106, 1)
  if (castling.includes(themRights[1])) fillPlane(107, 1)

  // Plane 108: side to move (1 if Black to move)
  if (turn === 'b') fillPlane(108, 1)

  // Plane 109: fifty-move halfmove clock normalized
  const halfmove = Number(parts[4] ?? 0)
  if (Number.isFinite(halfmove) && halfmove > 0) {
    fillPlane(109, Math.min(1, halfmove / 100))
  }

  // Plane 111: all-ones board boundary plane
  fillPlane(111, 1)
  return tensor
}

export type HumanMoveEstimate = {
  uci: string
  san: string
  probability: number // 0..1 summing to 1 across legal moves
  engineWinPct?: number // 0..100 from side-to-move perspective
  quadrant: 'natural-best' | 'hidden-brilliancy' | 'human-trap' | 'unlikely-mistake'
}

/**
 * Calibrated human-move likelihood model inspired by Maia Chess (1100–1900 Elo).
 * Scores every legal move on human perceptual salience (recaptures, checks, center control,
 * natural development, castling, piece-value trades) blended with rating-scaled tactical awareness.
 */
export function estimateHumanMoveProbabilities(
  fen: string,
  elo: number,
  engineLines: readonly EngineLine[] = [],
  chess960 = false,
): HumanMoveEstimate[] {
  const board = openPosition(fen, chess960)
  const turn = board.turn()
  const opp: Color = turn === 'w' ? 'b' : 'w'
  const legal = board.board().flat().flatMap((cell) =>
    cell && cell.color === turn ? board.moves({ square: cell.square, verbose: true }) : [],
  )
  if (!legal.length) return []

  const engineScoreByUci = new Map<string, number>()
  let bestEngineWin = 50
  for (const line of engineLines) {
    const first = line.moves[0]
    if (!first || engineScoreByUci.has(first)) continue
    const wp = winPercent(line.score, turn)
    engineScoreByUci.set(first, wp)
    if (wp > bestEngineWin) bestEngineWin = wp
  }

  // Elo skill weight (0.28 at 1100 -> 0.82 at 1900)
  const skill = Math.max(0.22, Math.min(0.88, (elo - 800) / 1350))
  const fullMove = Number(fen.split(' ')[5] ?? 1)
  const logits: number[] = []

  for (const m of legal) {
    let score = 0
    const toFile = FILES.indexOf(m.to[0])
    const toRank = Number(m.to[1]) - 1
    const fromRank = Number(m.from[1]) - 1

    // Center proximity bonus
    const centerDist = Math.abs(toFile - 3.5) + Math.abs(toRank - 3.5)
    score += (3.5 - centerDist) * 0.34

    // Natural opening principles (castling, developing minor pieces, central pawns)
    if (m.san === 'O-O' || m.san === 'O-O-O') score += 1.65
    if (fullMove <= 12) {
      const homeRank = turn === 'w' ? 0 : 7
      if ((m.piece === 'n' || m.piece === 'b') && fromRank === homeRank && toRank !== homeRank) {
        score += 1.15
      }
      if (m.piece === 'p' && (m.to[0] === 'd' || m.to[0] === 'e') && (toRank === 3 || toRank === 4)) {
        score += 1.05
      }
      if (m.piece === 'k' && !m.san.startsWith('O-O')) score -= 1.2
      if (m.piece === 'q' && fullMove <= 5) score -= 0.35
    }

    // Human perceptual magnets: captures, promotions, checks
    if (m.captured) {
      const tradeGain = PIECE_VALUE[m.captured] - PIECE_VALUE[m.piece] * 0.45
      score += 0.9 + Math.max(-0.6, tradeGain * 0.28)
    }
    if (m.promotion) score += m.promotion === 'q' ? 2.4 : 0.3
    if (m.san.includes('#')) score += 4.5
    else if (m.san.includes('+')) score += 0.85

    // Quick 1-ply safety check (stronger players avoid hanging pieces far more reliably)
    try {
      const after = openPosition(fen, chess960)
      after.move(m.lan)
      const attackers = attackersOf(after, m.to, opp)
      const defenders = attackersOf(after, m.to, turn)
      if (attackers.length > 0 && defenders.length === 0 && m.piece !== 'p') {
        score -= (1.1 + skill * 2.2) * (PIECE_VALUE[m.piece] >= 5 ? 1.3 : 0.9)
      }
    } catch { /* ignore */ }

    // Blend with Stockfish evaluation when available (weighted by Elo skill)
    const wp = engineScoreByUci.get(m.lan)
    if (wp !== undefined) {
      const loss = Math.max(0, bestEngineWin - wp)
      score += (1.25 - loss * 0.06) * skill * 1.45
    }

    logits.push(score)
  }

  // Temperature-scaled softmax (lower Elo -> flatter distribution / more human variety)
  const temperature = 1.15 - skill * 0.48
  const maxLogit = Math.max(...logits)
  const exps = logits.map((v) => Math.exp((v - maxLogit) / Math.max(0.45, temperature)))
  const total = exps.reduce((a, b) => a + b, 0) || 1

  return legal
    .map((m, idx) => {
      const probability = exps[idx] / total
      const engineWinPct = engineScoreByUci.get(m.lan)
      const relQuality = engineWinPct !== undefined ? 100 - Math.max(0, bestEngineWin - engineWinPct) * 2.2 : 55
      const likely = probability >= 0.14
      const strong = relQuality >= 82
      const quadrant: HumanMoveEstimate['quadrant'] =
        likely && strong ? 'natural-best'
        : !likely && strong ? 'hidden-brilliancy'
        : likely && !strong ? 'human-trap'
        : 'unlikely-mistake'
      return {
        uci: m.lan,
        san: m.san,
        probability,
        engineWinPct,
        quadrant,
      }
    })
    .sort((a, b) => b.probability - a.probability)
}
