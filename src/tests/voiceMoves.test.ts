import { DEFAULT_POSITION } from 'chess.js'
import { describe, expect, it } from 'vitest'
import { parseSpokenMove } from '../lib/voiceMoves'

describe('Speak-Your-Move voice parser', () => {
  it('parses natural pawn, piece, capture, coordinate, and castling voice commands', () => {
    expect(parseSpokenMove('e4', DEFAULT_POSITION)?.san).toBe('e4')
    expect(parseSpokenMove('echo four', DEFAULT_POSITION)?.san).toBe('e4')
    expect(parseSpokenMove('knight f3', DEFAULT_POSITION)?.san).toBe('Nf3')
    expect(parseSpokenMove('knight to c3', DEFAULT_POSITION)?.san).toBe('Nc3')
    expect(parseSpokenMove('e2 to e4', DEFAULT_POSITION)?.san).toBe('e4')

    const castleFen = 'r1bqk2r/pppp1ppp/2n2n2/2b1p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4'
    expect(parseSpokenMove('castles kingside', castleFen)?.san).toBe('O-O')

    const captureFen = 'r1bqkbnr/ppp1pppp/2n5/1B1p4/4P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 0 4'
    expect(parseSpokenMove('bishop takes c6', captureFen)?.san).toBe('Bxc6+')

    const promoFen = '8/4P3/8/8/8/8/6k1/4K3 w - - 0 1'
    expect(parseSpokenMove('e8 queen', promoFen)?.san).toBe('e8=Q')
  })
})
