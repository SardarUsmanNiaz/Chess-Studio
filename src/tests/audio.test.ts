import { describe, expect, it } from 'vitest'
import { classifyMoveSound } from '../lib/audio'

describe('chess audio classification', () => {
  it('classifies quiet moves, captures, castles, checks, and promotions', () => {
    expect(classifyMoveSound({ san: 'Nf3' })).toBe('move')
    expect(classifyMoveSound({ san: 'Bxf7' })).toBe('capture')
    expect(classifyMoveSound({ san: 'O-O' })).toBe('castle')
    expect(classifyMoveSound({ san: 'O-O-O' })).toBe('castle')
    expect(classifyMoveSound({ san: 'Qh5+' })).toBe('check')
    expect(classifyMoveSound({ san: 'Qxf7#' })).toBe('check')
    expect(classifyMoveSound({ san: 'e8=Q+' })).toBe('promote')
  })
})
