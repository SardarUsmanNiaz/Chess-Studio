import { describe, expect, it } from 'vitest'
import { importPgn } from '../lib/pgn'
import { collectReviewClocks, reviewClockHighlights, visibleMoveComments } from '../lib/reviewClocks'
import { continuation } from '../lib/study'

describe('review clock information', () => {
  it('infers time spent with an increment without crossing a missing same-side clock', () => {
    const [study] = importPgn(`[TimeControl "180+2"]

1. e4 {[%clk 0:03:01.500]} e5 {[%clk 0:02:41]}
2. Nf3 Nc6 {[%clk 0:02:31]}
3. Bb5 {[%clk 0:02:30]} a6
4. Ba4 {[%clk 0:02:20]} *`)
    const nodes = continuation(study, 'root')
    const clocks = collectReviewClocks(study)

    expect(clocks.get(nodes[1].id)).toEqual({ beforeMs: 180000, remainingMs: 181500, spentMs: 500 })
    expect(clocks.get(nodes[2].id)).toEqual({ beforeMs: 180000, remainingMs: 161000, spentMs: 21000 })
    expect(clocks.get(nodes[3].id)).toBeUndefined()
    expect(clocks.get(nodes[4].id)?.spentMs).toBe(12000)
    expect(clocks.get(nodes[5].id)).toEqual({ remainingMs: 150000 })
    expect(clocks.get(nodes[7].id)?.spentMs).toBe(12000)
  })

  it('prefers explicit elapsed time and keeps remaining data for PGNs without a known time control', () => {
    const [study] = importPgn('1. e4 {[%clk 0:00:07.23] [%emt 0:00:48.710] Development.} e5 {[%clk 0:01:27]} *')
    const [_, white, black] = continuation(study, 'root')
    const clocks = collectReviewClocks(study)

    expect(clocks.get(white.id)).toEqual({ remainingMs: 7230, spentMs: 48710 })
    expect(clocks.get(black.id)).toEqual({ remainingMs: 87000 })
    expect(visibleMoveComments(white.comments)).toBe('Development.')
    expect(visibleMoveComments(black.comments)).toBe('')
  })

  it('keeps clock notes absent for untimed moves and leaves staged controls unguessed', () => {
    const [untimed] = importPgn('1. e4 {An opening move.} *')
    const [staged] = importPgn('[TimeControl "40/7200:3600"]\n\n1. e4 {[%clk 1:59:59]} *')
    const stagedId = continuation(staged, 'root')[1].id

    expect(collectReviewClocks(untimed).size).toBe(0)
    expect(collectReviewClocks(staged).get(stagedId)).toEqual({ remainingMs: 7199000 })
  })

  it('picks the longest think and greatest loss under pressure for the chosen side', () => {
    const [study] = importPgn(`[TimeControl "60"]

1. e4 {[%clk 0:00:20]} e5 {[%clk 0:00:05]}
2. Nf3 {[%clk 0:00:16]} Nc6 {[%clk 0:00:01]} *`)
    const nodes = continuation(study, 'root')
    const moves = nodes.slice(1).map((node, index) => ({
      nodeId: node.id, color: node.color!, loss: [0, 0, 11, 35][index],
    }))

    const white = reviewClockHighlights(moves, collectReviewClocks(study), 'w')
    expect(white.longest?.index).toBe(1)
    expect(white.pressure?.index).toBe(3)
    const both = reviewClockHighlights(moves, collectReviewClocks(study), 'both')
    expect(both.longest?.index).toBe(2)
    expect(both.pressure?.index).toBe(4)
  })
})
