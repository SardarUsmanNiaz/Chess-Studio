import { DEFAULT_POSITION } from 'chess.js'
import { describe, expect, it } from 'vitest'
import { encodeMaiaInput, estimateHumanMoveProbabilities, MAIA_TENSOR_SIZE } from '../engine/maiaEncoder'

describe('Maia 112-plane encoder & human policy model', () => {
  it('encodes the starting position into a valid 112x8x8 Float32 tensor', () => {
    const tensor = encodeMaiaInput(DEFAULT_POSITION)
    expect(tensor.length).toBe(MAIA_TENSOR_SIZE)
    // 8 white pawns on plane 0
    let whitePawns = 0
    for (let i = 0; i < 64; i++) whitePawns += tensor[i]
    expect(whitePawns).toBe(8)
    // Castling planes 104..107 are set to 1
    expect(tensor[104 * 64]).toBe(1)
    expect(tensor[107 * 64]).toBe(1)
    // Side-to-move plane 108 is 0 for White
    expect(tensor[108 * 64]).toBe(0)
    // Boundary plane 111 is all 1s
    expect(tensor[111 * 64]).toBe(1)
  })

  it('produces normalized human-move probabilities favoring natural opening moves', () => {
    const estimates = estimateHumanMoveProbabilities(DEFAULT_POSITION, 1500)
    expect(estimates.length).toBe(20)
    const sum = estimates.reduce((acc, m) => acc + m.probability, 0)
    expect(sum).toBeCloseTo(1, 3)
    const topFive = estimates.slice(0, 5).map((m) => m.san)
    expect(topFive.some((san) => san === 'e4' || san === 'd4' || san === 'Nf3')).toBe(true)
  })
})
