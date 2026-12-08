import type { Color } from 'chess.js'
import {
  matchStudioStudy, replayBotMatch, resignBotMatch, scoutAtRating, TIME_CONTROLS, turnOf, updateBotMatchClock,
  type BotMatch, type BotName, type PlayMode, type TimeControl,
} from './botMatch'
import { BOT_ROSTER, MAIA_BOTS } from './bots'
import { pathTo, type Study } from './study'

const matchKey = 'chess-studio-bot-match'
const finishedPrefix = 'chess-studio-finished-bot-match:'
const setupKey = 'chess-studio-play-setup'
const storageVersion = 1

export type SetupSide = Color | 'random'
export type PlaySetupPreferences = {
  bot: BotName
  mode: PlayMode
  side: SetupSide
  control: TimeControl
  chess960: boolean
  evaluation: boolean
}

const defaultSetup: PlaySetupPreferences = {
  bot: 'Sable', mode: 'practice', side: 'w', control: '-', chess960: false, evaluation: false,
}

function readRecord(key: string): Record<string, unknown> | undefined {
  const value: unknown = JSON.parse(window.localStorage.getItem(key) ?? 'null')
  if (!value || typeof value !== 'object' || !('version' in value) || value.version !== storageVersion) return undefined
  return value as Record<string, unknown>
}

function parseSetup(value: Record<string, unknown>): PlaySetupPreferences | undefined {
  const { bot, mode, side, control, chess960, evaluation } = value
  if (bot !== 'Scout' && !BOT_ROSTER.some((entry) => entry.name === bot) && !MAIA_BOTS.some((entry) => entry.name === bot)) return undefined
  if (mode !== 'practice' && mode !== 'challenge') return undefined
  if (side !== 'w' && side !== 'b' && side !== 'random') return undefined
  if (typeof control !== 'string' || !Object.hasOwn(TIME_CONTROLS, control)) return undefined
  if (typeof chess960 !== 'boolean' || typeof evaluation !== 'boolean' || (mode === 'challenge' && evaluation)) return undefined
  return { bot: bot as BotName, mode, side, control: control as TimeControl, chess960, evaluation }
}

export function loadPlaySetup(): PlaySetupPreferences {
  try {
    const value = readRecord(setupKey)
    return (value && parseSetup(value)) || defaultSetup
  } catch {
    return defaultSetup
  }
}

export function rememberPlaySetup(setup: PlaySetupPreferences) {
  try {
    window.localStorage.setItem(setupKey, JSON.stringify({ version: storageVersion, ...setup }))
  } catch { /* Setup choices are still available during this session. */ }
}

function isTime(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0
}

function loadBotMatch(keyName: string, now: number): BotMatch | undefined {
  try {
    const value = readRecord(keyName)
    const setup = value && parseSetup(value)
    if (!value || !setup || setup.side === 'random') return undefined
    const { key, fen, startedAt, botRating, assisted, liveAnalysis, moves, elapsed, moveTimes } = value
    if (typeof key !== 'string' || !key || typeof fen !== 'string' || !isTime(startedAt) || typeof assisted !== 'boolean') return undefined
    if (!Array.isArray(moves) || !moves.every((move) => typeof move === 'string' && /^[a-h][1-8][a-h][1-8][qrbn]?$/.test(move))) return undefined
    const bot = setup.bot === 'Scout' && typeof botRating === 'number'
      ? scoutAtRating(botRating)
      : BOT_ROSTER.find((entry) => entry.name === setup.bot) ?? MAIA_BOTS.find((entry) => entry.name === setup.bot)
    if (!bot) return undefined

    let clockData: { elapsed: number; moveTimes: number[] } | undefined
    if (setup.control !== '-') {
      if (!isTime(elapsed) || !Array.isArray(moveTimes) || moveTimes.length !== moves.length || !moveTimes.every(isTime)) return undefined
      clockData = { elapsed, moveTimes }
    }
    const { side: human, mode, control, evaluation, chess960 } = setup
    const match = replayBotMatch({ fen, bot, human, mode, control, evaluation, chess960 }, key, startedAt, moves, clockData?.moveTimes)
    if (!match || !!match.chess960 !== chess960) return undefined
    const clock = match.clock && clockData && { ...match.clock, since: now - clockData.elapsed }
    const restored = { ...match, assisted: assisted || liveAnalysis === true, clock, ...(typeof liveAnalysis === 'boolean' && { liveAnalysis }) }
    if (keyName === matchKey) {
      return match.end || value.finish !== undefined || readRecord(finishedPrefix + key) ? undefined : restored
    }
    if (keyName !== finishedPrefix + key) return undefined
    const finished = value.finish === 'resignation'
      ? resignBotMatch(restored, now)
      : updateBotMatchClock(restored, now)
    return finished.end && finished.end.reason === value.finish ? finished : undefined
  } catch {
    return undefined
  }
}

