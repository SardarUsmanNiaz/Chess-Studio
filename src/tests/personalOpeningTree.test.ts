import { describe, expect, it } from 'vitest'
import { createLibraryGame } from '../lib/library'
import { importPgn } from '../lib/pgn'
import { buildPersonalOpeningTree, findOpeningLeaks } from '../lib/personalOpeningTree'

function libGame(pgn: string, result: '1-0' | '0-1' | '1/2-1/2') {
  const study = importPgn(pgn)[0]
  study.result = result
  return createLibraryGame(study, { myColor: 'w' })
}

describe('Personal OpeningTree & Leak Detector', () => {
  it('aggregates W/D/L tree moves and surfaces recurring opening leaks', () => {
    const games = [
      libGame('1. e4 c5 2. Nf3 d6 3. d4 cxd4 0-1', '0-1'),
      libGame('1. e4 c5 2. Nf3 d6 3. d4 cxd4 0-1', '0-1'),
      libGame('1. e4 c5 2. Nf3 d6 3. d4 cxd4 1/2-1/2', '1/2-1/2'),
      libGame('1. e4 e5 2. Nf3 Nc6 3. Bc4 Bc5 1-0', '1-0'),
    ]

    const root = buildPersonalOpeningTree(games, 'w', [])
    expect(root.totalGames).toBe(4)
    expect(root.moves[0].san).toBe('e4')
    expect(root.moves[0].games).toBe(4)

    const afterE4 = buildPersonalOpeningTree(games, 'w', ['e2e4'])
    const sicilian = afterE4.moves.find((m) => m.san === 'c5')
    expect(sicilian?.games).toBe(3)
    expect(sicilian?.isLeak).toBe(true)

    const leaks = findOpeningLeaks(games, 'w')
    expect(leaks.length).toBeGreaterThanOrEqual(1)
    expect(leaks[0].scorePct).toBeLessThanOrEqual(40)
    expect(leaks[0].pathSan.slice(0, 2)).toEqual(['e4', 'c5'])
  })
})
