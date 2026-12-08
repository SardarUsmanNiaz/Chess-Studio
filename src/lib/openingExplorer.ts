import type { LibraryGame } from './library'
import { continuation } from './study'

export type ExplorerSource = 'local' | 'masters' | 'lichess'

export type ExplorerMove = {
  uci: string
  san: string
  white: number
  draws: number
  black: number
  total: number
  averageRating?: number
}

export type ExplorerResult = {
  source: ExplorerSource
  opening?: { eco: string; name: string }
  white: number
  draws: number
  black: number
  total: number
  moves: ExplorerMove[]
}

export function normalizeFenKey(fen: string): string {
  return fen.split(' ').slice(0, 4).join(' ')
}

export function exploreLocalGames(games: readonly LibraryGame[], fen: string): ExplorerResult {
  const target = normalizeFenKey(fen)
  const byMove = new Map<string, ExplorerMove>()
  let white = 0
  let draws = 0
  let black = 0

  for (const game of games) {
    const line = continuation(game.study, 'root')
    for (let i = 0; i < line.length - 1; i++) {
      if (normalizeFenKey(line[i].fen) !== target) continue
      const next = line[i + 1]
      const uci = next.id.split('/').at(-1)
      if (!uci || !next.san) continue
      const row = byMove.get(uci) ?? { uci, san: next.san, white: 0, draws: 0, black: 0, total: 0 }
      if (game.result === '1-0') { row.white++; white++ }
      else if (game.result === '0-1') { row.black++; black++ }
      else if (game.result === '1/2-1/2') { row.draws++; draws++ }
      row.total++
      byMove.set(uci, row)
      break
    }
  }

  const moves = [...byMove.values()].sort((a, b) => b.total - a.total || b.white - a.white)
  const total = moves.reduce((sum, m) => sum + m.total, 0)
  return { source: 'local', white, draws, black, total, moves }
}

const remoteCache = new Map<string, ExplorerResult>()

type LichessExplorerResponse = {
  white?: number
  draws?: number
  black?: number
  opening?: { eco?: string; name?: string } | null
  moves?: { uci?: string; san?: string; white?: number; draws?: number; black?: number; averageRating?: number }[]
}

export function parseLichessExplorer(source: 'masters' | 'lichess', payload: LichessExplorerResponse): ExplorerResult {
  const moves: ExplorerMove[] = (payload.moves ?? [])
    .filter((m): m is Required<Pick<typeof m, 'uci' | 'san'>> & typeof m => typeof m.uci === 'string' && typeof m.san === 'string')
    .map((m) => {
      const white = m.white ?? 0
      const draws = m.draws ?? 0
      const black = m.black ?? 0
      return { uci: m.uci, san: m.san, white, draws, black, total: white + draws + black, averageRating: m.averageRating }
    })
    .filter((m) => m.total > 0)
    .sort((a, b) => b.total - a.total)
  const white = payload.white ?? moves.reduce((s, m) => s + m.white, 0)
  const draws = payload.draws ?? moves.reduce((s, m) => s + m.draws, 0)
  const black = payload.black ?? moves.reduce((s, m) => s + m.black, 0)
  const opening = payload.opening?.eco && payload.opening?.name ? { eco: payload.opening.eco, name: payload.opening.name } : undefined
  return { source, opening, white, draws, black, total: white + draws + black, moves }
}

export async function fetchRemoteExplorer(
  source: 'masters' | 'lichess',
  fen: string,
  signal?: AbortSignal,
  fetcher: typeof fetch = fetch,
): Promise<ExplorerResult> {
  const cacheKey = `${source}|${normalizeFenKey(fen)}`
  const cached = remoteCache.get(cacheKey)
  if (cached) return cached

  const base = source === 'masters'
    ? 'https://explorer.lichess.ovh/masters'
    : 'https://explorer.lichess.ovh/lichess?variant=standard&speeds=blitz,rapid,classical&ratings=1600,1800,2000,2200'
  const sep = base.includes('?') ? '&' : '?'
  const response = await fetcher(`${base}${sep}fen=${encodeURIComponent(fen)}&moves=10`, { signal, credentials: 'omit' })
  if (!response.ok) throw new Error(`Explorer returned status ${response.status}.`)
  const data = (await response.json()) as LichessExplorerResponse
  const result = parseLichessExplorer(source, data)
  remoteCache.set(cacheKey, result)
  return result
}

export function winBarPercents(move: Pick<ExplorerMove, 'white' | 'draws' | 'black'>): { white: number; draws: number; black: number } {
  const total = move.white + move.draws + move.black
  if (total <= 0) return { white: 33, draws: 34, black: 33 }
  const white = Math.round((100 * move.white) / total)
  const draws = Math.round((100 * move.draws) / total)
  const black = Math.max(0, 100 - white - draws)
  return { white, draws, black }
}
