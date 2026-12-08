import { validateFen } from 'chess.js'
import { createLibraryGame, type LibraryGame } from './library'
import { importPgn } from './pgn'
import { createStudy, type Study } from './study'

export function parseLichessGameId(input: string): string | undefined {
  const trimmed = input.trim()
  const match = trimmed.match(/^(?:https?:\/\/)?(?:www\.)?lichess\.org\/([a-zA-Z0-9]{8})(?:[a-zA-Z0-9]{4})?(?:\/(?:white|black))?(?:[?#].*)?$/i)
  return match?.[1]
}

export function isChessComGameUrl(input: string): boolean {
  return /^(?:https?:\/\/)?(?:www\.)?chess\.com\/(?:game|analysis\/game)\//i.test(input.trim())
}

export type QuickReviewResult =
  | { kind: 'game'; game: LibraryGame }
  | { kind: 'position'; study: Study }

export async function resolveQuickReviewInput(
  input: string,
  options: { signal?: AbortSignal; fetcher?: typeof fetch } = {},
): Promise<QuickReviewResult> {
  const trimmed = input.trim()
  if (!trimmed) throw new Error('Paste a Lichess game URL, PGN, or FEN to review.')

  if (isChessComGameUrl(trimmed)) {
    throw new Error('Chess.com game links are private to their API. Sync your Chess.com username below or paste the game’s PGN directly.')
  }

  const lichessId = parseLichessGameId(trimmed)
  if (lichessId) {
    const fetcher = options.fetcher ?? fetch
    const timeout = AbortSignal.timeout(20000)
    const signal = options.signal ? AbortSignal.any([timeout, options.signal]) : timeout
    let response: Response
    try {
      response = await fetcher(`https://lichess.org/game/export/${lichessId}?clocks=true&evals=false&opening=true`, {
        signal,
        credentials: 'omit',
        headers: { Accept: 'application/x-chess-pgn' },
      })
    } catch {
      options.signal?.throwIfAborted()
      throw new Error('Could not reach Lichess from this browser. Paste the game’s PGN instead.')
    }
    if (response.status === 404) throw new Error('That Lichess game could not be found. Check the URL and try again.')
    if (!response.ok) throw new Error(`Lichess could not export this game (HTTP ${response.status}).`)
    const pgn = await response.text()
    const [study] = importPgn(pgn)
    if (!study?.nodes.root.children.length) throw new Error('That Lichess game has no played moves to review.')
    const game = createLibraryGame(study, {
      source: 'lichess',
      id: `lichess:${lichessId}`,
      url: `https://lichess.org/${lichessId}`,
    })
    return { kind: 'game', game }
  }

  if (validateFen(trimmed).ok) {
    return { kind: 'position', study: createStudy(trimmed) }
  }

  const studies = importPgn(trimmed)
  const study = studies[0]
  if (!study) throw new Error('Could not read that PGN or FEN. Check the notation and try again.')
  if (!study.nodes.root.children.length) {
    return { kind: 'position', study }
  }
  return { kind: 'game', game: createLibraryGame(study) }
}
