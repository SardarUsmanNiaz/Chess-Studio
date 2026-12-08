import { describe, expect, it } from 'vitest'
import { createLibraryGame } from '../lib/library'
import { similarPositions } from '../lib/similarPositions'
import { addMoves, createStudy } from '../lib/study'

describe('similar positions', () => {
  it('locates structures reached through another move order and gives one best match per game', () => {
    const a = addMoves(createStudy(), 'root', ['d4', 'd5', 'Nf3', 'Nf6', 'c4', 'e6'])
    const b = addMoves(createStudy(), 'root', ['Nf3', 'd5', 'd4', 'e6', 'c4', 'Nf6', 'Nc3', 'Be7'])
    const original = createLibraryGame(a.study)
    const transposition = createLibraryGame(b.study)
    const unrelated = createLibraryGame(addMoves(createStudy(), 'root', ['e4', 'c5', 'f4', 'g6']).study)
    const matches = similarPositions(a.study.nodes[a.cursor].fen, [original, unrelated, transposition], original.id)
    expect(matches[0]).toMatchObject({ game: transposition, similarity: 100, node: { san: 'Nf6' } })
    expect(matches.filter(({ game }) => game.id === transposition.id)).toHaveLength(1)
    expect(matches.some(({ game }) => game.id === original.id)).toBe(false)
  })

  it('keeps pawnless endings out of pawn structure searches', () => {
    const game = createLibraryGame(createStudy('7k/8/8/8/8/8/6R1/6K1 w - - 0 1'))
    expect(similarPositions(game.study.nodes.root.fen, [game])).toEqual([])
  })
})
