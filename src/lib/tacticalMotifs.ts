import type { Color, PieceSymbol, Square } from 'chess.js'
import { openPosition, type ChessPosition } from './chess960'
import { pieceNames } from './position'
import { analyzePositionalChange, type CoachArrow, type PositionalMotif } from './positionalCoach'
import type { ReviewedPly } from './review'

export type TacticalMotif =
  | 'Checkmate'
  | 'Back-rank mate'
  | 'Mate threat'
  | 'Fork'
  | 'Pin'
  | 'Skewer'
  | 'Discovered attack'
  | 'Trapped piece'
  | 'Hanging piece'
  | 'Winning material'
  | 'Exchange'
  | 'Promotion'
  | 'Passed pawn'
  | 'Rook on the 7th'
  | 'Sacrifice'
  | 'King safety'
  | 'Exposed king'
  | 'Development'
  | PositionalMotif

const pieceValue: Record<PieceSymbol, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 100 }
const files = 'abcdefgh'

function squareCoords(square: string): [number, number] {
  return [files.indexOf(square[0]), Number(square[1]) - 1]
}

function coordsToSquare(file: number, rank: number): Square | undefined {
  if (file < 0 || file > 7 || rank < 0 || rank > 7) return undefined
  return `${files[file]}${rank + 1}` as Square
}

function oppositeColor(color: Color): Color {
  return color === 'w' ? 'b' : 'w'
}

function materialOf(board: ChessPosition, color: Color) {
  let total = 0
  for (const row of board.board()) {
    for (const cell of row) {
      if (cell && cell.color === color && cell.type !== 'k') total += pieceValue[cell.type]
    }
  }
  return total
}

function pieceAttacks(board: ChessPosition, from: Square, piece: PieceSymbol, color: Color): Square[] {
  const [f, r] = squareCoords(from)
  const targets: Square[] = []
  const addRay = (dirs: readonly [number, number][], maxSteps = 7) => {
    for (const [df, dr] of dirs) {
      for (let step = 1; step <= maxSteps; step++) {
        const sq = coordsToSquare(f + df * step, r + dr * step)
        if (!sq) break
        targets.push(sq)
        if (board.get(sq)) break
      }
    }
  }
  if (piece === 'n') {
    for (const [df, dr] of [[1, 2], [2, 1], [-1, 2], [-2, 1], [1, -2], [2, -1], [-1, -2], [-2, -1]]) {
      const sq = coordsToSquare(f + df, r + dr)
      if (sq) targets.push(sq)
    }
  } else if (piece === 'p') {
    const dir = color === 'w' ? 1 : -1
    for (const df of [-1, 1]) {
      const sq = coordsToSquare(f + df, r + dir)
      if (sq) targets.push(sq)
    }
  } else if (piece === 'b') {
    addRay([[1, 1], [1, -1], [-1, 1], [-1, -1]])
  } else if (piece === 'r') {
    addRay([[1, 0], [-1, 0], [0, 1], [0, -1]])
  } else if (piece === 'q') {
    addRay([[1, 1], [1, -1], [-1, 1], [-1, -1], [1, 0], [-1, 0], [0, 1], [0, -1]])
  } else if (piece === 'k') {
    addRay([[1, 1], [1, -1], [-1, 1], [-1, -1], [1, 0], [-1, 0], [0, 1], [0, -1]], 1)
  }
  return targets
}

export function attackersOf(board: ChessPosition, target: Square, byColor: Color): { square: Square; piece: PieceSymbol }[] {
  const found: { square: Square; piece: PieceSymbol }[] = []
  for (const row of board.board()) {
    for (const cell of row) {
      if (!cell || cell.color !== byColor) continue
      if (pieceAttacks(board, cell.square, cell.type, byColor).includes(target)) {
        found.push({ square: cell.square, piece: cell.type })
      }
    }
  }
  return found
}

