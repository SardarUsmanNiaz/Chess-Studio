import { describe, expect, it } from 'vitest'
import { initialSchedule, type PersonalPuzzle } from '../lib/puzzles'
import { answerSprint, finishSprint, isBetterSprint, startSprint, SPRINT_DURATION_MS, sprintScore } from '../lib/tacticsSprint'

const startedAt = 100000
const puzzle = {
  ...initialSchedule(startedAt),
  id: 'first', gameId: 'a', nodeId: 'root/f7e6', fen: '7k/5Q2/6K1/8/8/8/8/8 w - - 0 1',
  solution: ['f7g7'], color: 'w', played: 'Qe6', number: 1, kind: 'Blunder',
} satisfies PersonalPuzzle

describe('tactics sprint', () => {
  it('freezes the queue and counts one answer per position', () => {
    const queue: PersonalPuzzle[] = [puzzle, { ...puzzle, id: 'second' }]
    const run = startSprint(queue, startedAt)
    queue.pop()
    const first = answerSprint(run, { lan: 'f7g7', san: 'Qg7#' }, startedAt + 1000)
    const last = answerSprint(first, undefined, startedAt + 2200)
    expect(first.finish).toBeUndefined()
    expect(last.answers.map((answer) => answer.kind)).toEqual(['solved', 'skipped'])
    expect(last.finish?.reason).toBe('complete')
    expect(sprintScore(last)).toEqual({ solved: 1, elapsedMs: 2200 })
    expect(puzzle.attempts).toBe(0)
  })

  it('keeps a wrong move for review and rejects any answer at or after the deadline', () => {
    const run = startSprint([puzzle, { ...puzzle, id: 'second' }], startedAt)
    const first = answerSprint(run, { lan: 'f7e6', san: 'Qe6' }, startedAt + 1000)
    const expired = answerSprint(first, { lan: 'f7g7', san: 'Qg7#' }, startedAt + SPRINT_DURATION_MS)
    expect(expired.answers).toEqual([{ kind: 'missed', played: 'Qe6' }, { kind: 'unanswered' }])
    expect(expired.finish).toEqual({ reason: 'time', elapsedMs: SPRINT_DURATION_MS })
    expect(answerSprint(expired, undefined, startedAt + SPRINT_DURATION_MS + 5000)).toBe(expired)
    expect(finishSprint(first, startedAt + SPRINT_DURATION_MS + 5000, 'stopped').finish).toEqual(expired.finish)
  })

  it('ranks higher scores first, then faster scores', () => {
    expect(isBetterSprint({ solved: 2, elapsedMs: 40000 }, { solved: 1, elapsedMs: 10000 })).toBe(true)
    expect(isBetterSprint({ solved: 2, elapsedMs: 8000 }, { solved: 2, elapsedMs: 10000 })).toBe(true)
    expect(isBetterSprint({ solved: 2, elapsedMs: 10000 }, { solved: 2, elapsedMs: 10000 })).toBe(false)
  })

  it('counts an alternate immediate checkmate', () => {
    const run = answerSprint(startSprint([puzzle], startedAt), { lan: 'f7f8', san: 'Qf8#' }, startedAt + 4000)
    expect(sprintScore(run)).toEqual({ solved: 1, elapsedMs: 4000 })
  })
})
