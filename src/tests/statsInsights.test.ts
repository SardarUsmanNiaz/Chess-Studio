import { describe, expect, it } from 'vitest'
import { createLibraryGame } from '../lib/library'
import { importPgn } from '../lib/pgn'
import type { ReviewedPly } from '../lib/review'
import { aggregateMotifBlindspots, bestOpeningStats } from '../lib/statsInsights'

describe('stats insights', () => {
  it('aggregates recurring tactical blindspots from reviewed error moves', () => {
    const forkMiss: ReviewedPly = {
      nodeId: 'root/e1d1',
      beforeFen: 'r3k3/8/8/1N6/8/8/8/4K3 w - - 0 1',
      afterFen: 'r3k3/8/8/1N6/8/8/8/3K4 b - - 1 1',
      color: 'w',
      played: 'Kd1',
      playedMove: 'e1d1',
      best: ['b5c7', 'e8d7', 'c7a8'],
      beforeScore: { kind: 'cp', value: 450 },
      afterScore: { kind: 'cp', value: 100 },
      bestScore: { kind: 'cp', value: 450 },
      playedScore: { kind: 'cp', value: 100 },
      alternatives: [],
      loss: 20,
      accuracy: 40,
      kind: 'Blunder',
      phase: 'Endgame',
      number: 20,
    }
    const blindspots = aggregateMotifBlindspots([forkMiss, forkMiss])
    expect(blindspots[0]).toEqual({ motif: 'Fork', count: 2 })
  })

  it('computes best opening win-rate statistics across completed games', () => {
    const g1 = createLibraryGame(importPgn('[Result "1-0"]\n\n1. e4 e5 2. Nf3 Nc6 3. Bc4 1-0')[0], { myColor: 'w' })
    const g2 = createLibraryGame(importPgn('[Result "0-1"]\n\n1. d4 d5 2. c4 e6 0-1')[0], { myColor: 'w' })
    const best = bestOpeningStats([g1, g2])
    expect(best[0].wins).toBe(1)
    expect(best[0].winRate).toBe(100)
  })
})
