import { describe, expect, it } from 'vitest'
import type { SavedReview } from '../db/local'
import { createLibraryGame, studySignature } from '../lib/library'
import { buildReview } from '../lib/review'
import { addMoves, createStudy } from '../lib/study'
import { defensivePositions, nextVisionPrompt, verifiedOutcome } from '../lib/advancedTraining'
import { gamePuzzles, gradePuzzle, nextGuidedPractice, puzzleFromReviewMove } from '../lib/puzzles'

const fen = '6k1/8/8/8/8/8/2R5/r6K w - - 0 1'
const root = createStudy(fen)
const { study } = addMoves(root, 'root', ['c2c1', 'a1c1'])
const game = createLibraryGame({ ...study, result: '0-1' }, { myColor: 'w' })
const hold = { kind: 'cp', value: 7 } as const
const lost = { kind: 'cp', value: -399 } as const
const heldLine = ['h1g2', 'g8f7', 'c2f2']
const report = buildReview(game.study, [
  { score: hold, lines: [{ rank: 1, depth: 16, score: hold, moves: heldLine }] },
  { score: lost, lines: [{ rank: 1, depth: 16, score: lost, moves: ['a1c1', 'h1g2'] }] },
  { score: lost, lines: [] },
], 16)
const saved: SavedReview = { gameId: game.id, signature: studySignature(game.study), report, reviewedAt: 1 }

describe('advanced puzzle training', () => {
  it('pulls a viable defense from the losing player’s reviewed moves', () => {
    const positions = defensivePositions([game], [saved])
    expect(positions).toHaveLength(1)
    expect(positions[0]).toMatchObject({ fen, line: heldLine, goal: 'Save the draw', color: 'w', original: 'Rc1' })
    expect(defensivePositions([{ ...game, myColor: 'b' }], [saved])).toEqual([])
    expect(defensivePositions([game], [{ ...saved, signature: 'stale' }])).toEqual([])
  })

  it('credits a comparable defense, and rejects moves that turn a forced mate into a slower one', () => {
    expect(verifiedOutcome(hold, { kind: 'cp', value: 1 }, 'w', true)).toBe(true)
    expect(verifiedOutcome(hold, lost, 'w', true)).toBe(false)
    expect(verifiedOutcome({ kind: 'mate', value: 2 }, { kind: 'mate', value: 3 }, 'w', false)).toBe(false)
    expect(verifiedOutcome({ kind: 'mate', value: -2 }, { kind: 'mate', value: -2 }, 'b', false)).toBe(true)
    expect(verifiedOutcome({ kind: 'mate', value: -2 }, { kind: 'mate', value: 2 }, 'b', false)).toBe(false)
  })

  it('schedules a manually trained miss and recommends it only when its review and side match', () => {
    const now = Date.UTC(2026, 11, 6)
    const move = { ...report.plies[0], kind: 'Miss' as const }
    const updatedReport = { ...report, plies: [move, ...report.plies.slice(1)] }
    const updatedReview = { ...saved, report: updatedReport }
    const puzzle = puzzleFromReviewMove(game.id, move, now)!
    expect(gamePuzzles(game, updatedReport, now)).toHaveLength(0)
    expect(puzzle).toMatchObject({ fen, solution: heldLine, kind: 'Miss' })
    const solved = { ...puzzle, ...gradePuzzle(puzzle, 'solved', now) }
    expect(nextGuidedPractice([solved], [game], [updatedReview], now)).toBeUndefined()
    expect(nextGuidedPractice([solved], [game], [updatedReview], solved.dueAt)?.move.nodeId).toBe(move.nodeId)
    const otherSide = { ...game, myColor: 'b' as const }
    expect(nextGuidedPractice([puzzle], [otherSide], [updatedReview], now)).toBeUndefined()
    expect(nextGuidedPractice([{ ...puzzle, guided: true }], [otherSide], [updatedReview], now)?.move.nodeId).toBe(move.nodeId)
    expect(nextGuidedPractice([puzzle], [game], [{ ...updatedReview, signature: 'stale' }], now)).toBeUndefined()
    const invalid = { ...updatedReview, report: { ...updatedReport, plies: [{ ...move, best: ['h1h8'] }] } }
    expect(nextGuidedPractice([puzzle], [game], [invalid], now)).toBeUndefined()
  })

  it('avoids repeating the destination and can use a move notation prompt', () => {
    const first = nextVisionPrompt('square', undefined, () => 0)
    const next = nextVisionPrompt('move', first.square, () => 0)
    expect(first.label).toBe(first.square)
    expect(next.square).not.toBe(first.square)
    expect(next.label).toBe(`N${next.square}`)
  })
})
