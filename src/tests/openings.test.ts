import { describe, expect, it } from 'vitest'
import { importPgn } from '../lib/pgn'
import { addMoves, createStudy } from '../lib/study'
import { findOpening, openingAtFen, openingCatalog, openingResults, repertoireFromStudy } from '../lib/openings'

describe('opening catalog', () => {
  it('identifies the Najdorf at the position where the opening becomes named', () => {
    const [study] = importPgn('1. e4 c5 2. Nf3 d6 3. d4 cxd4 4. Nxd4 Nf6 5. Nc3 a6 *')
    expect(openingCatalog.length).toBeGreaterThan(3000)
    expect(findOpening(study)).toMatchObject({ eco: 'B90', name: expect.stringContaining('Najdorf') })
  })

  it('matches a transposition and ignores FEN counters', () => {
    const normal = addMoves(createStudy(), 'root', ['d4', 'd5', 'c4', 'e6', 'Nc3', 'Nf6'])
    const transposed = addMoves(createStudy(), 'root', ['c4', 'e6', 'Nc3', 'd5', 'd4', 'Nf6'])
    const fen = transposed.study.nodes[transposed.cursor].fen.split(' ').slice(0, 4).join(' ')
    expect(openingAtFen(`${fen} 7 14`)).toEqual(findOpening(normal.study, normal.cursor))
    expect(findOpening(transposed.study, transposed.cursor)?.name).toContain('Queen’s Gambit Declined'.replace('’', "'"))
  })

  it('follows the selected branch when alternatives have different defenses', () => {
    const [study] = importPgn('1. e4 c5 (1... e6) 2. Nf3 *')
    expect(findOpening(study)?.name).toContain('Sicilian Defense')
    expect(findOpening(study, 'root/e2e4/e7e6')?.name).toContain('French Defense')
    expect(findOpening(study, 'root')).toBeUndefined()
    expect(openingAtFen(study.nodes['root/e2e4/c7c5'].fen.replace(' - 0', ' c6 0'))?.name).toBe('Sicilian Defense')
  })

  it('retains the last recognized position after a departure from the catalog', () => {
    const [study] = importPgn('1. e4 c5 2. a4 h6 3. a5 h5 *')
    expect(findOpening(study)?.name).toContain('Sicilian Defense')
  })
})

describe('opening practice', () => {
  it('prepares the selected branch for recall as either side', () => {
    const [study] = importPgn('1. e4 c5 (1... e6 2. d4) 2. Nf3 *')
    const line = repertoireFromStudy(study, 'root/e2e4/e7e6/d2d4', 'w')
    expect(line).toMatchObject({ moves: ['e2e4', 'e7e6', 'd2d4'], color: 'w' })
    expect(repertoireFromStudy(study, 'root/e2e4', 'b')).toBeUndefined()
  })

  it('counts completed games from the saved player’s perspective', () => {
    const [study] = importPgn('1. e4 c5 *')
    const [result] = openingResults([
      { study, myColor: 'w', result: '1-0' },
      { study, myColor: 'b', result: '1-0' },
      { study, myColor: 'b', result: '1/2-1/2' },
      { study, myColor: 'w', result: '*' },
      { study, result: '0-1' },
    ])
    expect(result).toEqual({
      name: 'Sicilian Defense', w: { wins: 1, draws: 0, losses: 0 }, b: { wins: 0, draws: 1, losses: 1 },
    })
  })
})
