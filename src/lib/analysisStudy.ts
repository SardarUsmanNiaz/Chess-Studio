import type { Square } from 'chess.js'
import { openPosition } from './chess960'

export const markColors = {
  Y: { name: 'Gold', value: '#efb767' },
  B: { name: 'Blue', value: '#6cb4f4' },
  R: { name: 'Red', value: '#f17b85' },
  G: { name: 'Green', value: '#63cba7' },
} as const

export type MarkColor = keyof typeof markColors
export type BoardMarks = {
  arrows: { from: Square; to: Square; color: MarkColor }[]
  squares: { square: Square; color: MarkColor }[]
}

const pgnMarks = /\[%(cal|csl)\s+([^\]]*)\]/gi
const pgnDirective = /\[%[a-z][\w-]*(?:\s+[^\]]*)?\]/gi

export function readBoardMarks(comments: string[]): BoardMarks {
  const arrows = new Map<string, BoardMarks['arrows'][number]>()
  const squares = new Map<Square, BoardMarks['squares'][number]>()
  for (const comment of comments) {
    for (const [, tag, value] of comment.matchAll(pgnMarks)) {
      for (const entry of value.split(',').map((part) => part.trim())) {
        if (tag.toLowerCase() === 'cal' && /^[YBRG][a-h][1-8][a-h][1-8]$/.test(entry)) {
          const from = entry.slice(1, 3) as Square
          const to = entry.slice(3) as Square
          if (from !== to) arrows.set(`${from}${to}`, { from, to, color: entry[0] as MarkColor })
        }
        if (tag.toLowerCase() === 'csl' && /^[YBRG][a-h][1-8]$/.test(entry)) {
          const square = entry.slice(1) as Square
          squares.set(square, { square, color: entry[0] as MarkColor })
        }
      }
    }
  }
  return { arrows: [...arrows.values()], squares: [...squares.values()] }
}

export function toggleBoardMark(marks: BoardMarks, from: Square, to: Square, color: MarkColor): BoardMarks {
  if (from === to) {
    const previous = marks.squares.find((mark) => mark.square === from)
    const squares = marks.squares.filter((mark) => mark.square !== from)
    if (previous?.color !== color) squares.push({ square: from, color })
    return { ...marks, squares }
  }
  const previous = marks.arrows.find((mark) => mark.from === from && mark.to === to)
  const arrows = marks.arrows.filter((mark) => mark.from !== from || mark.to !== to)
  if (previous?.color !== color) arrows.push({ from, to, color })
  return { ...marks, arrows }
}

export function replaceBoardMarks(comments: string[], marks: BoardMarks) {
  const remaining = comments.map((comment) => comment.replace(pgnMarks, '').trim()).filter(Boolean)
  const directives = []
  if (marks.arrows.length) directives.push(`[%cal ${marks.arrows.map(({ color, from, to }) => `${color}${from}${to}`).join(',')}]`)
  if (marks.squares.length) directives.push(`[%csl ${marks.squares.map(({ color, square }) => `${color}${square}`).join(',')}]`)
  return directives.length ? [...remaining, directives.join(' ')] : remaining
}

export function readPositionNote(comments: string[]) {
  return comments.map((comment) => comment.replace(pgnDirective, '').trim()).filter(Boolean).join('\n\n')
}

export function replacePositionNote(comments: string[], note: string) {
  const directives = comments.flatMap((comment) => comment.match(pgnDirective) ?? [])
  return [note.trim(), directives.join(' ')].filter(Boolean)
}

export function threatFen(fen: string, chess960?: boolean) {
  const board = openPosition(fen, chess960)
  if (board.isCheck() || board.isGameOver()) return undefined
  const [pieces, turn, castling, , halfmove, fullmove] = fen.split(' ')
  return [pieces, turn === 'w' ? 'b' : 'w', castling, '-', Number(halfmove) + 1, Number(fullmove) + Number(turn === 'b')].join(' ')
}