export function detectFork(fen: string, moveUci: string, chess960 = false): { targets: { piece: PieceSymbol; square: Square }[]; attacker: PieceSymbol; square: Square } | undefined {
  try {
    const board = openPosition(fen, chess960)
    const move = board.move(moveUci)
    const dest = move.to as Square
    const attacker = board.get(dest)
    if (!attacker) return undefined
    const enemy = oppositeColor(move.color)
    const attacked = pieceAttacks(board, dest, attacker.type, move.color)
      .map((sq) => ({ square: sq, cell: board.get(sq) }))
      .filter((entry): entry is { square: Square; cell: { color: Color; type: PieceSymbol } } =>
        !!entry.cell && entry.cell.color === enemy && entry.cell.type !== 'p')
      .filter(({ square, cell }) => {
        if (cell.type === 'k') return true
        const defenders = attackersOf(board, square, enemy).length
        return defenders === 0 || pieceValue[cell.type] > pieceValue[attacker.type] || cell.type === 'q' || cell.type === 'r'
      })
    if (attacked.length >= 2) {
      attacked.sort((a, b) => pieceValue[b.cell.type] - pieceValue[a.cell.type])
      return {
        attacker: attacker.type,
        square: dest,
        targets: attacked.slice(0, 2).map((a) => ({ piece: a.cell.type, square: a.square })),
      }
    }
  } catch { /* ignore */ }
  return undefined
}

export function detectPin(fen: string, moveUci: string, chess960 = false): { pinned: PieceSymbol; pinnedSquare: Square; behind: PieceSymbol } | undefined {
  try {
    const board = openPosition(fen, chess960)
    const move = board.move(moveUci)
    const dest = move.to as Square
    const attacker = board.get(dest)
    if (!attacker || !['b', 'r', 'q'].includes(attacker.type)) return undefined
    const enemy = oppositeColor(move.color)
    const dirs: [number, number][] = attacker.type === 'b'
      ? [[1, 1], [1, -1], [-1, 1], [-1, -1]]
      : attacker.type === 'r'
        ? [[1, 0], [-1, 0], [0, 1], [0, -1]]
        : [[1, 1], [1, -1], [-1, 1], [-1, -1], [1, 0], [-1, 0], [0, 1], [0, -1]]
    const [f, r] = squareCoords(dest)
    for (const [df, dr] of dirs) {
      let first: { square: Square; type: PieceSymbol } | undefined
      for (let step = 1; step <= 7; step++) {
        const sq = coordsToSquare(f + df * step, r + dr * step)
        if (!sq) break
        const cell = board.get(sq)
        if (!cell) continue
        if (cell.color !== enemy) break
        if (!first) {
          if (cell.type === 'k') break
          first = { square: sq, type: cell.type }
        } else {
          if (pieceValue[cell.type] > pieceValue[first.type] && pieceValue[cell.type] >= 5) {
            return { pinned: first.type, pinnedSquare: first.square, behind: cell.type }
          }
          break
        }
      }
    }
  } catch { /* ignore */ }
  return undefined
}

export function detectSkewer(fen: string, moveUci: string, chess960 = false): { front: PieceSymbol; frontSquare: Square; behind: PieceSymbol; behindSquare: Square } | undefined {
  try {
    const board = openPosition(fen, chess960)
    const move = board.move(moveUci)
    const dest = move.to as Square
    const attacker = board.get(dest)
    if (!attacker || !['b', 'r', 'q'].includes(attacker.type)) return undefined
    const enemy = oppositeColor(move.color)
    const dirs: [number, number][] = attacker.type === 'b'
      ? [[1, 1], [1, -1], [-1, 1], [-1, -1]]
      : attacker.type === 'r'
        ? [[1, 0], [-1, 0], [0, 1], [0, -1]]
        : [[1, 1], [1, -1], [-1, 1], [-1, -1], [1, 0], [-1, 0], [0, 1], [0, -1]]
    const [f, r] = squareCoords(dest)
    for (const [df, dr] of dirs) {
      let first: { square: Square; type: PieceSymbol } | undefined
      for (let step = 1; step <= 7; step++) {
        const sq = coordsToSquare(f + df * step, r + dr * step)
        if (!sq) break
        const cell = board.get(sq)
        if (!cell) continue
        if (cell.color !== enemy) break
        if (!first) {
          if (pieceValue[cell.type] < 5) break
          first = { square: sq, type: cell.type }
        } else {
          if (pieceValue[cell.type] >= 3 && pieceValue[first.type] > pieceValue[cell.type]) {
            return { front: first.type, frontSquare: first.square, behind: cell.type, behindSquare: sq }
          }
          break
        }
      }
    }
  } catch { /* ignore */ }
  return undefined
}

