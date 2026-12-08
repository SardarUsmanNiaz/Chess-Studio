import { DEFAULT_POSITION } from 'chess.js'
import { describe, expect, it } from 'vitest'
import { createLibraryGame } from '../lib/library'
import { exploreLocalGames, parseLichessExplorer, winBarPercents } from '../lib/openingExplorer'
import { importPgn } from '../lib/pgn'

describe('opening explorer', () => {
  it('indexes local library games and computes move frequencies and W/D/L counts', () => {
    const g1 = createLibraryGame(importPgn('[Result "1-0"]\n\n1. e4 e5 2. Nf3 1-0')[0])
    const g2 = createLibraryGame(importPgn('[Result "0-1"]\n\n1. e4 c5 2. Nf3 0-1')[0])
    const g3 = createLibraryGame(importPgn('[Result "1/2-1/2"]\n\n1. d4 d5 1/2-1/2')[0])
    const root = exploreLocalGames([g1, g2, g3], DEFAULT_POSITION)
    expect(root.total).toBe(3)
    expect(root.moves[0].san).toBe('e4')
    expect(root.moves[0].total).toBe(2)
    expect(root.moves[0].white).toBe(1)
    expect(root.moves[0].black).toBe(1)
    expect(root.moves[1].san).toBe('d4')
    expect(root.moves[1].draws).toBe(1)
  })

  it('parses Lichess Masters explorer responses and computes clean bar percentages', () => {
    const parsed = parseLichessExplorer('masters', {
      white: 50,
      draws: 30,
      black: 20,
      opening: { eco: 'C50', name: 'Italian Game' },
      moves: [{ uci: 'f1c4', san: 'Bc4', white: 30, draws: 15, black: 5 }],
    })
    expect(parsed.opening?.eco).toBe('C50')
    expect(parsed.moves).toHaveLength(1)
    expect(winBarPercents(parsed.moves[0])).toEqual({ white: 60, draws: 30, black: 10 })
  })
})
