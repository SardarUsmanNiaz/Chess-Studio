import { DEFAULT_POSITION } from 'chess.js'
import { describe, expect, it } from 'vitest'
import { BOT_ROSTER } from '../lib/bots'
import { botRecords, adaptiveOpponent, createBotMatch, matchStudioStudy, playBotMatchMove, takeBackBotMatch, updateBotMatchClock } from '../lib/botMatch'
import { createLibraryGame } from '../lib/library'

const settings = {
  fen: DEFAULT_POSITION, human: 'w', bot: BOT_ROSTER[0], mode: 'practice', control: '180+2', evaluation: false,
} as const

describe('bot matches', () => {
  it('subtracts thinking time, adds the increment, and stores PGN clock annotations', () => {
    const start = createBotMatch(settings, 'match-1', 1000)
    const afterWhite = playBotMatchMove(start, 'e2e4', 4500)
    expect(afterWhite.clock?.remaining).toEqual({ w: 178500, b: 180000 })
    expect(afterWhite.study.nodes[afterWhite.id].comments).toEqual(['[%clk 0:02:58.500] [%emt 0:00:03.500]'])
    expect(matchStudioStudy(afterWhite).headers.TimeControl).toBe('180+2')
    const afterBlack = playBotMatchMove(afterWhite, 'e7e5', 5200)
    const undone = takeBackBotMatch(afterBlack, 9000)
    expect(undone.clock?.remaining).toEqual({ w: 180000, b: 180000 })
    expect(undone.id).toBe('root')
    expect(matchStudioStudy(undone).headers.StudioAssisted).toBe('yes')
  })

  it('flags a move at the deadline without crediting an increment or changing the study', () => {
    const game = createBotMatch({ ...settings, mode: 'challenge' }, 'match-2', 1000)
    expect(updateBotMatchClock(game, 181000).end).toEqual({ result: '0-1', reason: 'time' })
    const tooLate = playBotMatchMove(game, 'e2e4', 181000)
    expect(tooLate.id).toBe('root')
    expect(tooLate.clock?.remaining.w).toBe(0)
    expect(takeBackBotMatch(tooLate, 185000)).toBe(tooLate)
  })

  it('draws on time against a bare king', () => {
    const game = createBotMatch({ ...settings, fen: '7k/5Q2/6K1/8/8/8/8/8 w - - 0 1' }, 'match-3', 1000)
    expect(updateBotMatchClock(game, 181000).end).toEqual({ result: '1/2-1/2', reason: 'time-material' })
  })

  it('counts repeated games once each and excludes custom starts and unfinished games', () => {
    const game = (key: string, result: '1-0' | '0-1' | '*', assisted: boolean, fen = DEFAULT_POSITION) => {
      const match = createBotMatch({ ...settings, fen, evaluation: assisted }, key, 1000)
      return createLibraryGame({ ...matchStudioStudy(match), result }, { myColor: 'w' })
    }
    const win = game('match-a', '1-0', false)
    const aidedWin = game('match-b', '1-0', true)
    expect(aidedWin.id).not.toBe(win.id)
    expect(botRecords([win, win, aidedWin, game('match-c', '0-1', false), game('match-d', '*', false),
      game('match-e', '1-0', false, '7k/5Q2/6K1/8/8/8/8/8 w - - 0 1')]).Pip)
      .toMatchObject({ wins: 2, draws: 0, losses: 1, unassistedWin: true })
  })

  it('adjusts Scout between games after two unassisted results at the same level', () => {
    const scout = adaptiveOpponent([])
    expect(scout.rating).toBe(1400)
    const match = (key: string, assisted = false, result = '1-0') => {
      const game = createBotMatch({ ...settings, bot: scout, evaluation: assisted }, key, 1000)
      return createLibraryGame({ ...matchStudioStudy(game), result }, { myColor: 'w' })
    }
    expect(adaptiveOpponent([match('scout-1'), match('scout-2', true)]).rating).toBe(1400)
    expect(adaptiveOpponent([match('scout-1'), match('scout-3')]).rating).toBe(1700)
    expect(adaptiveOpponent([match('scout-4', false, '0-1'), match('scout-5', false, '0-1')]).rating).toBe(1000)
  })

  it('counts earlier named bot games without inferring whether assistance was used', () => {
    const game = createLibraryGame({
      ...createBotMatch(settings, 'match-legacy', 1000).study,
      headers: { Event: 'Computer practice', White: 'You', Black: 'Pip' },
      result: '1-0',
    }, { myColor: 'w' })
    expect(botRecords([game]).Pip).toEqual({ wins: 1, draws: 0, losses: 0, unassistedWin: false })
  })
})