export function detectDiscoveredAttack(fen: string, moveUci: string, chess960 = false): { slider: PieceSymbol; target: PieceSymbol; targetSquare: Square; isCheck: boolean } | undefined {
  try {
    const before = openPosition(fen, chess960)
    const after = openPosition(fen, chess960)
    const move = after.move(moveUci)
    const enemy = oppositeColor(move.color)
    const [ff, fr] = squareCoords(move.from)
    const allDirs: [number, number][] = [[1, 1], [1, -1], [-1, 1], [-1, -1], [1, 0], [-1, 0], [0, 1], [0, -1]]
    for (const [df, dr] of allDirs) {
      // Look behind move.from for a friendly slider aligned along [df, dr]
      let slider: { type: PieceSymbol; square: Square } | undefined
      for (let step = 1; step <= 7; step++) {
        const sq = coordsToSquare(ff - df * step, fr - dr * step)
        if (!sq) break
        const cell = after.get(sq)
        if (!cell) continue
        const diagonal = df !== 0 && dr !== 0
        const canSlide = cell.color === move.color && (cell.type === 'q' || (diagonal ? cell.type === 'b' : cell.type === 'r'))
        if (canSlide) slider = { type: cell.type, square: sq }
        break
      }
      if (!slider) continue
      // Look ahead of move.from for an enemy target now exposed
      for (let step = 1; step <= 7; step++) {
        const sq = coordsToSquare(ff + df * step, fr + dr * step)
        if (!sq) break
        const cell = after.get(sq)
        if (!cell) continue
        if (cell.color === enemy && (cell.type === 'k' || pieceValue[cell.type] >= 3)) {
          // Ensure this slider did NOT already attack sq before the move
          if (!pieceAttacks(before, slider.square, slider.type, move.color).includes(sq)) {
            const defenders = attackersOf(after, sq, enemy).length
            if (cell.type === 'k' || defenders === 0 || pieceValue[cell.type] > pieceValue[slider.type]) {
              return { slider: slider.type, target: cell.type, targetSquare: sq, isCheck: cell.type === 'k' }
            }
          }
        }
        break
      }
    }
  } catch { /* ignore */ }
  return undefined
}

export function detectRookOnSeventh(fen: string, moveUci: string, chess960 = false): boolean {
  try {
    const board = openPosition(fen, chess960)
    const move = board.move(moveUci)
    if (move.piece !== 'r') return false
    const seventhRank = move.color === 'w' ? '7' : '2'
    if (move.to[1] !== seventhRank) return false
    const enemy = oppositeColor(move.color)
    const enemyKing = board.findPiece({ type: 'k', color: enemy })[0]
    const backRank = move.color === 'w' ? '8' : '1'
    if (enemyKing && enemyKing[1] === backRank) return true
    // Or attacking pawns on the 7th/2nd rank
    return board.board().flat().some((cell) => cell && cell.color === enemy && cell.type === 'p' && cell.square[1] === seventhRank)
  } catch {
    return false
  }
}

export function detectPassedPawn(fen: string, moveUci: string, chess960 = false): { square: Square } | undefined {
  try {
    const board = openPosition(fen, chess960)
    const move = board.move(moveUci)
    if (move.piece !== 'p' || move.promotion) return undefined
    const [f, r] = squareCoords(move.to)
    if (move.color === 'w' ? r < 4 : r > 3) return undefined
    const enemy = oppositeColor(move.color)
    const dir = move.color === 'w' ? 1 : -1
    for (let rank = r + dir; rank >= 0 && rank <= 7; rank += dir) {
      for (const df of [-1, 0, 1]) {
        const sq = coordsToSquare(f + df, rank)
        if (!sq) continue
        const cell = board.get(sq)
        if (cell && cell.color === enemy && cell.type === 'p') return undefined
      }
    }
    return { square: move.to as Square }
  } catch {
    return undefined
  }
}

