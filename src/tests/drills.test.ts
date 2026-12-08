import { Chess, validateFen } from 'chess.js'
import { describe, expect, it } from 'vitest'
import { DRILL_CATEGORIES, ENDGAME_DRILLS } from '../data/drills'

describe('endgame and checkmate drills', () => {
  it('provides valid, non-terminal, playable positions across all categories', () => {
    const ids = new Set(ENDGAME_DRILLS.map((d) => d.id))
    expect(ids.size).toBe(ENDGAME_DRILLS.length)
    for (const cat of DRILL_CATEGORIES) {
      expect(ENDGAME_DRILLS.some((d) => d.category === cat)).toBe(true)
    }
    for (const drill of ENDGAME_DRILLS) {
      expect(validateFen(drill.fen).ok, `${drill.id} FEN`).toBe(true)
      const board = new Chess(drill.fen)
      expect(board.turn(), `${drill.id} turn matches side`).toBe(drill.side)
      expect(board.isGameOver(), `${drill.id} not already finished`).toBe(false)
      expect(board.moves().length, `${drill.id} has legal moves`).toBeGreaterThan(0)
    }
  })
})
