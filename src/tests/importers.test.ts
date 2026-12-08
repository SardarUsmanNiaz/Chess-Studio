import { describe, expect, it, vi } from 'vitest'
import { importPublicGames, localGamesFromPgn } from '../lib/importers'
import { mergeChessComAccuracy } from '../lib/library'

const firstPgn = '[White "You"]\n[Black "Opponent"]\n[Result "1-0"]\n[TimeControl "600+5"]\n\n1. e4 c5 2. Nf3 d6 1-0'
const secondPgn = '[White "Opponent"]\n[Black "YOU"]\n[Result "1/2-1/2"]\n\n1. d4 d5 2. c4 e6 1/2-1/2'
const archive = (month: string) => `https://api.chess.com/pub/player/you/games/2026/${month}`

describe('Chess.com game import', () => {
  it('retains valid Chess.com accuracy for each side independently', async () => {
    const fetcher = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(Response.json({ archives: [archive('02')] }))
      .mockResolvedValueOnce(Response.json({ games: [
        { url: 'https://www.chess.com/game/live/1', pgn: firstPgn, accuracies: { white: 0, black: 100 } },
        { url: 'https://www.chess.com/game/live/2', pgn: firstPgn, accuracies: { white: '92.4', black: 74.2 } },
        { url: 'https://www.chess.com/game/live/3', pgn: firstPgn, accuracies: { white: 73.4, black: 100.1 } },
        { url: 'https://www.chess.com/game/live/4', pgn: firstPgn, accuracies: { white: -1, black: null } },
        { url: 'https://www.chess.com/game/live/5', pgn: firstPgn },
      ] }))

    const result = await importPublicGames('chesscom', 'You', 10, { fetcher })
    expect(result.games.map((game) => game.chessComAccuracy)).toEqual([
      { w: 0, b: 100 }, { b: 74.2 }, { w: 73.4 }, undefined, undefined,
    ])
  })

  it('fetches newest archives serially and skips variants, invalid records, and duplicates', async () => {
    const later = { url: 'https://www.chess.com/game/live/9', pgn: firstPgn, end_time: 1730000000, rules: 'chess', time_class: 'rapid', time_control: '600+5' }
    const earlier = { url: 'https://www.chess.com/game/live/8', pgn: secondPgn, end_time: 1720000000, rules: 'chess' }
    const fetcher = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(Response.json({ archives: [archive('01'), archive('02'), 'https://other.example/player/you'] }))
      .mockResolvedValueOnce(Response.json({ games: [{ ...later, pgn: '1. ,', url: 'https://www.chess.com/game/live/10' }, later, later, { ...later, rules: 'chess960' }] }))
      .mockResolvedValueOnce(Response.json({ games: [earlier] }))

    const result = await importPublicGames('chesscom', 'YOU', 2, { fetcher })
    expect(fetcher.mock.calls.map(([url]) => url)).toEqual([
      'https://api.chess.com/pub/player/you/games/archives', archive('02'), archive('01'),
    ])
    expect(result.games).toMatchObject([
      { id: 'chesscom:live/9', white: 'You', myColor: 'w', playedAt: 1730000000000, result: '1-0', timeControl: '600+5' },
      { id: 'chesscom:live/8', black: 'YOU', myColor: 'b', result: '1/2-1/2' },
    ])
    expect(result.games[0].study.headers.TimeClass).toBe('rapid')
    expect(result.skipped).toBe(2)
  })

  it('retains already imported games when a later archive is rate-limited', async () => {
    const fetcher = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(Response.json({ archives: [archive('01'), archive('02')] }))
      .mockResolvedValueOnce(Response.json({ games: [{ url: 'https://www.chess.com/game/daily/9', pgn: firstPgn, rules: 'chess' }] }))
      .mockResolvedValueOnce(new Response(null, { status: 429 }))

    const result = await importPublicGames('chesscom', 'You', 3, { fetcher })
    expect(result.games).toHaveLength(1)
    expect(result.warning).toMatch(/rate limit/i)
  })
})

