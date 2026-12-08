import type { Color } from 'chess.js'
import { openPosition } from '../lib/chess960'

export type Score = { kind: 'cp' | 'mate'; value: number }
export type EngineLine = { rank: number; depth: number; score: Score; moves: string[] }

export function parseInfo(message: string, turn: Color): EngineLine | null {
  if (!message.startsWith('info ') || /\b(?:lowerbound|upperbound)\b/.test(message)) return null
  const depth = message.match(/\bdepth (\d+)/)
  const score = message.match(/\bscore (cp|mate) (-?\d+)/)
  const pv = message.match(/\bpv (.+)$/)
  if (!depth || !score || !pv) return null
  const moves = pv[1].trim().split(/\s+/)
  if (!moves.every((move) => /^[a-h][1-8][a-h][1-8][qrbn]?$/.test(move))) return null
  return {
    rank: Number(message.match(/\bmultipv (\d+)/)?.[1] ?? 1),
    depth: Number(depth[1]),
    score: { kind: score[1] as Score['kind'], value: Number(score[2]) * (turn === 'w' ? 1 : -1) },
    moves,
  }
}

export function scoreLabel(score?: Score) {
  if (!score) return '—'
  if (score.kind === 'mate') return `${score.value < 0 || Object.is(score.value, -0) ? '−' : ''}M${Math.abs(score.value)}`
  return `${score.value > 0 ? '+' : ''}${(score.value / 100).toFixed(2)}`
}

export function variationSan(fen: string, moves: string[], chess960 = false) {
  const chess = openPosition(fen, chess960)
  return moves.map((coordinate) => {
    const number = chess.moveNumber()
    const move = chess.move(coordinate)
    return { number, color: move.color, san: move.san }
  })
}
