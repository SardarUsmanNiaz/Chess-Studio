import { describe, expect, it } from 'vitest'
import { broadcastCatalog, broadcastGameKey, parseBroadcastRound, readBroadcastPgn } from '../lib/broadcasts'
import { importPgn } from '../lib/pgn'

const start = '[Event "Test Open"]\r\n[Site "https://lichess.org/broadcast/test/round-1/roundAb1/boardAb1"]\r\n[White "White Player"]\r\n[Black "Black Player"]\r\n'

describe('Lichess broadcasts', () => {
  it('recognizes a round link, game link or ID', () => {
    expect(parseBroadcastRound('roundAb1')).toBe('roundAb1')
    expect(parseBroadcastRound('https://lichess.org/broadcast/test/round-1/roundAb1/boardAb1?x=y')).toBe('roundAb1')
    expect(parseBroadcastRound('https://example.com/broadcast/test/round-1/roundAb1')).toBeUndefined()
  })

  it('sorts live rounds first and includes finished rounds', () => {
    const round = (id: string, ongoing = false) => ({ tour: { name: 'Classic' }, round: { id, name: 'Round 1', ongoing } })
    expect(broadcastCatalog({ active: [round('roundAb1'), round('roundAb2', true)], past: { currentPageResults: [round('roundAb3')] } })
      .map(({ id, status }) => [id, status])).toEqual([['roundAb2', 'live'], ['roundAb1', 'scheduled'], ['roundAb3', 'finished']])
  })

  it('frames arbitrarily split updates and keeps a board identity across results', async () => {
    const first = `${start}[Result "*"]\r\n\r\n1. e4 e5 *\r\n\r\n\r\n`
    const second = `${start}[Result "1-0"]\r\n\r\n1. e4 e5 2. Nf3 1-0`
    const encoder = new TextEncoder()
    const bytes = new ReadableStream<Uint8Array>({
      start(controller) {
        for (const part of [first.slice(0, 35), first.slice(35, -2), first.slice(-2) + second.slice(0, 19), second.slice(19)]) controller.enqueue(encoder.encode(part))
        controller.close()
      },
    })
    const seen = []
    for await (const pgn of readBroadcastPgn(bytes)) seen.push(importPgn(pgn)[0])
    expect(seen.map((game) => game.result)).toEqual(['*', '1-0'])
    expect(seen.map(broadcastGameKey)).toEqual(['boardAb1', 'boardAb1'])
  })
})
