import type { Color } from 'chess.js'
import { createLibraryGame, isAccuracyPercent, type LibraryGame } from './library'
import { importPgn } from './pgn'
import { addMoves, createStudy, type Study } from './study'

export type ImportSource = 'chesscom' | 'lichess'

type ImportOptions = { signal?: AbortSignal; fetcher?: typeof fetch }
type ImportBatch = { games: LibraryGame[]; skipped: number; warning?: string }
type ChessComGame = {
  url?: string
  uuid?: string
  pgn?: string
  rules?: string
  end_time?: number
  time_class?: string
  time_control?: string
  white?: { username?: string }
  black?: { username?: string }
  accuracies?: { white?: unknown; black?: unknown }
}
type LichessPlayer = { user?: { name?: string; id?: string }; aiLevel?: number }
type LichessGame = {
  id?: string
  pgn?: string
  variant?: string
  perf?: string
  initialFen?: string
  createdAt?: number
  winner?: 'white' | 'black'
  status?: string
  moves?: string
  players?: { white?: LichessPlayer; black?: LichessPlayer }
  clock?: { initial: number; increment: number }
  daysPerTurn?: number
}

export const importSourceNames: Record<ImportSource, string> = { chesscom: 'Chess.com', lichess: 'Lichess' }

export async function importPublicGames(source: ImportSource, usernameInput: string, requestedLimit: number, options: ImportOptions = {}): Promise<ImportBatch> {
  const username = usernameInput.trim().toLowerCase()
  if (!/^[a-z0-9_-]+$/.test(username)) throw new Error('Enter a username using letters, numbers, hyphens, or underscores.')
  const limit = Number.isFinite(requestedLimit) ? Math.max(1, Math.min(100, Math.trunc(requestedLimit))) : 25
  return source === 'chesscom' ? importChessCom(username, limit, options) : importLichess(username, limit, options)
}

export function localGamesFromPgn(pgn: string, username?: string) {
  const games = new Map<string, LibraryGame>()
  for (const study of importPgn(pgn)) {
    if (!study.nodes.root.children.length) continue
    const myColor = sideFor(study.headers.White, study.headers.Black, username)
    const game = createLibraryGame(study, { ...(myColor && { myColor }) })
    games.set(game.id, game)
  }
  if (!games.size) throw new Error('Choose a PGN that includes at least one played move.')
  return [...games.values()]
}

function sideFor(white?: string, black?: string, username?: string): Color | undefined {
  const match = username?.trim().toLowerCase()
  if (!match) return undefined
  if (white?.toLowerCase() === match) return 'w'
  if (black?.toLowerCase() === match) return 'b'
  return undefined
}

async function fetchResponse(url: string, source: ImportSource, accept: string, options: ImportOptions) {
  const name = importSourceNames[source]
  const timeout = AbortSignal.timeout(30000)
  const signal = options.signal ? AbortSignal.any([timeout, options.signal]) : timeout
  let response: Response
  try {
    response = await (options.fetcher ?? fetch)(url, { signal, credentials: 'omit', headers: { Accept: accept } })
  } catch {
    options.signal?.throwIfAborted()
    throw new Error(`${name} could not be reached from this browser. Try again later or import a PGN.`)
  }
  if (response.status === 404) throw new Error(`${name} did not return a public game archive for this username. Check the spelling or import a PGN.`)
  if (response.status === 429) throw new Error(`${name} applied a rate limit. Wait a minute before trying again.`)
  if (response.status === 403) throw new Error(`${name} blocked this browser’s archive request. You can still import a PGN.`)
  if (!response.ok) throw new Error(`${name} could not load the archive (HTTP ${response.status}). Try again later or import a PGN.`)
  return response
}

async function jsonResponse<T>(url: string, options: ImportOptions): Promise<T> {
  const response = await fetchResponse(url, 'chesscom', 'application/json', options)
  try {
    return await response.json() as T
  } catch {
    options.signal?.throwIfAborted()
    throw new Error('Chess.com did not return readable archive data. Try again later or import a PGN.')
  }
}

async function importChessCom(username: string, limit: number, options: ImportOptions): Promise<ImportBatch> {
  const endpoint = `https://api.chess.com/pub/player/${encodeURIComponent(username)}/games/`
  const { archives } = await jsonResponse<{ archives?: string[] }>(`${endpoint}archives`, options)
  if (!Array.isArray(archives)) throw new Error('Chess.com did not return a valid archive list.')
  const months = [...new Set(archives)].filter((url) => typeof url === 'string' && url.startsWith(endpoint) && /^\d{4}\/(?:0[1-9]|1[0-2])$/.test(url.slice(endpoint.length))).sort().reverse()
  const games = new Map<string, LibraryGame>()
  let skipped = 0
  let warning: string | undefined
  for (const url of months) {
    options.signal?.throwIfAborted()
    try {
      const month = await jsonResponse<{ games?: ChessComGame[] }>(url, options)
      if (!Array.isArray(month.games)) throw new Error('Chess.com did not return a valid monthly archive.')
      for (const item of month.games.sort((a, b) => (b?.end_time ?? 0) - (a?.end_time ?? 0))) {
        const game = chessComGame(item, username)
        if (!game) skipped++
        else if (!games.has(game.id)) games.set(game.id, game)
        if (games.size >= limit) break
      }
    } catch (error) {
      options.signal?.throwIfAborted()
      if (!games.size) throw error
      warning = error instanceof Error ? error.message : 'The remaining archives could not be loaded.'
      break
    }
    if (games.size >= limit) break
  }
  return { games: [...games.values()], skipped, warning }
}