export function loadSavedBotMatch(now: number) {
  return loadBotMatch(matchKey, now)
}

export function hasSavedBotMatch() {
  return Boolean(loadSavedBotMatch(0))
}

type SaveGame = (study: Study, human: Color) => Promise<void>

export async function saveFinishedBotMatch(match: BotMatch, save: SaveGame) {
  await save(matchStudioStudy(match), match.human)
  try { window.localStorage.removeItem(finishedPrefix + match.key) } catch { /* Library commit already succeeded. */ }
}

export async function flushPendingBotMatches(save: SaveGame) {
  try {
    const storage = window.localStorage
    const keys = Array.from({ length: storage.length }, (_, index) => storage.key(index))
    for (const key of keys) {
      if (!key?.startsWith(finishedPrefix)) continue
      const pending = loadBotMatch(key, 0)
      if (pending) await saveFinishedBotMatch(pending, save).catch(() => { /* Retain the snapshot for a later startup. */ })
    }
  } catch { /* Browser storage can be unavailable. */ }
}

export function watchBotMatchOwnership(owner: string, onChange: () => void) {
  function check(event: StorageEvent) {
    if (event.key !== matchKey && event.key !== null) return
    try {
      if (readRecord(matchKey)?.owner !== owner) onChange()
    } catch { /* Browser storage can be unavailable. */ }
  }
  window.addEventListener('storage', check)
  return () => window.removeEventListener('storage', check)
}

export function rememberBotMatch(match: BotMatch, now: number, owner: string, claim = false) {
  try {
    // Only the tab that most recently opened or started this draft can checkpoint it.
    if (!claim && readRecord(matchKey)?.owner !== owner) return false
    const route = pathTo(match.study, match.id)
    const moves = route.slice(1).map((node) => node.id.split('/').at(-1)!)
    let clockData
    if (match.clock) {
      const { history, since } = match.clock
      const increment = TIME_CONTROLS[match.control].increment * 1000
      const turn = turnOf(match)
      clockData = {
        elapsed: match.end ? history[match.id][turn] - match.clock.remaining[turn] : Math.max(0, now - since),
        moveTimes: route.slice(1).map(({ id, color }, index) => {
          const mover = color!
          return history[route[index].id][mover] + increment - history[id][mover]
        }),
      }
    }
    const stored = JSON.stringify({
      version: storageVersion, owner, key: match.key, fen: route[0].fen,
      startedAt: Number(match.study.headers.StudioStartedAt), bot: match.bot.name, botRating: match.bot.rating,
      mode: match.mode, side: match.human, control: match.control, chess960: !!match.chess960,
      evaluation: match.evaluation, assisted: match.assisted, liveAnalysis: match.liveAnalysis, moves, finish: match.end?.reason, ...clockData,
    })
    window.localStorage.setItem(match.end ? finishedPrefix + match.key : matchKey, stored)
    if (match.end) window.localStorage.removeItem(matchKey)
    return true
  } catch {
    // Storage failures leave the match playable in memory.
    return undefined
  }
}
