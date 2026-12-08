import { DEFAULT_POSITION } from 'chess.js'
import { describe, expect, it } from 'vitest'
import { GM_MASTERPIECES } from '../data/gmGames'
import { openPosition } from '../lib/chess960'

describe('Guess the GM Move masterpieces', () => {
  it('contains 12 unique classic games with 100% legal SAN move sequences', () => {
    expect(GM_MASTERPIECES.length).toBeGreaterThanOrEqual(12)
    const ids = new Set(GM_MASTERPIECES.map((g) => g.id))
    expect(ids.size).toBe(GM_MASTERPIECES.length)

    for (const game of GM_MASTERPIECES) {
      const board = openPosition(DEFAULT_POSITION)
      for (const [idx, san] of game.moves.entries()) {
        expect(() => board.move(san), `${game.id} ply ${idx} (${san})`).not.toThrow()
      }
      expect(game.startPly).toBeLessThan(game.moves.length)
    }
  })
})