it('refreshes Chess.com scores on the matching game while preserving the saved study and metadata', () => {
  const [first, second] = localGamesFromPgn(`${firstPgn}\n\n${secondPgn}`, 'You')
  const archived = { ...first, id: 'chesscom:live/1', source: 'chesscom' as const }
  const saved = { ...archived, tags: ['My tag'], myColor: 'b' as const,
    study: { ...archived.study, headers: { ...archived.study.headers, Event: 'My annotation' } },
    chessComAccuracy: { w: 90, b: 78 },
  }
  const incoming = { ...archived, chessComAccuracy: { w: 0 } }

  expect(mergeChessComAccuracy(saved, incoming)).toEqual({ ...saved, chessComAccuracy: { w: 0, b: 78 } })
  expect(mergeChessComAccuracy(saved, { ...incoming, study: second.study })).toBeUndefined()
  expect(mergeChessComAccuracy(saved, { ...incoming, id: 'chesscom:live/2' })).toBeUndefined()
  expect(mergeChessComAccuracy(saved, { ...incoming, source: 'local' })).toBeUndefined()
  expect(mergeChessComAccuracy(saved, { ...incoming, chessComAccuracy: { w: 90 } })).toBeUndefined()
  expect(mergeChessComAccuracy(saved, archived)).toBeUndefined()
})

it('fills in missing scores from a backup while retaining saved Chess.com scores', () => {
  const [first] = localGamesFromPgn(firstPgn)
  const saved = { ...first, id: 'chesscom:live/1', source: 'chesscom' as const, chessComAccuracy: { w: 92 } }
  const backup = { ...saved, chessComAccuracy: { w: 80, b: 0 } }

  expect(mergeChessComAccuracy(saved, backup, 'fill-missing')).toEqual({ ...saved, chessComAccuracy: { w: 92, b: 0 } })
})

describe('Lichess game import', () => {
  it('normalizes PGN and streamed SAN payloads while ignoring unsupported variants', async () => {
    const players = { white: { user: { name: 'Opponent' } }, black: { user: { name: 'YOU' } } }
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(new Response([
      JSON.stringify({ id: 'Zxcv1234', createdAt: 1730000000000, variant: 'standard', perf: 'rapid', pgn: firstPgn }),
      JSON.stringify({ id: 'Asdf5678', createdAt: 1720000000000, variant: 'standard', perf: 'blitz', clock: { initial: 180, increment: 2 }, players, moves: 'd4 d5 c4 e6', status: 'draw' }),
      JSON.stringify({ id: 'Qwer9999', variant: 'antichess', pgn: firstPgn }),
    ].join('\n')))

    const result = await importPublicGames('lichess', 'You', 10, { fetcher })
    const requested = new URL(String(fetcher.mock.calls[0][0]))
    expect(requested.pathname).toBe('/api/games/user/you')
    expect(requested.searchParams.get('max')).toBe('10')
    expect(requested.searchParams.get('clocks')).toBe('true')
    expect(fetcher.mock.calls[0][1]?.headers).toMatchObject({ Accept: 'application/x-ndjson' })
    expect(result.games).toMatchObject([
      { id: 'lichess:Zxcv1234', myColor: 'w', playedAt: 1730000000000, url: 'https://lichess.org/Zxcv1234' },
      { id: 'lichess:Asdf5678', myColor: 'b', timeControl: '180+2', result: '1/2-1/2' },
    ])
    expect(result.games[1].study.nodes['root/d2d4/d7d5/c2c4/e7e6'].san).toBe('e6')
    expect(result.skipped).toBe(1)
  })

  it('surfaces account lookup errors without retrying the endpoint', async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(new Response(null, { status: 404 }))
    await expect(importPublicGames('lichess', 'You', 10, { fetcher })).rejects.toThrow(/public game archive/i)
    expect(fetcher).toHaveBeenCalledOnce()
  })
})

it('assigns the imported player color across a portable PGN file', () => {
  const games = localGamesFromPgn(`${firstPgn}\n\n${secondPgn}`, '  You  ')
  expect(games.map(({ source, myColor }) => ({ source, myColor }))).toEqual([
    { source: 'local', myColor: 'w' }, { source: 'local', myColor: 'b' },
  ])
  expect(localGamesFromPgn(firstPgn, 'You')[0].id).toBe(games[0].id)
})
