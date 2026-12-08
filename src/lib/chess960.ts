import { Chess, type Color, type Move, type PieceSymbol, type Square } from 'chess.js'
import { Chess as OpsChess, castlingSide } from 'chessops/chess'
import { makeFen, parseFen } from 'chessops/fen'
import { makeSanAndPlay, parseSan } from 'chessops/san'
import { isNormal, type Color as OpsColor, type NormalMove } from 'chessops/types'
import { charToRole, kingCastlesTo, makeSquare, makeUci, parseSquare, parseUci, roleToChar } from 'chessops/util'
import type { MoveInput } from './study'

export const CHESS960_VARIANT = 'Chess960'
export const isChess960 = (variant?: string) => /^(?:chess\s*960|fischer\s*random(?:\s*chess)?|fischerandom|frc)$/i.test(variant?.trim() ?? '')
export const hasRookFileRights = (fen: string) => /[a-h]/i.test(fen.trim().split(/\s+/)[2] ?? '')

const knightPairs = [[0, 1], [0, 2], [0, 3], [0, 4], [1, 2], [1, 3], [1, 4], [2, 3], [2, 4], [3, 4]]

// Scharnagl numbering gives each legal arrangement one number from 0 to 959.
export function chess960Fen(index = Math.floor(Math.random() * 960)) {
  if (!Number.isInteger(index) || index < 0 || index >= 960) throw new Error('Chess960 position numbers run from 0 to 959.')
  const rank = Array<string>(8).fill('')
  rank[(index % 4) * 2 + 1] = 'B'
  rank[(Math.floor(index / 4) % 4) * 2] = 'B'
  const empty = () => rank.flatMap((piece, file) => piece ? [] : [file])
  rank[empty()[Math.floor(index / 16) % 6]] = 'Q'
  const knightSquares = empty()
  for (const slot of knightPairs[Math.floor(index / 96)]) rank[knightSquares[slot]] = 'N'
  empty().forEach((file, slot) => { rank[file] = 'RKR'[slot] })
  const white = rank.join('')
  return `${white.toLowerCase()}/pppppppp/8/8/8/8/PPPPPPPP/${white} w KQkq - 0 1`
}

export type PositionMove = Pick<Move, 'lan' | 'san' | 'from' | 'to' | 'after' | 'color' | 'piece' | 'captured' | 'promotion'>
export type ChessPosition = Pick<Chess, 'fen' | 'turn' | 'moveNumber' | 'board' | 'get' | 'findPiece' | 'isCheck' | 'isCheckmate' | 'isStalemate' | 'isInsufficientMaterial' | 'isDrawByFiftyMoves' | 'isThreefoldRepetition' | 'isDraw' | 'isGameOver'> & {
  move: (input: MoveInput) => PositionMove
  moves: (options: { square: Square; verbose: true }) => PositionMove[]
}

const shortColor = (color: OpsColor): Color => color === 'white' ? 'w' : 'b'
const opsColor = (color: Color): OpsColor => color === 'w' ? 'white' : 'black'

function positionFromFen(fen: string) {
  const parsed = parseFen(fen)
  if (parsed.isErr || parsed.value.pockets || parsed.value.remainingChecks) throw new Error('Enter a valid Chess960 FEN.')
  const position = OpsChess.fromSetup(parsed.value)
  if (position.isErr || !position.value.castles.castlingRights.equals(parsed.value.castlingRights)) throw new Error('Check the Chess960 kings and castling rights.')
  for (const color of ['white', 'black'] as const) {
    const pieces = position.value.board[color]
    if (pieces.size() > 16 || pieces.intersect(position.value.board.pawn).size() > 8) throw new Error('A side can have at most 16 pieces, including up to eight pawns.')
  }
  return position.value
}

function randomFen(position: OpsChess) {
  const setup = position.toSetup()
  const parts = makeFen(setup).split(' ')
  const rights = (['white', 'black'] as const).flatMap((color) =>
    [...setup.castlingRights.intersect(setup.board[color]).reversed()].map((square) => {
      const file = makeSquare(square)[0]
      return color === 'white' ? file.toUpperCase() : file
    }),
  )
  parts[2] = rights.join('') || '-'
  return parts.join(' ')
}

