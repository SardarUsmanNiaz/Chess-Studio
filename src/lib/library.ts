import type { Color } from 'chess.js'
import { continuation, type Study } from './study'

export type LibraryGame = {
  id: string
  study: Study
  source: 'local' | 'chesscom' | 'lichess'
  playedAt: number
  white: string
  black: string
  result: string
  myColor?: Color
  timeControl: string
  tags: string[]
  url?: string
  chessComAccuracy?: Partial<Record<Color, number>>
}

const lastMove = (node: string) => node.slice(node.lastIndexOf('/') + 1)

function hash(text: string) {
  let value = 14695981039346656037n
  for (const char of text) value = BigInt.asUintN(64, (value ^ BigInt(char.codePointAt(0)!)) * 1099511628211n)
  return value.toString(36)
}

export function studySignature(study: Study) {
  const main = continuation(study, study.nodes.root.children[0])
  return hash(`${study.nodes.root.chess960 ? '960|' : ''}${study.nodes.root.fen}|${main.map((node) => lastMove(node.id)).join(' ')}`)
}

export function isAccuracyPercent(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 100
}

export function mergeChessComAccuracy(game: LibraryGame, incoming: LibraryGame, strategy: 'refresh' | 'fill-missing' = 'refresh'): LibraryGame | undefined {
  if (game.source !== 'chesscom' || incoming.source !== 'chesscom' || game.id !== incoming.id || !incoming.chessComAccuracy) return undefined

  const previous = game.chessComAccuracy
  const [preferred, fallback] = strategy === 'refresh' ? [incoming.chessComAccuracy, previous] : [previous, incoming.chessComAccuracy]
  const w = preferred?.w ?? fallback?.w
  const b = preferred?.b ?? fallback?.b
  if ((w === previous?.w && b === previous?.b) || studySignature(game.study) !== studySignature(incoming.study)) return undefined

  return { ...game, chessComAccuracy: { ...(w !== undefined && { w }), ...(b !== undefined && { b }) } }
}

function gameDate(date = '') {
  const match = date.match(/^(\d{4})[.-](\d{2}|\?\?)[.-](\d{2}|\?\?)/)
  if (!match) return Date.now()
  const month = match[2] === '??' ? 1 : Number(match[2])
  const day = match[3] === '??' ? 1 : Number(match[3])
  return Date.UTC(Number(match[1]), month - 1, day)
}

export function createLibraryGame(study: Study, overrides: Partial<Omit<LibraryGame, 'study'>> = {}): LibraryGame {
  const { White, Black, Date: date, UTCDate, TimeControl } = study.headers
  const white = White && White !== '?' ? White : 'White'
  const black = Black && Black !== '?' ? Black : 'Black'
  const identity = [studySignature(study), white, black, UTCDate ?? date, study.result]
  if (study.headers.StudioMatch) identity.push(study.headers.StudioMatch)
  const id = `local:${hash(identity.join('|'))}`
  return {
    id, study, source: 'local', playedAt: gameDate(UTCDate ?? date), white, black,
    result: study.result, timeControl: TimeControl && TimeControl !== '?' ? TimeControl : 'Untimed', tags: [],
    ...overrides,
  }
}

export function gameOutcome(game: LibraryGame): 'win' | 'draw' | 'loss' | undefined {
  if (game.result === '1/2-1/2') return 'draw'
  if (!game.myColor || (game.result !== '1-0' && game.result !== '0-1')) return undefined
  return game.result === (game.myColor === 'w' ? '1-0' : '0-1') ? 'win' : 'loss'
}
