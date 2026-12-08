import { BookOpen } from 'lucide-react'
import type { MoveKind } from '../lib/review'

const glyphs: Partial<Record<MoveKind, string>> = {
  Brilliant: '!!',
  Great: '!',
  Best: '★',
  Excellent: '✓',
  Good: '✓',
  Inaccuracy: '?!',
  Mistake: '?',
  Miss: '×',
  Blunder: '??',
}

export function MoveGradeBadge({ kind, board = false }: { kind: MoveKind; board?: boolean }) {
  const symbol = glyphs[kind]
  return (
    <span className={`review-glyph${board ? ' review-glyph--board' : ''}`} data-kind={kind.toLowerCase()} data-testid={board ? 'review-board-grade' : undefined} aria-hidden="true">
      {symbol ? <span className="review-glyph-symbol">{symbol}</span> : <BookOpen strokeWidth={2.4} />}
    </span>
  )
}
