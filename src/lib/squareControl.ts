import type { CSSProperties } from 'react'
import type { Square } from 'chess.js'
import { openPosition } from './chess960'
import { attackersOf } from './tacticalMotifs'

const files = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'] as const
const ranks = ['1', '2', '3', '4', '5', '6', '7', '8'] as const

export type SquareControlEntry = {
  white: number
  black: number
  net: number
}

export function computeSquareControl(fen: string, chess960 = false): Record<Square, SquareControlEntry> {
  const board = openPosition(fen, chess960)
  const map = {} as Record<Square, SquareControlEntry>
  for (const file of files) {
    for (const rank of ranks) {
      const square = `${file}${rank}` as Square
      const white = attackersOf(board, square, 'w').length
      const black = attackersOf(board, square, 'b').length
      map[square] = { white, black, net: white - black }
    }
  }
  return map
}

export function squareControlStyles(fen: string, chess960 = false): Record<string, CSSProperties> {
  const control = computeSquareControl(fen, chess960)
  const styles: Record<string, CSSProperties> = {}
  for (const [square, entry] of Object.entries(control)) {
    if (entry.white === 0 && entry.black === 0) continue
    if (entry.net > 0) {
      const alpha = Math.min(0.42, 0.16 + entry.net * 0.08)
      styles[square] = { backgroundColor: `rgba(129, 182, 76, ${alpha.toFixed(2)})` }
    } else if (entry.net < 0) {
      const alpha = Math.min(0.42, 0.16 + Math.abs(entry.net) * 0.08)
      styles[square] = { backgroundColor: `rgba(250, 65, 45, ${alpha.toFixed(2)})` }
    } else {
      // Equally contested square
      styles[square] = { backgroundColor: 'rgba(247, 198, 49, 0.24)' }
    }
  }
  return styles
}
