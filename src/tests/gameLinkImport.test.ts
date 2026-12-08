import { describe, expect, it, vi } from 'vitest'
import { classicExampleGames } from '../lib/examples'
import { isChessComGameUrl, parseLichessGameId, resolveQuickReviewInput } from '../lib/gameLinkImport'
import { importPgn } from '../lib/pgn'

describe('quick review link and notation resolver', () => {
  it('extracts 8-char Lichess game IDs from standard, color, and 12-char URLs', () => {
    expect(parseLichessGameId('https://lichess.org/AbCd1234')).toBe('AbCd1234')
    expect(parseLichessGameId('https://lichess.org/AbCd1234/black#24')).toBe('AbCd1234')
    expect(parseLichessGameId('lichess.org/AbCd1234wxyz')).toBe('AbCd1234')
    expect(parseLichessGameId('https://www.chess.com/game/live/123456')).toBeUndefined()
  })

  it('detects Chess.com game URLs and guides the user to username sync or PGN', async () => {
    expect(isChessComGameUrl('https://www.chess.com/game/live/987654321')).toBe(true)
    await expect(resolveQuickReviewInput('https://www.chess.com/game/live/987654321')).rejects.toThrow(/username/i)
  })

  it('fetches Lichess PGNs with clocks=true and credentials=omit', async () => {
    const samplePgn = '[White "Alice"]\n[Black "Bob"]\n[Result "1-0"]\n\n1. e4 { [%clk 0:05:00] } e5 { [%clk 0:05:00] } 2. Qh5 Nc6 3. Bc4 Nf6 4. Qxf7# 1-0'
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(new Response(samplePgn, { status: 200 }))
    const resolved = await resolveQuickReviewInput('https://lichess.org/XyZ12345', { fetcher })
    expect(fetcher).toHaveBeenCalledOnce()
    const [url, init] = fetcher.mock.calls[0]
    expect(String(url)).toContain('/game/export/XyZ12345')
    expect(String(url)).toContain('clocks=true')
    expect(init?.credentials).toBe('omit')
    expect(resolved.kind).toBe('game')
    if (resolved.kind === 'game') {
      expect(resolved.game.id).toBe('lichess:XyZ12345')
      expect(resolved.game.white).toBe('Alice')
    }
  })

  it('resolves raw PGN games and raw FEN positions locally without network calls', async () => {
    const pgnResult = await resolveQuickReviewInput('1. e4 e5 2. Nf3 Nc6 *')
    expect(pgnResult.kind).toBe('game')
    const fenResult = await resolveQuickReviewInput('r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3')
    expect(fenResult.kind).toBe('position')
  })

  it('parses all classic demo games cleanly with legal moves', () => {
    expect(classicExampleGames).toHaveLength(3)
    for (const demo of classicExampleGames) {
      const [study] = importPgn(demo.pgn)
      expect(study.nodes.root.children.length).toBeGreaterThan(0)
    }
  })
})
