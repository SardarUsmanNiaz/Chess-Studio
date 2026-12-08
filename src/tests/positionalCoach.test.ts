import { describe, expect, it } from 'vitest'
import { analyzePositionalChange } from '../lib/positionalCoach'
import type { ReviewedPly } from '../lib/review'

function makePly(overrides: Partial<ReviewedPly>): ReviewedPly {
  return {
    nodeId: 'root/m1',
    number: 12,
    color: 'w',
    phase: 'Middlegame',
    beforeFen: 'r1bq1rk1/ppp2ppp/2np1n2/2b1p3/2B1P3/2NP1N2/PPP2PPP/R1BQ1RK1 w - - 0 7',
    afterFen: 'r1bq1rk1/ppp2ppp/2np1n2/2b1p3/2B1P3/2NP1N2/PPP2P1P/R1BQ1RK1 b - - 0 7',
    played: 'g3',
    playedMove: 'g2g3',
    best: ['c1e3'],
    alternatives: [],
    beforeScore: { kind: 'cp', value: 25 },
    afterScore: { kind: 'cp', value: -45 },
    bestScore: { kind: 'cp', value: 25 },
    playedScore: { kind: 'cp', value: -45 },
    loss: 5.2,
    accuracy: 78,
    kind: 'Inaccuracy',
    ...overrides,
  }
}

describe('positional coach engine', () => {
  it('detects weakening the castled king pawn shield', () => {
    const insight = analyzePositionalChange(makePly({ played: 'g3', playedMove: 'g2g3' }))
    expect(insight?.motif).toBe('King shield')
    expect(insight?.detail).toMatch(/pawn shelter/i)
  })

  it('detects rook seizing an open file', () => {
    const beforeFen = '4r1k1/ppp2ppp/8/8/8/8/PPP2PPP/R5K1 w - - 0 20'
    const insight = analyzePositionalChange(makePly({
      beforeFen,
      afterFen: '4r1k1/ppp2ppp/8/8/8/8/PPP2PPP/3R2K1 b - - 1 20',
      played: 'Rd1',
      playedMove: 'a1d1',
      best: ['a1d1'],
      kind: 'Best',
      loss: 0,
    }))
    expect(insight?.motif).toBe('Open file')
    expect(insight?.arrows?.length).toBeGreaterThan(0)
  })

  it('detects endgame king centralization', () => {
    const beforeFen = '8/5k2/8/8/8/8/4K3/8 w - - 0 40'
    const insight = analyzePositionalChange(makePly({
      phase: 'Endgame',
      beforeFen,
      afterFen: '8/5k2/8/8/8/4K3/8/8 b - - 1 40',
      played: 'Ke3',
      playedMove: 'e2e3',
      best: ['e2e3'],
      kind: 'Best',
      loss: 0,
    }))
    expect(insight?.motif).toBe('Endgame king')
  })
})
