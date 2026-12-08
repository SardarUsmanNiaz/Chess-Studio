import { ChessBishop, ChessKing, ChessKnight, ChessPawn, ChessQueen, ChessRook } from 'lucide-react'
import { defaultPieces } from 'react-chessboard'
import type { BoardDisplay } from '../lib/preferences'

type PieceMap = typeof defaultPieces
type PieceKey = keyof PieceMap

const pieceIcons = { B: ChessBishop, K: ChessKing, N: ChessKnight, P: ChessPawn, Q: ChessQueen, R: ChessRook }

const studioPieces: PieceMap = {}
for (const [piece, Icon] of Object.entries(pieceIcons)) {
  for (const color of ['w', 'b']) {
    const white = color === 'w'
    studioPieces[`${color}${piece}`] = ({ svgStyle } = {}) => (
      <Icon aria-hidden="true" width="100%" height="100%" strokeWidth={1.55} stroke={white ? '#252a35' : '#e3c59f'}
        fill={white ? '#fff2dc' : '#222630'} style={{ padding: '8%', ...svgStyle }} />
    )
  }
}

type Palette = { fill: string; shade: string; stroke: string; accent: string }
const neoColors: Record<'w' | 'b', Palette> = {
  w: { fill: '#f8f6f1', shade: '#ddd8ce', stroke: '#2b2d30', accent: '#ffffff' },
  b: { fill: '#35383e', shade: '#1f2227', stroke: '#121417', accent: '#6b707a' },
}
const stauntonColors: Record<'w' | 'b', Palette> = {
  w: { fill: '#fff8ea', shade: '#e2d2b5', stroke: '#231f1b', accent: '#ffffff' },
  b: { fill: '#2c2724', shade: '#171412', stroke: '#0c0a09', accent: '#8e7c68' },
}

