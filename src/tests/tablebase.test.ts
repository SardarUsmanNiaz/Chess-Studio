import { describe, expect, it } from 'vitest'
import { addMoves, continuation, createStudy } from '../lib/study'
import { decodeEndgame, getTablebaseDrop, supportsTablebase, tablebaseReviewMoves } from '../lib/tablebase'

const fen = '4k3/6KP/8/8/8/8/7p/8 w - - 0 1'
const position = {
  category: 'win',
  moves: [
    { uci: 'h7h8q', category: 'loss' },
    { uci: 'g7g8', category: 'draw' },
    { uci: 'g7h6', category: 'win' },
    { uci: 'h7h8r', category: 'blessed-loss' },
    { uci: 'g7f6', category: 'syzygy-win' },
    { uci: 'e2e4', category: 'loss' },
  ],
}

describe('endgame tablebase', () => {
  it('limits queries to ordinary positions with at most seven pieces and without castling rights', () => {
    expect(supportsTablebase(fen)).toBe(true)
    expect(supportsTablebase(fen, 'Standard')).toBe(true)
    expect(supportsTablebase(fen, 'Chess960')).toBe(false)
    expect(supportsTablebase('4k3/8/8/8/8/8/8/R3K2R w KQ - 0 1')).toBe(false)
    expect(supportsTablebase(createStudy().nodes.root.fen)).toBe(false)
  })

  it('reverses child outcomes for the player making the move and ignores illegal moves', () => {
    const { category, moves } = decodeEndgame(fen, position)
    expect(category).toBe('win')
    expect(moves.map(({ san, category }) => [san, category])).toEqual([
      ['h8=Q+', 'win'], ['Kg8', 'draw'], ['Kh6', 'loss'], ['h8=R+', 'cursed-win'], ['Kf6', 'syzygy-loss'],
    ])
  })

  it('flags exact outcome drops by move, without mistaking ambiguous results for losses', () => {
    const game = addMoves(createStudy(fen), 'root', ['g7g8', 'h2h1q'])
    const moves = tablebaseReviewMoves(continuation(game.study, 'root'))
    const endgame = decodeEndgame(fen, position)
    expect(moves.map(({ index, uci }) => [index, uci])).toEqual([[1, 'g7g8'], [2, 'h2h1q']])
    expect(getTablebaseDrop(moves[0], endgame)).toMatchObject({ index: 1, san: 'Kg8', from: 'win', to: 'draw' })
    expect(getTablebaseDrop({ ...moves[0], uci: 'h7h8q' }, endgame)).toBeUndefined()
    expect(getTablebaseDrop({ ...moves[0], uci: 'g7f6' }, endgame)).toBeUndefined()
    expect(getTablebaseDrop({ ...moves[0], uci: 'h7h8r' }, endgame)).toMatchObject({ from: 'win', to: 'draw' })
  })
})
