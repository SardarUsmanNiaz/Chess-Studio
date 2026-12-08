import { DEFAULT_POSITION } from 'chess.js'
import { describe, expect, it } from 'vitest'
import { BOT_ROSTER } from '../lib/bots'
import { createBotMatch, matchStudioStudy } from '../lib/botMatch'
import { BOT_PERSONALITIES, computeBotCrowns, pickBotBanter, pickBookMove } from '../lib/botPersonalities'
import { createLibraryGame } from '../lib/library'

describe('bot personalities, opening books, and 3-crown ladder', () => {
  it('picks legal signature opening book moves for bots and ignores Chess960', () => {
    const emberReply = pickBookMove('Ember', ['e2e4'], 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1')
    expect(emberReply).toBe('c7c5')
    const sableReply = pickBookMove('Sable', ['e2e4'], 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1')
    expect(sableReply).toBe('c7c6')
    expect(pickBookMove('Ember', ['e2e4'], DEFAULT_POSITION, true)).toBeUndefined()
    expect(pickBotBanter('Ember', 'start')).toBeTruthy()
    expect(BOT_PERSONALITIES.Atlas.style).toBeTruthy()
  })

  it('awards 1 crown for assisted win, 2 for unassisted practice win, and 3 for challenge win', () => {
    const makeGame = (botIndex: number, mode: 'practice' | 'challenge', evaluation: boolean, key: string) => {
      const match = createBotMatch({
        fen: DEFAULT_POSITION, human: 'w', bot: BOT_ROSTER[botIndex], mode, control: '-', evaluation,
      }, key, 1000)
      return createLibraryGame({ ...matchStudioStudy(match), result: '1-0' }, { myColor: 'w' })
    }
    const g1 = makeGame(0, 'practice', true, 'k1') // 1 crown on Pip
    const g2 = makeGame(1, 'practice', false, 'k2') // 2 crowns on Fern
    const g3 = makeGame(2, 'challenge', false, 'k3') // 3 crowns on Rowan
    const { byBot, earned } = computeBotCrowns([g1, g2, g3])
    expect(byBot.Pip).toBe(1)
    expect(byBot.Fern).toBe(2)
    expect(byBot.Rowan).toBe(3)
    expect(earned).toBe(6)
  })
})
