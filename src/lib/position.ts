import { Chess, type Color, type Piece, type PieceSymbol, type Square, validateFen } from 'chess.js'

export const pieceNames: Record<PieceSymbol, string> = {
  k: 'king', q: 'queen', r: 'rook', b: 'bishop', n: 'knight', p: 'pawn',
}
export const castlingSquares = {
  K: ['e1', 'h1', 'w'], Q: ['e1', 'a1', 'w'], k: ['e8', 'h8', 'b'], q: ['e8', 'a8', 'b'],
} as const
export type Castling = keyof typeof castlingSquares
export type EditorPosition = {
  pieces: Partial<Record<Square, Piece>>
  turn: Color
  castling: string
  enPassant: string
  halfmove: number
  fullmove: number
}

export const files = 'abcdefgh'

export function editorFromFen(fen: string): EditorPosition {
  const [, turn, castling, enPassant, halfmove, fullmove] = fen.split(' ')
  const pieces: EditorPosition['pieces'] = {}
  for (const row of new Chess(fen).board()) {
    for (const piece of row) if (piece) pieces[piece.square] = { type: piece.type, color: piece.color }
  }
  return { pieces, turn: turn as Color, castling: castling.replace('-', ''), enPassant, halfmove: Number(halfmove), fullmove: Number(fullmove) }
}

export function editorBoard(position: EditorPosition) {
  return Object.fromEntries(Object.entries(position.pieces).map(([square, piece]) => [square, {
    pieceType: `${piece.color}${piece.type.toUpperCase()}`,
  }]))
}

export function canCastle(pieces: EditorPosition['pieces'], right: Castling) {
  const [king, rook, color] = castlingSquares[right]
  return pieces[king]?.type === 'k' && pieces[king]?.color === color && pieces[rook]?.type === 'r' && pieces[rook]?.color === color
}

export function editorToFen(position: EditorPosition): string {
  const rows: string[] = []
  for (let rank = 8; rank > 0; rank--) {
    let row = ''
    let blanks = 0
    for (const file of files) {
      const piece = position.pieces[`${file}${rank}` as Square]
      if (!piece) {
        blanks++
        continue
      }
      if (blanks) row += blanks
      blanks = 0
      row += piece.color === 'w' ? piece.type.toUpperCase() : piece.type
    }
    if (blanks) row += blanks
    rows.push(row)
  }
  const rights = [...'KQkq'].filter((right) => position.castling.includes(right)).join('')
  const fen = `${rows.join('/')} ${position.turn} ${rights || '-'} ${position.enPassant || '-'} ${position.halfmove} ${position.fullmove}`
  const result = validateFen(fen)
  if (!result.ok) throw new Error(result.error?.replace(/^Invalid FEN: /, '') ?? 'Check the position.')
  validatePlayable(new Chess(fen))
  for (const right of rights) {
    if (!canCastle(position.pieces, right as Castling)) throw new Error('Castling rights need a king and rook on their starting squares.')
  }
  if (position.enPassant && position.enPassant !== '-') {
    const file = position.enPassant[0]
    const advanced = position.pieces[`${file}${position.turn === 'w' ? 5 : 4}` as Square]
    const origin = position.pieces[`${file}${position.turn === 'w' ? 7 : 2}` as Square]
    if (position.pieces[position.enPassant as Square] || origin || advanced?.type !== 'p' || advanced.color === position.turn) {
      throw new Error('The en passant square must match the opponent’s last double pawn move.')
    }
  }
  return fen
}

export function validatePlayable(board: Chess) {
  const pieces = board.board().flat().filter((piece) => piece !== null)
  for (const color of ['w', 'b'] as const) {
    const side = pieces.filter((piece) => piece.color === color)
    if (side.length > 16 || side.filter((piece) => piece.type === 'p').length > 8) {
      throw new Error('A side can have at most 16 pieces, including up to eight pawns.')
    }
  }
  const inactive = board.turn() === 'w' ? 'b' : 'w'
  const king = board.findPiece({ type: 'k', color: inactive })[0]
  if (board.isAttacked(king, board.turn())) {
    throw new Error('The side waiting to move is in check. Check the kings and the side to move.')
  }
}
