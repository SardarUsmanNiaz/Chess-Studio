import { DEFAULT_POSITION } from 'chess.js'
import { describe, expect, it } from 'vitest'
import { computeSquareControl, squareControlStyles } from '../lib/squareControl'

describe('square control heatmap', () => {
  it('accurately counts White and Black square attacks in the starting position', () => {
    const control = computeSquareControl(DEFAULT_POSITION)
    expect(control.e3.white).toBeGreaterThan(0)
    expect(control.e3.black).toBe(0)
    expect(control.e3.net).toBeGreaterThan(0)
    expect(control.e6.black).toBeGreaterThan(0)
    expect(control.e6.white).toBe(0)
    expect(control.e6.net).toBeLessThan(0)
    expect(control.e4).toEqual({ white: 0, black: 0, net: 0 })
  })

  it('styles White-controlled squares green, Black-controlled red, and contested amber', () => {
    // 1. e4 d5 -> d5 is attacked by White pawn on e4 AND defended by Black queen on d8 (contested!)
    const fen = 'rnbqkbnr/ppp1pppp/8/3p4/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2'
    const styles = squareControlStyles(fen)
    expect(styles.d5?.backgroundColor).toContain('247, 198, 49')
    expect(styles.f3?.backgroundColor).toContain('129, 182, 76')
    expect(styles.f6?.backgroundColor).toContain('250, 65, 45')
  })
})
