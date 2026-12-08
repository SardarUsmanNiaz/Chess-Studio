import { describe, expect, it } from 'vitest'
import type { EngineLine } from '../engine/uci'
import { BOT_ROSTER, sampleBotMove } from '../lib/bots'

function line(move: string, score: number, rank: number): EngineLine {
  return { depth: 5, rank, score: { kind: 'cp', value: score }, moves: [move] }
}

describe('computer opponents', () => {
  it('offers ordered estimates and makes the beginner bot more likely to miss a strong move', () => {
    expect(BOT_ROSTER.map((bot) => bot.rating)).toEqual([400, 700, 1000, 1400, 1700, 2000, 2400, null])
    const [beginner, , intermediate] = BOT_ROSTER
    expect(beginner.strength.mode).toBe('sample')
    expect(intermediate.strength.mode).toBe('sample')
    if (beginner.strength.mode !== 'sample' || intermediate.strength.mode !== 'sample') throw new Error('Expected training presets')
    const lines = [line('e2e4', 80, 1), line('f2f3', -320, 2)]
    expect(sampleBotMove(lines, 'w', beginner.strength.tolerance, () => .85)).toBe('f2f3')
    expect(sampleBotMove(lines, 'w', intermediate.strength.tolerance, () => .85)).toBe('e2e4')
  })

  it('weighs evaluations from the bot’s side and accepts a single candidate', () => {
    const lines = [line('f7f6', 320, 1), line('e7e5', -80, 2)]
    expect(sampleBotMove(lines, 'b', 75, () => .1)).toBe('e7e5')
    expect(sampleBotMove(lines.slice(0, 1), 'b', 75, () => .95)).toBe('f7f6')
    expect(sampleBotMove([], 'b', 75)).toBeUndefined()
  })
})