function apply(position: OpsChess, move: NormalMove): PositionMove {
  const piece = roleToChar(position.board.get(move.from)!.role)
  const castle = castlingSide(position, move)
  const capturedRole = castle ? undefined : position.board.get(move.to)?.role
  const captured = capturedRole ? roleToChar(capturedRole) : piece === 'p' && move.to === position.epSquare ? 'p' : undefined
  const color = shortColor(position.turn)
  const to = makeSquare(castle ? kingCastlesTo(position.turn, castle) : move.to)
  const san = makeSanAndPlay(position, move)
  return { lan: makeUci(move), san, from: makeSquare(move.from), to, after: randomFen(position), color, piece, captured,
    promotion: move.promotion && roleToChar(move.promotion) }
}

class RandomChess implements ChessPosition {
  private readonly position: OpsChess
  private readonly repetitions = new Map<string, number>()

  constructor(fen: string) {
    this.position = positionFromFen(fen)
    this.record()
  }

  fen() { return randomFen(this.position) }
  turn() { return shortColor(this.position.turn) }
  moveNumber() { return this.position.fullmoves }
  isCheck() { return this.position.isCheck() }
  isCheckmate() { return this.position.isCheckmate() }
  isStalemate() { return this.position.isStalemate() }
  isInsufficientMaterial() { return this.position.isInsufficientMaterial() }
  isDrawByFiftyMoves() { return this.position.halfmoves >= 100 }
  isThreefoldRepetition() { return (this.repetitions.get(this.key()) ?? 0) >= 3 }
  isDraw() { return this.isStalemate() || this.isInsufficientMaterial() || this.isDrawByFiftyMoves() || this.isThreefoldRepetition() }
  isGameOver() { return this.isCheckmate() || this.isDraw() }

  private key() { return makeFen(this.position.toSetup(), { epd: true }) }

  private record() {
    const key = this.key()
    this.repetitions.set(key, (this.repetitions.get(key) ?? 0) + 1)
  }

  get(square: Square) {
    const piece = this.position.board.get(parseSquare(square))
    return piece && { color: shortColor(piece.color), type: roleToChar(piece.role) }
  }

  findPiece({ type, color }: { type: PieceSymbol; color: Color }) {
    return [...this.position.board.pieces(opsColor(color), charToRole(type))].map(makeSquare)
  }

  board() {
    return Array.from({ length: 8 }, (_, row) => Array.from({ length: 8 }, (_, file) => {
      const square = makeSquare((7 - row) * 8 + file)
      const piece = this.get(square)
      return piece ? { ...piece, square } : null
    }))
  }

  moves({ square }: { square: Square; verbose: true }) {
    const from = parseSquare(square)
    const role = this.position.board.getRole(from)
    return [...this.position.dests(from)].flatMap((to) => {
      const promotions = role === 'pawn' && (to < 8 || to >= 56) ? ['queen', 'rook', 'bishop', 'knight'] as const : [undefined]
      return promotions.map((promotion) => apply(this.position.clone(), { from, to, promotion }))
    })
  }

  move(input: MoveInput) {
    const coordinate = typeof input === 'string' ? parseUci(input) : input ? parseUci(`${input.from}${input.to}${input.promotion ?? ''}`) : undefined
    const move = coordinate ?? (typeof input === 'string' ? parseSan(this.position, input.replace(/0/g, 'O')) : undefined)
    if (!move || !isNormal(move) || !this.position.dests(move.from).has(move.to) || !this.position.isLegal(move)) throw new Error('That move is illegal in this Chess960 position.')
    const result = apply(this.position, move)
    this.record()
    return result
  }
}

export function openPosition(fen: string, chess960 = false): ChessPosition {
  return chess960 ? new RandomChess(fen) : new Chess(fen)
}
