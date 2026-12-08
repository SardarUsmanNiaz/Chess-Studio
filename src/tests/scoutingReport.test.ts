import { describe, expect, it } from 'vitest'
import type { SavedReview } from '../db/local'
import { createLibraryGame, studySignature } from '../lib/library'
import { importPgn } from '../lib/pgn'
import { buildScoutingReport } from '../lib/scoutingReport'
import type { ReviewedPly } from '../lib/review'

function makeGame(pgn: string, result: '1-0' | '0-1' | '1/2-1/2', playedAt: number) {
  const study = importPgn(pgn)[0]
  study.result = result
  return createLibraryGame(study, { myColor: 'w', playedAt })
}

function makePly(overrides: Partial<ReviewedPly>): ReviewedPly {
  return {
    nodeId: 'root/e2e4',
    number: 10,
    color: 'w',
    phase: 'Middlegame',
    beforeFen: 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1',
    afterFen: 'rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2',
    played: 'Qe2',
    playedMove: 'd1e2',
    best: ['g1f3'],
    alternatives: [],
    beforeScore: { kind: 'cp', value: 420 },
    afterScore: { kind: 'cp', value: -150 },
    bestScore: { kind: 'cp', value: 420 },
    playedScore: { kind: 'cp', value: -150 },
    loss: 50,
    accuracy: 40,
    kind: 'Blunder',
    ...overrides,
  }
}

describe('25-second scouting report & 6-pillar Player DNA', () => {
  it('computes 6 pillars, thrown leads, mistake tags, and tilt metrics', () => {
    const g1 = makeGame('1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 0-1', '0-1', 100_000)
    const g2 = makeGame('1. e4 e5 2. Nf3 Nc6 3. Bc4 Bc5 0-1', '0-1', 200_000)
    const g3 = makeGame('1. d4 d5 2. c4 e6 0-1', '0-1', 300_000)
    const g4 = makeGame('1. c4 e5 2. Nc3 Nf6 0-1', '0-1', 400_000)

    const rev: SavedReview = {
      gameId: g1.id,
      signature: studySignature(g1.study),
      reviewedAt: 100_000,
      report: {
        depth: 12,
        scoringVersion: 2,
        startScore: { kind: 'cp', value: 20 },
        accuracy: { w: 72, b: 84 },
        plies: [
          makePly({ phase: 'Opening', accuracy: 92, kind: 'Best', beforeScore: { kind: 'cp', value: 20 }, afterScore: { kind: 'cp', value: 25 }, loss: 0 }),
          makePly({ phase: 'Middlegame', accuracy: 35, kind: 'Blunder', beforeScore: { kind: 'cp', value: 450 }, afterScore: { kind: 'cp', value: -120 }, loss: 52 }),
        ],
      },
    }

    const report = buildScoutingReport(
      [g1, g2, g3, g4],
      [rev],
      [],
      [{ id: `${g1.id}|root/e2e4`, gameId: g1.id, nodeId: 'root/e2e4', tag: 'Tunnel Vision', updatedAt: 1 }],
    )

    expect(report.pillars).toHaveLength(6)
    expect(report.thrownLeads).toHaveLength(1)
    expect(report.thrownLeads[0].swing).toBeGreaterThanOrEqual(40)
    expect(report.mistakeTags[0]).toMatchObject({ tag: 'Tunnel Vision', count: 1, share: 100 })
    expect(report.tilt.gamesAfterStreak).toBe(2)
    expect(report.workout.headline.length).toBeGreaterThan(5)
  })
})
