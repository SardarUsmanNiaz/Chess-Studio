import { DEFAULT_POSITION } from 'chess.js'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { adaptiveOpponent, clockRemaining, createBotMatch, matchStudioStudy, playBotMatchMove, resignBotMatch, takeBackBotMatch } from '../lib/botMatch'
import { BOT_ROSTER } from '../lib/bots'
import { flushPendingBotMatches, loadPlaySetup, hasSavedBotMatch, loadSavedBotMatch, rememberPlaySetup, rememberBotMatch } from '../lib/savedBotMatch'

const options = {
  fen: DEFAULT_POSITION, human: 'w', bot: BOT_ROSTER[0], mode: 'practice', control: '180+2', evaluation: false,
} as const

describe('saved bot matches', () => {
  const entries = new Map<string, string>()

  beforeEach(() => {
    entries.clear()
    vi.stubGlobal('window', {
      localStorage: {
        get length() { return entries.size },
        getItem: (key: string) => entries.get(key) ?? null,
        key: (index: number) => [...entries.keys()][index] ?? null,
        setItem: (key: string, value: string) => entries.set(key, value),
        removeItem: (key: string) => entries.delete(key),
      },
    })
  })

  afterEach(() => vi.unstubAllGlobals())

  it('restores a paused clock, move annotations, and takeback history', () => {
    const start = createBotMatch(options, 'timed', 1000, 456)
    const afterWhite = playBotMatchMove(start, 'e2e4', 4500)
    const afterBlack = playBotMatchMove(afterWhite, 'e7e5', 5200)
    rememberBotMatch(afterBlack, 7200, 'original tab', true)

    const restored = loadSavedBotMatch(100)!
    expect(hasSavedBotMatch()).toBe(true)
    expect(restored.study).toEqual(afterBlack.study)
    expect(restored.id).toBe(afterBlack.id)
    expect(clockRemaining(restored, 'w', 100)).toBe(176500)
    expect(clockRemaining(restored, 'b', 100)).toBe(181300)
    const next = playBotMatchMove(restored, 'g1f3', 1100)
    expect(next.study.nodes[next.id].comments).toEqual(['[%clk 0:02:57.500] [%emt 0:00:03.000]'])
    expect(takeBackBotMatch(restored, 500).clock?.remaining).toEqual({ w: 180000, b: 180000 })
  })

  it('restores a Chess960 castling move and the original adaptive bot and assistance', () => {
    const match = createBotMatch({
      ...options, control: '-', chess960: true, fen: '4k3/8/8/8/8/8/8/5KR1 w G - 0 1',
      bot: adaptiveOpponent([]), evaluation: true,
    }, 'variant', 1000, 456)
    const played = playBotMatchMove(match, 'f1g1', 1200)
    rememberBotMatch(played, 1300, 'original tab', true)

    expect(loadSavedBotMatch(15)).toEqual(played)
  })

  it('ignores damaged storage and prevents stale tabs from overwriting or clearing the current draft', () => {
    const match = createBotMatch(options, 'initial', 1000)
    rememberBotMatch(match, 1200, 'original tab', true)
    const key = [...entries.keys()][0]
    const valid = entries.get(key)!
    entries.set(key, '{bad JSON')
    expect(hasSavedBotMatch()).toBe(false)
    entries.set(key, JSON.stringify({ ...JSON.parse(valid), moves: ['e2e5'] }))
    expect(hasSavedBotMatch()).toBe(false)
    entries.set(key, JSON.stringify({ ...JSON.parse(valid), version: 2 }))
    expect(hasSavedBotMatch()).toBe(false)
    entries.set(key, valid)

    const resumed = loadSavedBotMatch(100)!
    rememberBotMatch(resumed, 100, 'new tab', true)
    rememberBotMatch(playBotMatchMove(match, 'e2e4', 3500), 3500, 'original tab')
    rememberBotMatch(resignBotMatch(match, 4000), 4000, 'original tab')
    expect(loadSavedBotMatch(200)?.id).toBe('root')
    rememberBotMatch(resignBotMatch(resumed, 300), 300, 'new tab')
    expect(hasSavedBotMatch()).toBe(false)
  })

  it('remembers setup choices and recovers the fresh defaults when preferences are invalid', () => {
    const defaults = { bot: 'Sable', mode: 'practice', side: 'w', control: '-', chess960: false, evaluation: false }
    expect(loadPlaySetup()).toEqual(defaults)
    const picked = { bot: 'Scout', mode: 'challenge', side: 'random', control: '300+3', chess960: true, evaluation: false } as const
    rememberPlaySetup(picked)
    expect(loadPlaySetup()).toEqual(picked)
    const key = [...entries.keys()][0]
    entries.set(key, JSON.stringify({ ...JSON.parse(entries.get(key)!), control: 'toString' }))
    expect(loadPlaySetup()).toEqual(defaults)
  })

  it('retries a finished game after an interrupted Library write without replacing a later draft', async () => {
    const start = createBotMatch(options, 'finished', 1000, 456)
    const played = playBotMatchMove(start, 'e2e4', 4500)
    const finished = resignBotMatch(played, 5200)
    rememberBotMatch(played, 4500, 'owner', true)
    rememberBotMatch(finished, 5300, 'owner')
    expect(hasSavedBotMatch()).toBe(false)

    const unavailable = vi.fn().mockRejectedValue(new Error('IndexedDB unavailable'))
    await flushPendingBotMatches(unavailable)
    expect(unavailable).toHaveBeenCalledWith(matchStudioStudy(finished), finished.human)

    const next = createBotMatch(options, 'new draft', 6000, 456)
    rememberBotMatch(next, 6000, 'owner', true)
    const restored = vi.fn().mockResolvedValue(undefined)
    await flushPendingBotMatches(restored)
    await flushPendingBotMatches(restored)
    expect(restored).toHaveBeenCalledExactlyOnceWith(matchStudioStudy(finished), finished.human)
    expect(loadSavedBotMatch(50)?.key).toBe('new draft')
  })
})