export function detectTrappedPiece(fen: string, moveUci: string, chess960 = false): { piece: PieceSymbol; square: Square } | undefined {
  try {
    const board = openPosition(fen, chess960)
    const move = board.move(moveUci)
    const enemy = oppositeColor(move.color)
    for (const row of board.board()) {
      for (const cell of row) {
        if (!cell || cell.color !== enemy || cell.type === 'k' || cell.type === 'p') continue
        const attackers = attackersOf(board, cell.square, move.color)
        if (!attackers.length) continue
        const legalEscapes = board.moves({ square: cell.square, verbose: true })
        const hasSafeEscape = legalEscapes.some((escape) => {
          const test = openPosition(board.fen(), chess960)
          test.move(escape.lan)
          const nowAttacked = attackersOf(test, escape.to as Square, move.color)
          if (!nowAttacked.length) return true
          const minAttacker = Math.min(...nowAttacked.map((a) => pieceValue[a.piece]))
          return minAttacker > pieceValue[cell.type]
        })
        if (!hasSafeEscape && legalEscapes.length <= 3) {
          return { piece: cell.type, square: cell.square }
        }
      }
    }
  } catch { /* ignore */ }
  return undefined
}

export function detectHangingAfterMove(fen: string, moveUci: string, chess960 = false): { piece: PieceSymbol; square: Square } | undefined {
  try {
    const board = openPosition(fen, chess960)
    const move = board.move(moveUci)
    const enemy = oppositeColor(move.color)
    const vulnerable: { piece: PieceSymbol; square: Square; val: number }[] = []
    for (const row of board.board()) {
      for (const cell of row) {
        if (!cell || cell.color !== move.color || cell.type === 'k' || cell.type === 'p') continue
        const attackers = attackersOf(board, cell.square, enemy)
        if (!attackers.length) continue
        const defenders = attackersOf(board, cell.square, move.color)
        const minAttacker = Math.min(...attackers.map((a) => pieceValue[a.piece]))
        if (defenders.length === 0 || minAttacker < pieceValue[cell.type]) {
          vulnerable.push({ piece: cell.type, square: cell.square, val: pieceValue[cell.type] })
        }
      }
    }
    vulnerable.sort((a, b) => b.val - a.val)
    if (vulnerable[0]) return { piece: vulnerable[0].piece, square: vulnerable[0].square }
  } catch { /* ignore */ }
  return undefined
}

export function detectPvMaterialGain(beforeFen: string, pv: readonly string[], color: Color, chess960 = false): { gain: number; captured?: PieceSymbol; promotes?: boolean; backRankMate?: boolean } {
  if (!pv.length) return { gain: 0 }
  try {
    const board = openPosition(beforeFen, chess960)
    const startDiff = materialOf(board, color) - materialOf(board, oppositeColor(color))
    let biggestCaptured: PieceSymbol | undefined
    let promotes = false
    let backRankMate = false
    for (const uci of pv.slice(0, 6)) {
      const m = board.move(uci)
      if (m.color === color && m.captured) {
        if (!biggestCaptured || pieceValue[m.captured] > pieceValue[biggestCaptured]) biggestCaptured = m.captured
      }
      if (m.color === color && m.promotion) promotes = true
      if (board.isCheckmate() && m.color === color) {
        const kingSq = board.findPiece({ type: 'k', color: oppositeColor(color) })[0]
        if (kingSq && (kingSq[1] === '1' || kingSq[1] === '8')) backRankMate = true
        break
      }
    }
    const endDiff = materialOf(board, color) - materialOf(board, oppositeColor(color))
    return { gain: endDiff - startDiff, captured: biggestCaptured, promotes, backRankMate }
  } catch {
    return { gain: 0 }
  }
}

