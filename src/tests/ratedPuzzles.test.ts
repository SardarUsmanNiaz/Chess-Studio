import { validateFen } from 'chess.js'
import { describe, expect, it } from 'vitest'
import { CURATED_PUZZLES, loadPuzzleLibrary, PUZZLE_THEMES } from '../data/puzzles'
import { openPosition } from '../lib/chess960'
import { dailyPuzzleForDate, defaultPuzzleRatingProfile, isBetterRush, selectNextRatedPuzzle, startRushRun, updatePuzzleRating } from '../lib/ratedPuzzles'

describe('curated and CC0 human-game tactical puzzles', () => {
  it('loads 2,500+ verified puzzles with unique ids, opening tags, and full theme coverage', async () => {
    const library = await loadPuzzleLibrary()
    expect(library.puzzles.length).toBeGreaterThanOrEqual(2500)
    expect(library.openings.length).toBeGreaterThanOrEqual(30)

    const ids = new Set(library.puzzles.map((p) => p.id))
    expect(ids.size).toBe(library.puzzles.length)

    for (const theme of PUZZLE_THEMES) {
      expect(library.puzzles.filter((p) => p.themes.includes(theme)).length, `theme ${theme}`).toBeGreaterThanOrEqual(40)
    }
  })

  it('has valid FENs, legal setup moves, and legal odd-length forcing lines across all 2,500+ puzzles', async () => {
    const { puzzles } = await loadPuzzleLibrary()
    for (const puzzle of puzzles) {
      expect(validateFen(puzzle.fen).ok, `${puzzle.id} valid FEN`).toBe(true)
      expect(puzzle.moves.length % 2, `${puzzle.id} odd move count`).toBe(1)

      if (puzzle.preFen && puzzle.setupMove) {
        expect(validateFen(puzzle.preFen).ok, `${puzzle.id} valid preFen`).toBe(true)
        const pre = openPosition(puzzle.preFen)
        expect(() => pre.move(puzzle.setupMove!), `${puzzle.id} setup move ${puzzle.setupMove}`).not.toThrow()
        expect(pre.fen(), `${puzzle.id} setup reaches puzzle.fen`).toBe(puzzle.fen)
      }

      const board = openPosition(puzzle.fen)
      for (const [idx, uci] of puzzle.moves.entries()) {
        expect(() => board.move(uci), `${puzzle.id} step ${idx} (${uci})`).not.toThrow()
      }
      if (puzzle.themes.includes('Mate in 1')) {
        expect(puzzle.moves.length, `${puzzle.id} Mate in 1 length`).toBe(1)
        expect(board.isCheckmate(), `${puzzle.id} Mate in 1 checkmate`).toBe(true)
      }
    }
  }, 20_000)

  it('updates puzzle Elo rating, streak, daily completion, opening filtering, and rush ranking', async () => {
    const { puzzles, openings } = await loadPuzzleLibrary()
    const { next, delta } = updatePuzzleRating(defaultPuzzleRatingProfile, CURATED_PUZZLES[12], true, true, Date.UTC(2026, 11, 7))
    expect(delta).toBeGreaterThan(0)
    expect(next.rating).toBeGreaterThan(1000)
    expect(next.streak).toBe(1)
    expect(next.dailySolvedDate).toBeDefined()

    const { next: afterFail, delta: lossDelta } = updatePuzzleRating(next, CURATED_PUZZLES[0], false, false)
    expect(lossDelta).toBeLessThan(0)
    expect(afterFail.streak).toBe(0)

    const d1 = dailyPuzzleForDate(puzzles, '2026-12-07')
    const d2 = dailyPuzzleForDate(puzzles, '2026-12-07')
    expect(d1.id).toBe(d2.id)

    const picked = selectNextRatedPuzzle(puzzles, next, 'Fork')
    expect(picked.themes).toContain('Fork')

    const byOpening = selectNextRatedPuzzle(puzzles, next, 'all', undefined, openings[0])
    expect(byOpening.opening).toBe(openings[0])

    const run = startRushRun(puzzles, 'survival', 1000)
    expect(run.queue[0].rating).toBeLessThanOrEqual(run.queue.at(-1)!.rating)
    expect(isBetterRush({ id: '3m', solved: 12, elapsedMs: 120000, achievedAt: 1 }, { id: '3m', solved: 10, elapsedMs: 90000, achievedAt: 0 })).toBe(true)
  })
})
