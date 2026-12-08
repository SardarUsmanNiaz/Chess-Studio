import { describe, expect, it } from 'vitest'
import { computeStreakSummary, todayDateKey } from '../lib/streaks'

describe('daily activity streaks and goals', () => {
  it('computes current streak, longest streak, and daily checklist goals', () => {
    const summary = computeStreakSummary([
      { date: '2026-12-01', puzzles: 2, games: 0, reviews: 0, drills: 0 },
      { date: '2026-12-02', puzzles: 1, games: 1, reviews: 0, drills: 0 },
      { date: '2026-12-03', puzzles: 0, games: 1, reviews: 1, drills: 0 },
      { date: '2026-12-06', puzzles: 1, games: 0, reviews: 0, drills: 0 },
      { date: '2026-12-07', puzzles: 3, games: 1, reviews: 0, drills: 1 },
    ], '2026-12-07')
    expect(summary.current).toBe(2)
    expect(summary.longest).toBe(3)
    expect(summary.goals).toEqual({ puzzle: true, game: true, review: true })
  })

  it('preserves streak when yesterday was active even before today starts', () => {
    const summary = computeStreakSummary([
      { date: '2026-12-05', puzzles: 1, games: 0, reviews: 0, drills: 0 },
      { date: '2026-12-06', puzzles: 1, games: 0, reviews: 0, drills: 0 },
    ], '2026-12-07')
    expect(summary.current).toBe(2)
    expect(summary.goals.puzzle).toBe(false)
    expect(todayDateKey(new Date(2026, 11, 7).getTime())).toBe('2026-12-07')
  })
})
