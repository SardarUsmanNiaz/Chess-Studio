import { useMemo } from 'react'
import { openPosition } from '../lib/chess960'

const GLYPHS: Record<string, string> = {
  wk: '♔', wq: '♕', wr: '♖', wb: '♗', wn: '♘', wp: '♙',
  bk: '♚', bq: '♛', br: '♜', bb: '♝', bn: '♞', bp: '♟',
}

export function MiniBoard({ fen, flipped = false, size = 68, chess960 = false, className = '' }: {
  fen: string
  flipped?: boolean
  size?: number
  chess960?: boolean
  className?: string
}) {
  const squares = useMemo(() => {
    try {
      const board = openPosition(fen, chess960).board()
      const items: { key: string; x: number; y: number; light: boolean; piece?: { color: 'w' | 'b'; type: string } }[] = []
      for (let r = 0; r < 8; r++) {
        for (let f = 0; f < 8; f++) {
          const dr = flipped ? 7 - r : r
          const df = flipped ? 7 - f : f
          const cell = board[r][f]
          items.push({
            key: `${r}-${f}`,
            x: df * 10,
            y: dr * 10,
            light: (r + f) % 2 === 0,
            piece: cell ? { color: cell.color, type: cell.type } : undefined,
          })
        }
      }
      return items
    } catch {
      return []
    }
  }, [fen, flipped, chess960])

  return (
    <span className={`mini-board ${className}`} style={{ width: size, height: size }} aria-hidden="true">
      <svg viewBox="0 0 80 80" width="100%" height="100%">
        {squares.map((sq) => (
          <g key={sq.key}>
            <rect x={sq.x} y={sq.y} width="10" height="10" fill={sq.light ? 'var(--board-light, #ebecd0)' : 'var(--board-dark, #739552)'} />
            {sq.piece && (
              <text
                x={sq.x + 5}
                y={sq.y + 8.3}
                textAnchor="middle"
                fontSize="8.6"
                fill={sq.piece.color === 'w' ? '#ffffff' : '#181715'}
                stroke={sq.piece.color === 'w' ? '#1c1a17' : 'none'}
                strokeWidth={sq.piece.color === 'w' ? '0.45' : '0'}
                paintOrder="stroke"
              >
                {GLYPHS[`${sq.piece.color}${sq.piece.type}`]}
              </text>
            )}
          </g>
        ))}
      </svg>
    </span>
  )
}
