import { Chess } from 'chess.js'
import { describe, expect, it } from 'vitest'
import { OPENING_TRAPS } from '../data/lessons'

describe('interactive opening trap lessons', () => {
  it('contains 10 unique lessons where every setup move, player move, and opponent reply is legal', () => {
    expect(OPENING_TRAPS).toHaveLength(10)
    const ids = new Set(OPENING_TRAPS.map((l) => l.id))
    expect(ids.size).toBe(OPENING_TRAPS.length)

    for (const lesson of OPENING_TRAPS) {
      const chess = new Chess()
      for (const setup of lesson.setupMoves) {
        expect(() => chess.move(setup), `${lesson.id} setup move ${setup}`).not.toThrow()
      }
      expect(chess.turn(), `${lesson.id} side to move`).toBe(lesson.side)
      expect(lesson.steps.length).toBeGreaterThan(0)
      for (const step of lesson.steps) {
        const played = chess.move(step.move)
        expect(played.color, `${lesson.id} step ${step.move}`).toBe(lesson.side)
        if (step.reply) {
          const reply = chess.move(step.reply)
          expect(reply.color, `${lesson.id} reply ${step.reply}`).not.toBe(lesson.side)
        }
      }
    }
  })
})