function describeOpponentRefutation(afterFen: string, opponentReplyUci: string, bestAltSan: string | undefined, chess960 = false): { motif: TacticalMotif; detail: string; arrows?: CoachArrow[] } | undefined {
  try {
    const replySan = bestMoveSan(afterFen, opponentReplyUci, chess960)
    const afterBoard = openPosition(afterFen, chess960)
    const reply = afterBoard.move(opponentReplyUci)
    const betterTail = bestAltSan ? ` Playing ${bestAltSan} instead prevents this.` : ''
    if (afterBoard.isCheckmate()) {
      return { motif: 'Mate threat', detail: `Allows checkmate with ${replySan}.${betterTail}`, arrows: [{ startSquare: reply.from, endSquare: reply.to, color: '#fa412d' }] }
    }
    const oppFork = detectFork(afterFen, opponentReplyUci, chess960)
    if (oppFork) {
      return {
        motif: 'Fork',
        detail: `Allows ${replySan}, forking your ${pieceNames[oppFork.targets[0].piece]} on ${oppFork.targets[0].square} and ${pieceNames[oppFork.targets[1].piece]} on ${oppFork.targets[1].square}.${betterTail}`,
        arrows: [
          { startSquare: oppFork.square, endSquare: oppFork.targets[0].square, color: '#f59e0b' },
          { startSquare: oppFork.square, endSquare: oppFork.targets[1].square, color: '#f59e0b' },
        ],
      }
    }
    const oppSkewer = detectSkewer(afterFen, opponentReplyUci, chess960)
    if (oppSkewer) {
      return {
        motif: 'Skewer',
        detail: `Walks into ${replySan}, skewering your ${pieceNames[oppSkewer.front]} on ${oppSkewer.frontSquare} to the ${pieceNames[oppSkewer.behind]} behind it.${betterTail}`,
        arrows: [
          { startSquare: reply.to, endSquare: oppSkewer.frontSquare, color: '#f59e0b' },
          { startSquare: oppSkewer.frontSquare, endSquare: oppSkewer.behindSquare, color: '#fa412d' },
        ],
      }
    }
    const oppDiscovered = detectDiscoveredAttack(afterFen, opponentReplyUci, chess960)
    if (oppDiscovered) {
      return {
        motif: 'Discovered attack',
        detail: `Allows ${replySan}, unleashing a discovered ${oppDiscovered.isCheck ? 'check' : `attack on your ${pieceNames[oppDiscovered.target]}`}.${betterTail}`,
        arrows: [{ startSquare: reply.from, endSquare: oppDiscovered.targetSquare, color: '#f59e0b' }],
      }
    }
    if (reply.captured && pieceValue[reply.captured] >= 3) {
      return {
        motif: 'Hanging piece',
        detail: `Drops the ${pieceNames[reply.captured]} on ${reply.to} to ${replySan}.${betterTail}`,
        arrows: [{ startSquare: reply.from, endSquare: reply.to, color: '#fa412d' }],
      }
    }
  } catch { /* ignore */ }
  return undefined
}