function pieceSvg(kind: 'P' | 'N' | 'B' | 'R' | 'Q' | 'K', p: Palette, sharp: boolean, svgStyle?: React.CSSProperties) {
  const sw = sharp ? 1.7 : 1.9
  const shadow = sharp ? 'drop-shadow(0 1.2px 1.2px rgba(0,0,0,0.22))' : 'drop-shadow(0 1.6px 1.4px rgba(0,0,0,0.26))'
  return (
    <svg viewBox="0 0 45 45" width="100%" height="100%" aria-hidden="true" style={{ filter: shadow, ...svgStyle }}>
      {kind === 'P' && (
        <g stroke={p.stroke} strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round">
          <path d="M12.5 38.5h20c-.8-3.8-3.4-6.4-6.5-7.6 1.5-2.1 2-5.4.8-8.1 1.6-.9 2.5-2.6 2.5-4.5a6.8 6.8 0 0 0-13.6 0c0 1.9.9 3.6 2.5 4.5-1.2 2.7-.7 6 .8 8.1-3.1 1.2-5.7 3.8-6.5 7.6z" fill={p.fill} />
          <path d="M23.5 11.7a6.7 6.7 0 0 1 5.6 6.6c0 1.9-.9 3.6-2.5 4.5 1.2 2.7.7 6-.8 8.1 3.1 1.2 5.7 3.8 6.5 7.6h-5.8c-.9-3.6-3-6.1-5.2-7.5 1.6-2.2 2-5.5 1.1-8.2 1.7-1.1 2.7-3 2.7-5 0-2.4-.7-4.5-1.6-6.1z" fill={p.shade} stroke="none" opacity="0.7" />
          <path d="M14.5 35.5h16" stroke={p.accent} strokeWidth={1.1} opacity="0.7" />
        </g>
      )}
      {kind === 'R' && (
        <g stroke={p.stroke} strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round">
          <path d="M11 39h23v-4H11v4zm2-4 2.2-3h14.6L32 35H13zm2.2-3V18h14.6v14H15.2zM12 18l-1-4h4.5v-3.5h3.8V14h6.4v-3.5h3.8V14H34l-1 4H12z" fill={p.fill} />
          <path d="M24 18h5.8v14H24V18zm5.8 14L32 35h-6v-3h3.8zM28 35h6v4h-6v-4z" fill={p.shade} stroke="none" opacity="0.65" />
          <path d="M15.5 21h14M15.5 29h14" stroke={p.accent} strokeWidth={1.1} opacity="0.6" />
        </g>
      )}
      {kind === 'N' && (
        <g stroke={p.stroke} strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round">
          <path d="M11.5 39h22.5v-3.2c0-1.4-1.5-2.6-3.2-3.3 1.7-4.7 2-11.2-.5-16.5-2.1-4.5-6.2-7.2-10.3-7.8l-1.3-2.7-2.8 3.2c-2.6 1.5-4.7 3.8-6.4 7.1l-1.5 3.1c-.6 1.2.1 2.6 1.4 2.9l2.4.5c1.3.2 2.4-.4 3.4-1.4l2.4-2.3c.7 2.8-.6 6.2-3.4 9.1-1.9 1.9-2.7 4.2-2.7 6.8V39z" fill={p.fill} />
          <path d="M23.5 10.2c3.5 1.5 6.1 4.4 7.3 8.1 1.5 4.8 1 10-.4 14.2 1.7.7 3.2 1.9 3.2 3.3V39H26c.5-4.8 1.5-10.3.2-16.5-.8-3.8-2.3-8.1-2.7-12.3z" fill={p.shade} stroke="none" opacity="0.65" />
          <circle cx="16.2" cy="15.8" r="1.25" fill={p.stroke} stroke="none" />
          <path d="M13.5 35.8h18" stroke={p.accent} strokeWidth={1.1} opacity="0.65" />
        </g>
      )}
      {kind === 'B' && (
        <g stroke={p.stroke} strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round">
          <circle cx="22.5" cy="8.5" r="2.6" fill={p.fill} />
          <path d="M11.5 38.5c3.5-1.5 7-2.1 11-2.1s7.5.6 11 2.1l-1.2-3.5c-2.4-.9-5-1.4-7.8-1.6 3.8-3.1 6-7.6 5.5-12.5-.5-4.6-3.3-8.1-7.5-9.8-4.2 1.7-7 5.2-7.5 9.8-.5 4.9 1.7 9.4 5.5 12.5-2.8.2-5.4.7-7.8 1.6l-1.2 3.5z" fill={p.fill} />
          <path d="M23.2 11.4c3.9 1.8 6.4 5.1 6.8 9.5.5 4.7-1.6 9.1-5.2 12.2 2.7.2 5.2.7 7.5 1.6l1.1 3.4c-2.2-.9-4.5-1.4-6.9-1.7-1.1-2-1.8-4.4-1.8-7.4 1.8-3.4 2.5-7.6 1.3-12.1-.6-2.2-1.6-4.1-2.8-5.5z" fill={p.shade} stroke="none" opacity="0.65" />
          <path d="M22.5 16.5v6.5M19.5 19.7h6" stroke={p.accent} strokeWidth={1.7} />
        </g>
      )}
      {kind === 'Q' && (
        <g stroke={p.stroke} strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round">
          <circle cx="8" cy="14" r="2.1" fill={p.fill} />
          <circle cx="15" cy="10" r="2.1" fill={p.fill} />
          <circle cx="22.5" cy="8.5" r="2.2" fill={p.fill} />
          <circle cx="30" cy="10" r="2.1" fill={p.fill} />
          <circle cx="37" cy="14" r="2.1" fill={p.fill} />
          <path d="M12.5 38.5h20l1.2-4.2c-3.6-1.4-7.4-2-11.2-2s-7.6.6-11.2 2l1.2 4.2z" fill={p.fill} />
          <path d="M12.3 33.4 8.8 16.5l6.8 8.3L15.4 12.4l7.1 10.6 7.1-10.6-.2 12.4 6.8-8.3-3.5 16.9c-3.3-1-6.8-1.5-10.2-1.5s-6.9.5-10.2 1.5z" fill={p.fill} />
          <path d="M26 22.8 29.6 12.4l-.2 12.4 6.8-8.3-3.5 16.9c-2.2-.7-4.5-1.1-6.7-1.3V22.8z" fill={p.shade} stroke="none" opacity="0.6" />
          <path d="M13.5 35.8h18" stroke={p.accent} strokeWidth={1.1} opacity="0.7" />
        </g>
      )}
      {kind === 'K' && (
        <g stroke={p.stroke} strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round">
          <path d="M22.5 6v7.5M19 9.2h7" stroke={p.stroke} strokeWidth={2.2} />
          <path d="M12 38.5h21l1.1-4.3c-3.8-1.3-7.7-1.9-11.6-1.9s-7.8.6-11.6 1.9L12 38.5z" fill={p.fill} />
          <path d="M22.5 14c-2.2-1.5-5.6-1.6-8.4.4-3.3 2.3-4.6 7.2-2.6 12.4l1.9 5.5c3-.9 6.1-1.3 9.1-1.3s6.1.4 9.1 1.3l1.9-5.5c2-5.2.7-10.1-2.6-12.4-2.8-2-6.2-1.9-8.4-.4z" fill={p.fill} />
          <path d="M22.5 14c2.2-1.5 5.6-1.6 8.4.4 3.3 2.3 4.6 7.2 2.6 12.4l-1.9 5.5c-3-.9-6.1-1.3-9.1-1.3V14z" fill={p.shade} stroke="none" opacity="0.55" />
          <path d="M22.5 14.5v16.5M13.5 35.8h18" stroke={p.accent} strokeWidth={1.15} opacity="0.7" />
        </g>
      )}
    </svg>
  )
}

function buildSvgSet(palette: Record<'w' | 'b', Palette>, sharp: boolean): PieceMap {
  const map: PieceMap = {}
  for (const color of ['w', 'b'] as const) {
    for (const kind of ['P', 'N', 'B', 'R', 'Q', 'K'] as const) {
      const key = `${color}${kind}` as PieceKey
      map[key] = ({ svgStyle } = {}) => pieceSvg(kind, palette[color], sharp, svgStyle)
    }
  }
  return map
}

const neoPieces = buildSvgSet(neoColors, true)
const stauntonPieces = buildSvgSet(stauntonColors, false)

export function getPieceSet(set: BoardDisplay['pieces']): PieceMap {
  switch (set) {
    case 'studio': return studioPieces
    case 'neo': return neoPieces
    case 'staunton': return stauntonPieces
    default: return defaultPieces
  }
}
