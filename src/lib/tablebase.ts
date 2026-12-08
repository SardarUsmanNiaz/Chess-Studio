import { Chess, validateFen, type Color } from 'chess.js'
import type { StudyNode } from './study'

const tablebase = 'https://tablebase.lichess.ovh/standard'
const cache = new Map<string, EndgameProbe>()
const oppositeCategory = {
  win: 'loss', loss: 'win', draw: 'draw', unknown: 'unknown',
  'cursed-win': 'blessed-loss', 'blessed-loss': 'cursed-win',
  'maybe-win': 'maybe-loss', 'maybe-loss': 'maybe-win',
  'syzygy-win': 'syzygy-loss', 'syzygy-loss': 'syzygy-win',
} as const

export type EndgameCategory = keyof typeof oppositeCategory
export type EndgameResult = 'win' | 'draw' | 'loss'
type EndgameMove = { uci: string; san: string; category: EndgameCategory }
export type EndgameProbe = { category: EndgameCategory; moves: EndgameMove[] }
type TablebaseReviewMove = { fen: string; uci: string; san: string; number: number; index: number; color: Color }
export type EndgameDrop = TablebaseReviewMove & { from: EndgameResult; to: EndgameResult; best?: EndgameMove }

export function supportsTablebase(fen: string, variant?: string) {
  if (variant && !/^(?:chess|standard|classical)$/i.test(variant.trim())) return false
  const [board, , rights] = fen.split(' ')
  const count = board.match(/[kqrbnp]/gi)?.length ?? 0
  return rights === '-' && count >= 2 && count <= 7 && validateFen(fen).ok
}

function isCategory(value: unknown): value is EndgameCategory {
  return typeof value === 'string' && Object.hasOwn(oppositeCategory, value)
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

export function decodeEndgame(fen: string, data: unknown): EndgameProbe {
  if (!isRecord(data) || !isCategory(data.category) || !Array.isArray(data.moves)) {
    throw new Error('Lichess returned an unreadable endgame result.')
  }
  const legal = new Map(new Chess(fen).moves({ verbose: true }).map((move) => [move.lan, move.san]))
  const moves: EndgameMove[] = []
  for (const value of data.moves) {
    if (!isRecord(value) || typeof value.uci !== 'string' || !isCategory(value.category)) continue
    const san = legal.get(value.uci)
    if (!san) continue
    legal.delete(value.uci)
    // Each move is reported from the perspective of the player who moves next.
    moves.push({ uci: value.uci, san, category: oppositeCategory[value.category] })
  }
  return { category: data.category, moves }
}

export function exactOutcome(category: EndgameCategory): EndgameResult | undefined {
  if (category === 'win' || category === 'loss' || category === 'draw') return category
  if (category === 'cursed-win' || category === 'blessed-loss') return 'draw'
}

export function tablebaseReviewMoves(nodes: StudyNode[], variant?: string): TablebaseReviewMove[] {
  return nodes.slice(1).flatMap((node, offset) => {
    const fen = nodes[offset].fen
    if (!node.san || !node.color || node.number === undefined || !supportsTablebase(fen, variant)) return []
    return [{ fen, uci: node.id.split('/').at(-1)!, san: node.san, number: node.number, index: offset + 1, color: node.color }]
  })
}

const ranks: Record<EndgameResult, number> = { win: 2, draw: 1, loss: 0 }

export function getTablebaseDrop(move: TablebaseReviewMove, position: EndgameProbe): EndgameDrop | undefined {
  const from = exactOutcome(position.category)
  const played = position.moves.find(({ uci }) => uci === move.uci)
  const to = played && exactOutcome(played.category)
  if (!from || !to || ranks[from] <= ranks[to]) return
  return { ...move, from, to, best: position.moves.find(({ category }) => exactOutcome(category) === from) }
}

async function requestEndgame(fen: string, signal: AbortSignal, suffix = ''): Promise<unknown | undefined> {
  const url = `${tablebase}${suffix}?${new URLSearchParams({ fen })}`
  let response: Response
  try {
    response = await fetch(url, { signal, credentials: 'omit', referrerPolicy: 'no-referrer' })
  } catch (error) {
    if (signal.aborted) throw error
    throw new Error('Could not reach the Lichess tablebase. Check your connection and try again.')
  }
  if (response.status === 404) return undefined
  if (response.status === 429) throw new Error('Lichess is limiting requests. Wait a minute and try again.')
  if (!response.ok) throw new Error('Lichess could not check this endgame. Try again later.')
  return response.json()
}

export async function probeEndgame(fen: string, signal: AbortSignal) {
  const key = fen.split(' ').slice(0, 5).join(' ')
  const existing = cache.get(key)
  if (existing) return existing
  const data = await requestEndgame(fen, signal)
  if (!data) return undefined
  const decoded = decodeEndgame(fen, data)
  if (cache.size >= 256) cache.delete(cache.keys().next().value!)
  cache.set(key, decoded)
  return decoded
}

export async function probeEndgameLine(fen: string, signal: AbortSignal) {
  const data = await requestEndgame(fen, signal, '/mainline')
  if (data === undefined) return []
  if (!isRecord(data) || !Array.isArray(data.mainline)) throw new Error('Lichess returned an unreadable endgame line.')
  const chess = new Chess(fen)
  return data.mainline.map((move: unknown) => {
    if (!isRecord(move) || typeof move.uci !== 'string' || !/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(move.uci)) {
      throw new Error('Lichess returned an unreadable endgame move.')
    }
    return chess.move(move.uci).lan
  })
}