export function describeCoachInsight(move: ReviewedPly, opponentReplyUci?: string): { motif?: TacticalMotif; detail?: string; arrows?: CoachArrow[] } {
  const { beforeFen, afterFen, playedMove, best, color, kind, chess960 } = move
  const bestUci = best[0]
  const bestSan = bestUci ? bestMoveSan(beforeFen, bestUci, chess960) : undefined
  const isError = kind === 'Inaccuracy' || kind === 'Mistake' || kind === 'Blunder' || kind === 'Miss'

  if (!isError) {
    if (kind === 'Brilliant') {
      const fork = detectFork(beforeFen, playedMove, chess960)
      if (fork) {
        return {
          motif: 'Fork',
          detail: `Sacrifices material to set up a devastating ${pieceNames[fork.attacker]} fork on ${fork.square}.`,
          arrows: [
            { startSquare: fork.square, endSquare: fork.targets[0].square, color: '#26c2a3' },
            { startSquare: fork.square, endSquare: fork.targets[1].square, color: '#26c2a3' },
          ],
        }
      }
      return { motif: 'Sacrifice', detail: 'A calculated sacrifice — Stockfish confirms the initiative and tactical compensation outweigh the material.' }
    }
    const discovered = detectDiscoveredAttack(beforeFen, playedMove, chess960)
    if (discovered) {
      return {
        motif: 'Discovered attack',
        detail: discovered.isCheck
          ? `Unleashes a powerful discovered check from the ${pieceNames[discovered.slider]}.`
          : `Unleashes a discovered attack on the ${pieceNames[discovered.target]} on ${discovered.targetSquare}.`,
        arrows: [{ startSquare: playedMove.slice(0, 2), endSquare: discovered.targetSquare, color: '#52b1e6' }],
      }
    }
    const fork = detectFork(beforeFen, playedMove, chess960)
    if (fork) {
      return {
        motif: 'Fork',
        detail: `Forks the ${pieceNames[fork.targets[0].piece]} on ${fork.targets[0].square} and the ${pieceNames[fork.targets[1].piece]} on ${fork.targets[1].square}.`,
        arrows: [
          { startSquare: fork.square, endSquare: fork.targets[0].square, color: '#81b64c' },
          { startSquare: fork.square, endSquare: fork.targets[1].square, color: '#81b64c' },
        ],
      }
    }
    const skewer = detectSkewer(beforeFen, playedMove, chess960)
    if (skewer) {
      return {
        motif: 'Skewer',
        detail: `Skewers the ${pieceNames[skewer.front]} on ${skewer.frontSquare} to win the ${pieceNames[skewer.behind]} on ${skewer.behindSquare}.`,
        arrows: [
          { startSquare: playedMove.slice(2, 4), endSquare: skewer.frontSquare, color: '#81b64c' },
          { startSquare: skewer.frontSquare, endSquare: skewer.behindSquare, color: '#52b1e6' },
        ],
      }
    }
    const pin = detectPin(beforeFen, playedMove, chess960)
    if (pin) {
      return {
        motif: 'Pin',
        detail: `Pins the ${pieceNames[pin.pinned]} on ${pin.pinnedSquare} to the ${pieceNames[pin.behind]}.`,
        arrows: [{ startSquare: playedMove.slice(2, 4), endSquare: pin.pinnedSquare, color: '#52b1e6' }],
      }
    }
    if (detectRookOnSeventh(beforeFen, playedMove, chess960)) {
      return { motif: 'Rook on the 7th', detail: 'Invades the 7th rank, putting relentless pressure on the enemy king and pawns.' }
    }
    const trapped = detectTrappedPiece(beforeFen, playedMove, chess960)
    if (trapped) {
      return { motif: 'Trapped piece', detail: `Traps the enemy ${pieceNames[trapped.piece]} on ${trapped.square} with no safe retreat.` }
    }
    const passed = detectPassedPawn(beforeFen, playedMove, chess960)
    if (passed) {
      return { motif: 'Passed pawn', detail: `Advances a dangerous passed pawn to ${passed.square}.` }
    }
    if (move.played.startsWith('O-O')) {
      return { motif: 'King safety', detail: 'Gets the king to safety and brings the rook into the game.' }
    }
    if (move.played.includes('=')) {
      return { motif: 'Promotion', detail: 'Promotes the pawn to secure a decisive material edge.' }
    }
    const positional = analyzePositionalChange(move)
    if (positional) return positional
    return {}
  }

  // First check concrete "Why your move fails" via the opponent's best refutation
  if (opponentReplyUci && move.loss >= 8) {
    const refutation = describeOpponentRefutation(afterFen, opponentReplyUci, bestSan, chess960)
    if (refutation) return refutation
  }

  // Analyze what the played move hung or what the best move accomplished
  const hung = detectHangingAfterMove(beforeFen, playedMove, chess960)
  if (bestUci && bestSan) {
    const pvInfo = detectPvMaterialGain(beforeFen, best, color, chess960)
    if (pvInfo.backRankMate) {
      return { motif: 'Back-rank mate', detail: `Misses a forcing back-rank checkmate starting with ${bestSan}.` }
    }
    const missedDiscovered = detectDiscoveredAttack(beforeFen, bestUci, chess960)
    if (missedDiscovered) {
      return {
        motif: 'Discovered attack',
        detail: `Misses a discovered ${missedDiscovered.isCheck ? 'check' : 'attack'} with ${bestSan}.`,
        arrows: [{ startSquare: bestUci.slice(0, 2), endSquare: missedDiscovered.targetSquare, color: '#81b64c' }],
      }
    }
    const missedFork = detectFork(beforeFen, bestUci, chess960)
    if (missedFork) {
      return {
        motif: 'Fork',
        detail: `Misses a ${pieceNames[missedFork.attacker]} fork with ${bestSan} attacking the ${pieceNames[missedFork.targets[0].piece]} and ${pieceNames[missedFork.targets[1].piece]}.`,
        arrows: [
          { startSquare: missedFork.square, endSquare: missedFork.targets[0].square, color: '#81b64c' },
          { startSquare: missedFork.square, endSquare: missedFork.targets[1].square, color: '#81b64c' },
        ],
      }
    }
    const missedSkewer = detectSkewer(beforeFen, bestUci, chess960)
    if (missedSkewer && move.loss >= 6) {
      return {
        motif: 'Skewer',
        detail: `Misses a skewer with ${bestSan}, attacking the ${pieceNames[missedSkewer.front]} in front of the ${pieceNames[missedSkewer.behind]}.`,
        arrows: [{ startSquare: bestUci.slice(2, 4), endSquare: missedSkewer.behindSquare, color: '#81b64c' }],
      }
    }
    const missedPin = detectPin(beforeFen, bestUci, chess960)
    if (missedPin && move.loss >= 6) {
      return {
        motif: 'Pin',
        detail: `${bestSan} pins the ${pieceNames[missedPin.pinned]} on ${missedPin.pinnedSquare} to the ${pieceNames[missedPin.behind]}.`,
        arrows: [{ startSquare: bestUci.slice(2, 4), endSquare: missedPin.pinnedSquare, color: '#81b64c' }],
      }
    }
    if (pvInfo.promotes) {
      return { motif: 'Promotion', detail: `${bestSan} pushes toward pawn promotion.` }
    }
    if (hung && move.loss >= 8) {
      return {
        motif: 'Hanging piece',
        detail: `Leaves the ${pieceNames[hung.piece]} on ${hung.square} vulnerable. ${bestSan} keeps the position solid.`,
      }
    }
    if (pvInfo.gain >= 2 && pvInfo.captured) {
      const isExchange = pvInfo.gain === 2 && pvInfo.captured === 'r'
      return {
        motif: isExchange ? 'Exchange' : 'Winning material',
        detail: isExchange
          ? `Misses a tactic with ${bestSan} to win the exchange.`
          : `Misses a line starting with ${bestSan} that wins a ${pieceNames[pvInfo.captured]}.`,
      }
    }
    if (bestSan.startsWith('O-O') && move.phase === 'Opening') {
      return {
        motif: 'Exposed king',
        detail: `Leaves the king in the center. Castling with ${bestSan} improves king safety.`,
      }
    }
    if (detectRookOnSeventh(beforeFen, bestUci, chess960)) {
      return { motif: 'Rook on the 7th', detail: `${bestSan} seizes the 7th rank with strong counterplay.` }
    }
  } else if (hung) {
    return { motif: 'Hanging piece', detail: `Leaves the ${pieceNames[hung.piece]} on ${hung.square} undefended.` }
  }

  // Rich positional coaching fallback for non-tactical errors
  const positional = analyzePositionalChange(move)
  if (positional) return positional

  return {}
}

