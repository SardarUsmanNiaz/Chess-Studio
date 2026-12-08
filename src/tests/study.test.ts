import { Chess, DEFAULT_POSITION } from 'chess.js'
import { describe, expect, it } from 'vitest'
import { addMoves, continuation, createStudy, deleteBranch, pathTo, promoteVariation } from '../lib/study'
import { exportPgn, importPgn } from '../lib/pgn'
import { editorFromFen, editorToFen } from '../lib/position'

describe('study variations', () => {
  it('keeps the original continuation when adding a branch from an earlier position', () => {
    const main = addMoves(createStudy(), 'root', ['e4', 'e5', 'Nf3'])
    const first = main.study.nodes.root.children[0]
    const branch = addMoves(main.study, first, ['c5', 'Nf3'])
    expect(branch.study.nodes[first].children.map((id) => branch.study.nodes[id].san)).toEqual(['e5', 'c5'])
    expect(pathTo(branch.study, branch.cursor).map((node) => node.san)).toEqual([undefined, 'e4', 'c5', 'Nf3'])
  })

  it('reuses an existing move and rejects illegal continuation atomically', () => {
    const main = addMoves(createStudy(), 'root', ['e4'])
    expect(addMoves(main.study, 'root', ['e2e4']).cursor).toBe(main.cursor)
    expect(() => addMoves(main.study, 'root', ['d4', 'd5', 'Kh8'])).toThrow()
    expect(main.study.nodes.root.children).toHaveLength(1)
  })

  it('records promotion, castling and en passant using chess.js rules', () => {
    const position = createStudy('r3k2r/1P6/8/3pP3/8/8/8/R3K2R w KQkq d6 0 1')
    for (const [move, san] of [['b7b8n', 'b8=N'], ['e1g1', 'O-O'], ['e5d6', 'exd6']]) {
      const played = addMoves(position, 'root', [move])
      expect(played.study.nodes[played.cursor].san).toBe(san)
    }
  })

  it('promotes a variation to the main line and deletes branches cleanly', () => {
    const main = addMoves(createStudy(), 'root', ['e4', 'e5', 'Nf3'])
    const first = main.study.nodes.root.children[0]
    const withBranch = addMoves(main.study, first, ['c5', 'd4'])
    const c5Id = `${first}/c7c5`

    const promoted = promoteVariation(withBranch.study, c5Id)
    expect(continuation(promoted, 'root').map((n) => n.san)).toEqual([undefined, 'e4', 'c5', 'd4'])

    const deleted = deleteBranch(promoted, `${first}/e7e5`)
    expect(deleted.fallbackCursor).toBe(first)
    expect(deleted.study.nodes[`${first}/e7e5`]).toBeUndefined()
    expect(deleted.study.nodes[`${first}/e7e5/g1f3`]).toBeUndefined()
    expect(deleted.study.nodes[first].children).toEqual([c5Id])
  })
})

describe('PGN', () => {
  it('round-trips nested variations, results, annotations, and escaped tag values', () => {
    const source = '[Event "Usman \\"Study\\""]\n[Result "1-0"]\n\n1. e4! {Center} e5 (1... c5 2. Nf3 (2. c3)) 2. Nf3 Nc6 1-0'
    const [original] = importPgn(source)
    const [reopened] = importPgn(exportPgn(original))
    expect(reopened.headers.Event).toBe('Usman "Study"')
    expect(reopened.result).toBe('1-0')
    expect(reopened.nodes['root/e2e4'].comments).toEqual(['Center'])
    expect(reopened.nodes['root/e2e4'].nags).toEqual(['$1'])
    expect(reopened.nodes['root/e2e4/c7c5'].children.map((id) => reopened.nodes[id].san)).toEqual(['Nf3', 'c3'])
    const chess = new Chess()
    chess.loadPgn(exportPgn({ ...reopened, headers: { Event: 'Study' } }))
    expect(chess.history()).toEqual(['e4', 'e5', 'Nf3', 'Nc6'])
  })

  it('imports multiple games and honors a black-to-move FEN at move 15', () => {
    const fen = '4k3/8/8/8/8/8/4P3/4K3 b - - 0 15'
    const games = importPgn(`[Event "Custom"]\n[SetUp "1"]\n[FEN "${fen}"]\n\n15... Kf7 *\n\n[Event "Second"]\n\n1. d4 *`)
    expect(games).toHaveLength(2)
    expect(games[0].nodes.root.fen).toBe(fen)
    expect(exportPgn(games[0])).toContain('15... Kf7')
    expect(games[1].nodes.root.fen).toBe(DEFAULT_POSITION)
  })

  it('reports the illegal move instead of silently loading a partial game', () => {
    expect(() => importPgn('1. e4 e5 (1... Ke6) 2. Nf3 *')).toThrow(/Ke6/)
  })
})

describe('position editor', () => {
  it('preserves turn, castling rights, en passant, and counters', () => {
    const fen = 'r3k2r/8/8/3pP3/8/8/8/R3K2R w KQkq d6 0 15'
    expect(editorToFen(editorFromFen(fen))).toBe(fen)
  })

  it('rejects an impossible position with both kings adjacent', () => {
    const board = editorFromFen('8/8/8/8/8/8/4k3/4K3 w - - 0 1')
    expect(() => editorToFen(board)).toThrow(/kings/i)
  })
})
