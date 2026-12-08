import { describe, expect, it } from 'vitest'
import { readBoardMarks, readPositionNote, replaceBoardMarks, replacePositionNote, toggleBoardMark, threatFen } from '../lib/analysisStudy'

describe('analysis annotations', () => {
  it('preserves clocks and board drawings when editing a position note', () => {
    const comments = ['Watch the center. [%clk 0:02:36]', '[%cal Ge2e4,Ra1a8] [%csl Yd5]']
    expect(readPositionNote(comments)).toBe('Watch the center.')
    const updated = replacePositionNote(comments, 'Consider a queenside attack.')
    expect(updated.join(' ')).toContain('[%clk 0:02:36]')
    expect(readPositionNote(updated)).toBe('Consider a queenside attack.')
    expect(readBoardMarks(updated)).toEqual({ arrows: [
      { from: 'e2', to: 'e4', color: 'G' }, { from: 'a1', to: 'a8', color: 'R' },
    ], squares: [{ square: 'd5', color: 'Y' }] })
  })

  it('exports marks as PGN directives and toggles a repeated mark', () => {
    const selected = toggleBoardMark({ squares: [], arrows: [] }, 'e2', 'e4', 'B')
    const withSquare = toggleBoardMark(selected, 'c5', 'c5', 'Y')
    const comments = replaceBoardMarks(['Patience. [%clk 0:02:36]'], withSquare)
    expect(comments).toEqual(['Patience. [%clk 0:02:36]', '[%cal Be2e4] [%csl Yc5]'])
    expect(toggleBoardMark(readBoardMarks(comments), 'e2', 'e4', 'B').arrows).toEqual([])
  })

  it('ignores malformed imported marks and keeps the last color at the same square', () => {
    const marks = readBoardMarks(['[%csl Yc5,Rc5,Xc5] [%cal Ba1h8,Ra1h8,Ye9e4,Ge2e2]'])
    expect(marks).toEqual({ squares: [{ square: 'c5', color: 'R' }], arrows: [{ from: 'a1', to: 'h8', color: 'R' }] })
  })
})

describe('opponent threat positions', () => {
  it('changes the turn, removes stale en passant rights, and preserves castling rights', () => {
    expect(threatFen('rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq e6 0 2'))
      .toBe('rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 1 2')
  })

  it('does not pretend a side can pass out of check', () => {
    expect(threatFen('4r1k1/8/8/8/8/8/8/4K3 w - - 0 1')).toBeUndefined()
  })
})
