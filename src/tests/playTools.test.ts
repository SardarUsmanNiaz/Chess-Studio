import { describe, expect, it } from 'vitest'
import { collectPlayedMaterial, enqueuePremove, MAX_PREMOVES, playClockLabel, resolvePremove, shiftPremove } from '../lib/playTools'
import { addMoves, createStudy, pathTo } from '../lib/study'

describe('game board tools', () => {
  it('records an en passant capture and shows the current material balance', () => {
    const { study, cursor } = addMoves(createStudy(), 'root', ['e4', 'Nf6', 'e5', 'd5', 'exd6'])
    const line = pathTo(study, cursor)
    const before = collectPlayedMaterial(line.slice(0, -1))
    const after = collectPlayedMaterial(line)
    expect(before).toEqual({ captured: { w: [], b: [] }, balance: 0 })
    expect(after).toEqual({ captured: { w: ['p'], b: [] }, balance: 1 })
  })

  it('shows promoted material without inventing captured pieces in a custom start', () => {
    const { study, cursor } = addMoves(createStudy('7k/P7/8/8/8/8/8/K7 w - - 0 1'), 'root', ['a8=Q+'])
    expect(collectPlayedMaterial(pathTo(study, cursor))).toEqual({ captured: { w: [], b: [] }, balance: 9 })
  })

  it('checks a queued move only against the position after the reply', () => {
    const { study, cursor } = addMoves(createStudy(), 'root', ['e4', 'e5'])
    const node = study.nodes[cursor]
    expect(resolvePremove(node, { from: 'g1', to: 'f3' }, false)).toBe('g1f3')
    expect(resolvePremove(node, { from: 'h1', to: 'h3' }, false)).toBeUndefined()
  })

  it('keeps promotion choice and recognizes Chess960 castling inputs', () => {
    const promoting = createStudy('7k/P7/8/8/8/8/8/K7 w - - 0 1').nodes.root
    expect(resolvePremove(promoting, { from: 'a7', to: 'a8' }, false)).toBeUndefined()
    expect(resolvePremove(promoting, { from: 'a7', to: 'a8' }, true)).toBe('a7a8q')
    const castle = createStudy('4k3/8/8/8/8/8/8/5KR1 w G - 0 1').nodes.root
    expect(resolvePremove(castle, { from: 'f1', to: 'g1' }, false)).toBe('f1g1')
  })

  it('shows tenths with less than ten seconds and a clear stopped zero', () => {
    expect(playClockLabel(180000)).toBe('3:00')
    expect(playClockLabel(7510)).toBe('0:07.6')
    expect(playClockLabel(1)).toBe('0:00.1')
    expect(playClockLabel(0)).toBe('0:00')
  })

  it('queues up to MAX_PREMOVES premoves and shifts them in FIFO order', () => {
    let q = enqueuePremove([], { from: 'g1', to: 'f3' })
    q = enqueuePremove(q, { from: 'g1', to: 'f3' }) // duplicate ignored
    q = enqueuePremove(q, { from: 'f1', to: 'c4' })
    q = enqueuePremove(q, { from: 'e1', to: 'g1' })
    q = enqueuePremove(q, { from: 'd2', to: 'd3' }) // caps at MAX_PREMOVES
    expect(q).toHaveLength(MAX_PREMOVES)
    expect(q[0]).toEqual({ from: 'f1', to: 'c4' })
    const { next, rest } = shiftPremove(q)
    expect(next).toEqual({ from: 'f1', to: 'c4' })
    expect(rest).toHaveLength(MAX_PREMOVES - 1)
  })
})