function chessComGame(item: ChessComGame | undefined, username: string): LibraryGame | undefined {
  if (!item?.pgn || (item.rules && item.rules !== 'chess')) return undefined
  try {
    const [study] = importPgn(item.pgn)
    if (!study.nodes.root.children.length) return undefined
    const path = item.url?.match(/\/(live|daily)\/(\d+)(?:[/?#]|$)/)
    const id = path ? `${path[1]}/${path[2]}` : item.uuid || item.url
    const white = item.white?.username || study.headers.White
    const black = item.black?.username || study.headers.Black
    const myColor = sideFor(white, black, username)
    const whiteAccuracy = item.accuracies?.white
    const blackAccuracy = item.accuracies?.black
    const chessComAccuracy = {
      ...(isAccuracyPercent(whiteAccuracy) && { w: whiteAccuracy }),
      ...(isAccuracyPercent(blackAccuracy) && { b: blackAccuracy }),
    }
    return createLibraryGame(withTimeClass(study, item.time_class), {
      source: 'chesscom',
      ...(id && { id: `chesscom:${id}` }),
      ...(item.url && { url: item.url }),
      ...(Number.isFinite(item.end_time) && { playedAt: item.end_time! * 1000 }),
      ...(white && { white }),
      ...(black && { black }),
      ...(myColor && { myColor }),
      ...(item.time_control && { timeControl: item.time_control }),
      ...((chessComAccuracy.w !== undefined || chessComAccuracy.b !== undefined) && { chessComAccuracy }),
    })
  } catch {
    return undefined
  }
}

async function importLichess(username: string, limit: number, options: ImportOptions): Promise<ImportBatch> {
  const query = new URLSearchParams({
    max: String(limit), pgnInJson: 'true', clocks: 'true', evals: 'false', opening: 'true',
    perfType: 'ultraBullet,bullet,blitz,rapid,classical,correspondence',
  })
  const response = await fetchResponse(`https://lichess.org/api/games/user/${encodeURIComponent(username)}?${query}`, 'lichess', 'application/x-ndjson', options)
  const games = new Map<string, LibraryGame>()
  let skipped = 0
  let warning: string | undefined
  try {
    if (!response.body) throw new Error('Lichess did not return an archive stream.')
    const reader = response.body.pipeThrough(new TextDecoderStream()).getReader()
    let buffer = ''
    try {
      const readRecord = (record: string) => {
        if (!record.trim() || games.size >= limit) return
        try {
          const game = lichessGame(JSON.parse(record) as LichessGame, username)
          if (game) games.set(game.id, game)
          else skipped++
        } catch {
          skipped++
        }
      }
      while (games.size < limit) {
        options.signal?.throwIfAborted()
        const chunk = await reader.read()
        if (chunk.done) {
          readRecord(buffer)
          break
        }
        const records = (buffer + chunk.value).split('\n')
        buffer = records.pop() ?? ''
        for (const record of records) readRecord(record)
      }
    } finally {
      await reader.cancel().catch(() => {})
      reader.releaseLock()
    }
  } catch (error) {
    options.signal?.throwIfAborted()
    const message = error instanceof Error && error.message.startsWith('Lichess') ? error.message : 'The Lichess archive stream was interrupted. Try again later or import a PGN.'
    if (!games.size) throw new Error(message)
    warning = message
  }
  return { games: [...games.values()].sort((a, b) => b.playedAt - a.playedAt), skipped, warning }
}

function lichessGame(item: LichessGame | null, username: string): LibraryGame | undefined {
  if (!item?.id || !/^[a-z\d]{8}$/i.test(item.id) || (item.variant && item.variant !== 'standard')) return undefined
  const timeControl = item.clock ? `${item.clock.initial}+${item.clock.increment}` : item.daysPerTurn ? `1/${item.daysPerTurn * 86400}` : undefined
  const study = item.pgn ? importPgn(item.pgn)[0] : lichessStudy(item, timeControl)
  if (!study?.nodes.root.children.length) return undefined
  const myColor = sideFor(study.headers.White, study.headers.Black, username)
  return createLibraryGame(withTimeClass(study, item.perf), {
    source: 'lichess',
    id: `lichess:${item.id}`,
    url: `https://lichess.org/${item.id}`,
    ...(Number.isFinite(item.createdAt) && { playedAt: item.createdAt }),
    ...(myColor && { myColor }),
    ...(timeControl && { timeControl }),
  })
}

function lichessStudy(item: LichessGame, timeControl?: string) {
  if (!item.moves?.trim()) return undefined
  const name = (player?: LichessPlayer) => player?.user?.name || player?.user?.id || (player?.aiLevel ? `Stockfish level ${player.aiLevel}` : '?')
  const result = item.winner === 'white' ? '1-0' : item.winner === 'black' ? '0-1'
    : item.status === 'draw' || item.status === 'stalemate' || item.status === 'outoftime' ? '1/2-1/2' : '*'
  return addMoves(createStudy(item.initialFen === 'startpos' ? undefined : item.initialFen, {
    Site: `https://lichess.org/${item.id}`,
    White: name(item.players?.white),
    Black: name(item.players?.black),
    Result: result,
    ...(timeControl && { TimeControl: timeControl }),
  }), 'root', item.moves.trim().split(/\s+/)).study
}

function withTimeClass(study: Study, timeClass?: string): Study {
  return timeClass ? { ...study, headers: { ...study.headers, TimeClass: timeClass } } : study
}
