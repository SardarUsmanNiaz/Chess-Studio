import { validateFen } from 'chess.js'
import { describe, expect, it } from 'vitest'
import { CURATED_PUZZLES, PUZZLE_THEMES } from '../data/puzzles'
import { openPosition } from '../lib/chess960'
import { dailyPuzzleForDate, isBetterRush, selectNextRatedPuzzle, startRushRun, updatePuzzleRating, defaultPuzzleRatingProfile } from '../lib/ratedPuzzles'

const pieceValue: Record<string, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 }
function material(fen: string, color: 'w' | 'b') {
  const board = openPosition(fen)
  let total = 0
  for (const row of board.board()) {
    for (const cell of row) {
      if (cell && cell.color === color) total += pieceValue[cell.type]
    }
  }
  return total
}

describe('curated multi-move tactical puzzles', () => {
  it('covers every theme and has unique ids', () => {
    const ids = new Set(CURATED_PUZZLES.map((p) => p.id))
    expect(ids.size).toBe(CURATED_PUZZLES.length)
    expect(CURATED_PUZZLES.length).toBeGreaterThanOrEqual(750)
    for (const theme of PUZZLE_THEMES) {
      expect(CURATED_PUZZLES.filter((p) => p.themes.includes(theme)).length, `theme ${theme}`).toBeGreaterThanOrEqual(30)
    }
  })

  it('has valid FENs, legal forcing lines, and genuine checkmates or material gains', () => {
    for (const puzzle of CURATED_PUZZLES) {
      expect(validateFen(puzzle.fen).ok, `${puzzle.id} valid FEN`).toBe(true)
      expect(puzzle.moves.length % 2, `${puzzle.id} odd move count`).toBe(1)

      const board = openPosition(puzzle.fen)
      const solver = board.turn()
      const opp = solver === 'w' ? 'b' : 'w'
      const beforeDiff = material(puzzle.fen, solver) - material(puzzle.fen, opp)

      for (const [idx, uci] of puzzle.moves.entries()) {
        expect(() => board.move(uci), `${puzzle.id} step ${idx} (${uci})`).not.toThrow()
        if (idx < puzzle.moves.length - 1) {
          expect(board.isCheckmate(), `${puzzle.id} should not end early at step ${idx}`).toBe(false)
        }
      }

      if (puzzle.themes.includes('Mate in 1')) {
        expect(puzzle.moves.length, `${puzzle.id} Mate in 1 length`).toBe(1)
        expect(board.isCheckmate(), `${puzzle.id} Mate in 1 checkmate`).toBe(true)
      } else if (puzzle.themes.includes('Mate in 2')) {
        expect(puzzle.moves.length, `${puzzle.id} Mate in 2 length`).toBe(3)
        expect(board.isCheckmate(), `${puzzle.id} Mate in 2 checkmate`).toBe(true)
      } else {
        const afterDiff = material(board.fen(), solver) - material(board.fen(), opp)
        expect(board.isCheckmate() || afterDiff > beforeDiff, `${puzzle.id} wins material or mates`).toBe(true)
      }
    }
  })

  it('updates puzzle Elo rating, streak, daily completion, and rush ranking', () => {
    const { next, delta } = updatePuzzleRating(defaultPuzzleRatingProfile, CURATED_PUZZLES[12], true, true, Date.UTC(2026, 11, 7))
    expect(delta).toBeGreaterThan(0)
    expect(next.rating).toBeGreaterThan(1000)
    expect(next.streak).toBe(1)
    expect(next.dailySolvedDate).toBeDefined()

    const { next: afterFail, delta: lossDelta } = updatePuzzleRating(next, CURATED_PUZZLES[0], false, false)
    expect(lossDelta).toBeLessThan(0)
    expect(afterFail.streak).toBe(0)

    const d1 = dailyPuzzleForDate(CURATED_PUZZLES, '2026-12-07')
    const d2 = dailyPuzzleForDate(CURATED_PUZZLES, '2026-12-07')
    expect(d1.id).toBe(d2.id)

    const picked = selectNextRatedPuzzle(CURATED_PUZZLES, next, 'Fork')
    expect(picked.themes).toContain('Fork')

    const run = startRushRun(CURATED_PUZZLES, 'survival', 1000)
    expect(run.queue[0].rating).toBeLessThanOrEqual(run.queue.at(-1)!.rating)
    expect(isBetterRush({ id: '3m', solved: 12, elapsedMs: 120000, achievedAt: 1 }, { id: '3m', solved: 10, elapsedMs: 90000, achievedAt: 0 })).toBe(true)
  })
})
