import type { Color, PieceSymbol, Square } from 'chess.js'
import { openPosition } from './chess960'
import type { StudyNode } from './study'

export type Premove = { from: Square; to: Square }
export const MAX_PREMOVES = 3

export function enqueuePremove(queue: readonly Premove[], move: Premove): Premove[] {
  if (move.from === move.to) return [...queue]
  const last = queue.at(-1)
  if (last && last.from === move.from && last.to === move.to) return [...queue]
  if (queue.length >= MAX_PREMOVES) return [...queue.slice(1), move]
  return [...queue, move]
}

export function shiftPremove(queue: readonly Premove[]): { next?: Premove; rest: Premove[] } {
  if (!queue.length) return { rest: [] }
  const [next, ...rest] = queue
  return { next, rest }
}
export type PlayedMaterial = { captured: Record<Color, PieceSymbol[]>; balance: number }

const value: Record<PieceSymbol, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 }

export function collectPlayedMaterial(path: StudyNode[]): PlayedMaterial {
  const captured: Record<Color, PieceSymbol[]> = { w: [], b: [] }
  const position = path.at(-1)
  if (!position) return { captured, balance: 0 }

  for (const [index, node] of path.entries()) {
    if (!index || !node.san?.includes('x')) continue
    const previous = path[index - 1]
    const move = openPosition(previous.fen, previous.chess960).move(node.id.split('/').at(-1)!)
    if (move.captured) captured[move.color].push(move.captured)
  }
  for (const pieces of Object.values(captured)) pieces.sort((left, right) => value[right] - value[left])

  const balance = openPosition(position.fen, position.chess960).board().flat().reduce((score, piece) => {
    return piece ? score + (piece.color === 'w' ? 1 : -1) * value[piece.type] : score
  }, 0)
  return { captured, balance }
}

export function resolvePremove(node: StudyNode, { from, to }: Premove, autoQueen: boolean) {
  const position = openPosition(node.fen, node.chess960)
  return position.moves({ square: from, verbose: true }).find((move) => move.lan.slice(2, 4) === to &&
    (!move.promotion || (autoQueen && move.promotion === 'q')))?.lan
}

export function playClockLabel(remainingMs: number) {
  if (remainingMs > 0 && remainingMs <= 10_000) {
    const tenths = Math.ceil(remainingMs / 100)
    return `0:${String(Math.floor(tenths / 10)).padStart(2, '0')}.${tenths % 10}`
  }
  const seconds = Math.ceil(Math.max(0, remainingMs) / 1000)
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
}
