import type { Study } from './study'

const origin = 'https://lichess.org'
const roundId = /^[a-zA-Z0-9]{8}$/
type RoundState = 'live' | 'scheduled' | 'finished' | 'unknown'
export type BroadcastRound = { id: string; title: string; round: string; status: RoundState; startsAt?: number }

type CatalogItem = {
  tour?: { name?: string }
  round?: { id?: string; name?: string; startsAt?: number; ongoing?: boolean; finished?: boolean }
}
type CatalogData = { active?: CatalogItem[]; past?: { currentPageResults?: CatalogItem[] } }

export function broadcastCatalog(data: CatalogData): BroadcastRound[] {
  const found = new Map<string, BroadcastRound>()
  for (const item of [...(data.active ?? []), ...(data.past?.currentPageResults ?? [])]) {
    const round = item?.round
    if (!round?.id || !roundId.test(round.id) || typeof item.tour?.name !== 'string' || found.has(round.id)) continue
    const status = round.ongoing ? 'live' : round.finished || data.past?.currentPageResults?.includes(item) ? 'finished' : 'scheduled'
    found.set(round.id, { id: round.id, title: item.tour.name, round: round.name ?? 'Round', startsAt: round.startsAt, status })
  }
  return [...found.values()].sort((a, b) => Number(b.status === 'live') - Number(a.status === 'live'))
}

export function parseBroadcastRound(input: string) {
  const trimmed = input.trim()
  if (roundId.test(trimmed)) return trimmed
  try {
    const url = new URL(trimmed)
    if (url.origin !== origin) return undefined
    return url.pathname.match(/^\/broadcast\/[^/]+\/[^/]+\/([a-zA-Z0-9]{8})(?:\/[a-zA-Z0-9]{8})?\/?$/)?.[1] ??
      url.pathname.match(/^\/api\/(?:stream\/)?broadcast\/round\/([a-zA-Z0-9]{8})\.pgn$/)?.[1]
  } catch { return undefined }
}

export function broadcastGameKey({ headers }: Study) {
  const url = headers.GameURL ?? headers.Site
  if (url?.startsWith(`${origin}/broadcast/`)) {
    const id = new URL(url).pathname.match(/\/broadcast\/[^/]+\/[^/]+\/[a-zA-Z0-9]{8}\/([a-zA-Z0-9]{8})\/?$/)?.[1]
    if (id) return id
  }
  return JSON.stringify([headers.Round, headers.Board, headers.White, headers.Black])
}

async function request(path: string, signal: AbortSignal) {
  const response = await fetch(`${origin}${path}`, { signal, credentials: 'omit' })
  if (!response.ok) {
    if (response.status === 429) throw new Error('Lichess is limiting requests. Try again in a minute.')
    if (response.status === 404) throw new Error('Lichess could not find that broadcast round.')
    throw new Error(`Lichess returned HTTP ${response.status}.`)
  }
  return response
}

export async function getBroadcasts(signal: AbortSignal) {
  return broadcastCatalog(await (await request('/api/broadcast/top', signal)).json() as CatalogData)
}

export function getBroadcastRound(id: string, live: boolean, signal: AbortSignal) {
  if (!roundId.test(id)) throw new Error('Enter a Lichess broadcast round ID.')
  return request(`/api/${live ? 'stream/' : ''}broadcast/round/${id}.pgn?clocks=true`, signal)
}

export async function* readBroadcastPgn(stream: ReadableStream<Uint8Array>) {
  const reader = stream.getReader()
  const decoder = new TextDecoder()
  let buffer = ''
  try {
    for (;;) {
      const { value, done } = await reader.read()
      buffer += decoder.decode(value, { stream: !done })
      const frames = buffer.split(/(?:\r?\n){2,}(?=\[Event\s)/)
      buffer = frames.pop() ?? ''
      for (const frame of frames) if (frame.trim()) yield frame
      // A live update ends with movetext and a blank separator. Blank lines inside the headers are not a boundary.
      if (done || /\s(?:1-0|0-1|1\/2-1\/2|\*)(?:\r?\n){2,}$/.test(buffer)) {
        if (buffer.trim()) yield buffer
        buffer = ''
      }
      if (done) break
      if (buffer.length > 2_000_000) throw new Error('This broadcast sent an oversized game.')
    }
  } finally {
    await reader.cancel().catch(() => {})
    reader.releaseLock()
  }
}
