import { DEFAULT_POSITION } from 'chess.js'
import { describe, expect, it } from 'vitest'
import type { RepertoireLine } from '../lib/openings'
import { buildRecallPositions, dueRecallPositions, gradeRecallPosition } from '../lib/repertoireRecall'

const first = { id: 'queen-pawn', name: 'Queen’s Gambit', color: 'w', fen: DEFAULT_POSITION,
  moves: ['d2d4', 'd7d5', 'c2c4', 'e7e6', 'b1c3'] } satisfies RepertoireLine
const second = { id: 'english', name: 'English transposition', color: 'w', fen: DEFAULT_POSITION,
  moves: ['c2c4', 'e7e6', 'd2d4', 'd7d5', 'b1c3'] } satisfies RepertoireLine

describe('opening recall', () => {
  it('shares identical decisions through transpositions and keeps distinct planned moves separate', () => {
    const third = { ...second, id: 'english-alt', moves: [...second.moves.slice(0, 4), 'g1f3'] }
    const cards = buildRecallPositions([first, second, third])
    expect(cards).toHaveLength(6)
    expect(cards.filter(({ uci }) => uci === 'b1c3')).toHaveLength(1)
    expect(cards.some(({ uci }) => uci === 'g1f3')).toBe(true)
  })

  it('schedules each position independently, prioritizes misses, and handles old unscheduled lines', () => {
    const cards = buildRecallPositions([first])
    const [left, middle, right] = cards
    const now = 1_000_000
    const correct = gradeRecallPosition(undefined, left.id, 'solved', now)
    const missed = gradeRecallPosition(undefined, middle.id, 'again', now - 600_000)
    expect(dueRecallPositions(cards, [correct, missed], now).map(({ id }) => id)).toEqual([middle.id, right.id])
    expect(gradeRecallPosition(correct, left.id, 'solved', now + 1)).toEqual(correct)
    expect(gradeRecallPosition(correct, left.id, 'again', now + 1).dueAt).toBeLessThan(correct.dueAt)
  })
})