function bestMoveSan(beforeFen: string, uci: string, chess960 = false): string {
  try {
    return openPosition(beforeFen, chess960).move(uci).san
  } catch {
    return uci
  }
}

export function estimateGameRating(accuracy: number | null, plies: readonly ReviewedPly[], color: Color): number | null {
  if (accuracy === null || !Number.isFinite(accuracy)) return null
  const mine = plies.filter((p) => p.color === color)
  if (!mine.length) return null
  const blunders = mine.filter((p) => p.kind === 'Blunder').length
  const mistakes = mine.filter((p) => p.kind === 'Mistake' || p.kind === 'Miss').length
  const brilliants = mine.filter((p) => p.kind === 'Brilliant' || p.kind === 'Great').length
  // Smooth Chess.com-style curve: 50% ~ 550, 70% ~ 1150, 82% ~ 1600, 90% ~ 2050, 96%+ ~ 2450–2800
  const clamped = Math.max(25, Math.min(100, accuracy))
  let rating = 300 + Math.pow((clamped - 20) / 80, 1.55) * 2450
  rating -= blunders * 85 + mistakes * 32
  rating += Math.min(3, brilliants) * 45
  const bounded = Math.max(300, Math.min(2850, rating))
  return Math.round(bounded / 50) * 50
}

export function phaseGradeLabel(accuracy: number | null): { label: string; tone: 'great' | 'good' | 'warn' | 'bad' } | undefined {
  if (accuracy === null) return undefined
  if (accuracy >= 90) return { label: 'Masterful', tone: 'great' }
  if (accuracy >= 80) return { label: 'Strong', tone: 'good' }
  if (accuracy >= 68) return { label: 'Solid', tone: 'warn' }
  return { label: 'Needs work', tone: 'bad' }
}
