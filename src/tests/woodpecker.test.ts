import { describe, expect, it } from 'vitest'
import { CURATED_PUZZLES } from '../data/puzzles'
import { createWoodpeckerSet, recordWoodpeckerAnswer, woodpeckerSpeedup } from '../lib/woodpecker'

describe('Woodpecker Method engine', () => {
  it('creates a fixed puzzle set and tracks cycle completion and speedup', () => {
    const set = createWoodpeckerSet(CURATED_PUZZLES, {
      name: 'Starter Tactics',
      minRating: 600,
      maxRating: 1600,
      size: 3,
      theme: 'all',
      now: 1000,
    })

    expect(set.puzzleIds).toHaveLength(3)
    expect(set.currentCycle).toBe(1)
    expect(woodpeckerSpeedup(set.history)).toBeUndefined()

    // Complete Cycle 1 in 60s (2/3 correct)
    const r1 = recordWoodpeckerAnswer(set, set.puzzleIds[0], true, 20_000)
    expect(r1.cycleCompleted).toBeUndefined()
    const r2 = recordWoodpeckerAnswer(r1.next, set.puzzleIds[1], false, 40_000)
    expect(r2.cycleCompleted).toBeUndefined()
    const r3 = recordWoodpeckerAnswer(r2.next, set.puzzleIds[2], true, 61_000)
    expect(r3.cycleCompleted).toBeDefined()
    expect(r3.next.currentCycle).toBe(2)
    expect(r3.next.currentIndex).toBe(0)
    expect(r3.next.history).toHaveLength(1)
    expect(r3.next.history[0].solved).toBe(2)
    expect(r3.next.history[0].elapsedMs).toBe(60_000)

    // Complete Cycle 2 in 30s (3/3 correct) -> 2x speedup
    const c2a = recordWoodpeckerAnswer(r3.next, set.puzzleIds[0], true, 71_000)
    const c2b = recordWoodpeckerAnswer(c2a.next, set.puzzleIds[1], true, 81_000)
    const c2c = recordWoodpeckerAnswer(c2b.next, set.puzzleIds[2], true, 91_000)
    expect(c2c.cycleCompleted).toBeDefined()
    expect(c2c.next.currentCycle).toBe(3)
    expect(c2c.next.history).toHaveLength(2)
    expect(woodpeckerSpeedup(c2c.next.history)).toBe(2)
  })
})
