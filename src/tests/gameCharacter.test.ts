import { describe, expect, it } from 'vitest'
import { analyzeGameCharacter } from '../lib/gameCharacter'
import type { ReviewedPly, ReviewReport } from '../lib/review'

function ply(index: number, beforeCp: number, afterCp: number, kind: ReviewedPly['kind'] = 'Best', phase: ReviewedPly['phase'] = 'Middlegame'): ReviewedPly {
  return {
    nodeId: `root/m${index}`,
    number: Math.floor(index / 2) + 1,
    color: index % 2 === 0 ? 'w' : 'b',
    phase,
    beforeFen: '8/8/8/8/8/8/8/8 w - - 0 1',
    afterFen: '8/8/8/8/8/8/8/8 b - - 0 1',
    played: 'e4',
    playedMove: 'e2e4',
    best: ['e2e4'],
    alternatives: [],
    beforeScore: { kind: 'cp', value: beforeCp },
    afterScore: { kind: 'cp', value: afterCp },
    bestScore: { kind: 'cp', value: beforeCp },
    playedScore: { kind: 'cp', value: afterCp },
    loss: Math.max(0, Math.abs(beforeCp - afterCp) / 25),
    accuracy: 85,
    kind,
  }
}

describe('game character & complexity archetype', () => {
  it('identifies a Wild Tactical Brawl or Rollercoaster Comeback when evaluation swings wildly', () => {
    const report: ReviewReport = {
      depth: 16,
      scoringVersion: 2,
      startScore: { kind: 'cp', value: 20 },
      accuracy: { w: 68, b: 64 },
      plies: [
        ply(0, 20, 320, 'Blunder'),
        ply(1, 320, -280, 'Blunder'),
        ply(2, -280, 340, 'Blunder'),
        ply(3, 340, -400, 'Blunder'),
        ply(4, -400, 420, 'Blunder'),
      ],
    }
    const result = analyzeGameCharacter(report)
    expect(['Rollercoaster Comeback', 'Wild Tactical Brawl']).toContain(result.archetype)
    expect(result.complexity).toBeGreaterThanOrEqual(60)
    expect(result.sharpPlies.length).toBeGreaterThanOrEqual(4)
  })

  it('identifies an Immortal Masterpiece when accuracy is high with multiple brilliants', () => {
    const report: ReviewReport = {
      depth: 16,
      scoringVersion: 2,
      startScore: { kind: 'cp', value: 20 },
      accuracy: { w: 94, b: 88 },
      plies: [
        ply(0, 20, 40, 'Best'),
        ply(1, 40, 120, 'Brilliant'),
        ply(2, 120, 320, 'Brilliant'),
        ply(3, 320, 600, 'Best'),
      ],
    }
    const result = analyzeGameCharacter(report)
    expect(result.archetype).toBe('Immortal Masterpiece')
  })
})
