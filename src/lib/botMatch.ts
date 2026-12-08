import { DEFAULT_POSITION, type Color } from 'chess.js'
import { BOT_ROSTER, MAIA_BOTS, type BotStrength, type ComputerBot, type MaiaBot } from './bots'
import { CHESS960_VARIANT, openPosition, type ChessPosition, type PositionMove } from './chess960'
import { gameOutcome, type LibraryGame } from './library'
import { createStudy, insertMove, pathTo, type MoveInput, type Study } from './study'

export type PlayMode = 'practice' | 'challenge'
export const TIME_CONTROLS = {
  '-': { label: 'Untimed', seconds: 0, increment: 0 },
  '60+0': { label: '1 min Bullet', seconds: 60, increment: 0 },
  '180+0': { label: '3 min Blitz', seconds: 180, increment: 0 },
  '180+2': { label: '3+2 Blitz', seconds: 180, increment: 2 },
  '300+0': { label: '5 min Blitz', seconds: 300, increment: 0 },
  '300+3': { label: '5+3 Blitz', seconds: 300, increment: 3 },
  '600+0': { label: '10 min Rapid', seconds: 600, increment: 0 },
  '900+10': { label: '15+10 Rapid', seconds: 900, increment: 10 },
  '1800+0': { label: '30 min Classical', seconds: 1800, increment: 0 },
} as const
export type TimeControl = keyof typeof TIME_CONTROLS
type Scout = { name: 'Scout'; rating: number; level: 'Adaptive'; description: string; strength: BotStrength }
export type Opponent = ComputerBot | MaiaBot | Scout
export type BotName = Opponent['name']
export type BotRecord = { wins: number; draws: number; losses: number; unassistedWin: boolean }
type Times = Record<Color, number>
type MatchClock = { remaining: Times; since: number; history: Record<string, Times> }
type Result = '1-0' | '0-1' | '1/2-1/2'
type Finish = { result: Result; reason: 'checkmate' | 'stalemate' | 'repetition' | 'material' | 'fifty-move rule' | 'time' | 'time-material' | 'resignation' }
export type BotMatchSetup = { fen: string; human: Color; bot: Opponent; mode: PlayMode; control: TimeControl; evaluation: boolean; chess960?: boolean }
export type BotMatch = Omit<BotMatchSetup, 'fen'> & {
  key: string
  study: ReturnType<typeof createStudy>
  id: string
  assisted: boolean
  liveAnalysis?: boolean
  clock?: MatchClock
  end?: Finish
}

export const opposite = (color: Color): Color => color === 'w' ? 'b' : 'w'
const winResult = (winner: Color) => winner === 'w' ? '1-0' : '0-1'
export const colorName = (color: Color) => color === 'w' ? 'White' : 'Black'
export const turnOf = (match: BotMatch) => match.study.nodes[match.id].fen.split(' ')[1] as Color

function chessResult(chess: ChessPosition): Finish | undefined {
  if (chess.isCheckmate()) return { result: winResult(opposite(chess.turn())), reason: 'checkmate' }
  if (chess.isStalemate()) return { result: '1/2-1/2', reason: 'stalemate' }
  if (chess.isThreefoldRepetition()) return { result: '1/2-1/2', reason: 'repetition' }
  if (chess.isInsufficientMaterial()) return { result: '1/2-1/2', reason: 'material' }
  if (chess.isDrawByFiftyMoves()) return { result: '1/2-1/2', reason: 'fifty-move rule' }
}

export function createBotMatch({ fen, ...setup }: BotMatchSetup, key: string, now: number, startedAt = Date.now()): BotMatch {
  const { bot, human, control, mode } = setup
  const study = createStudy(fen, {
    Event: 'Computer practice',
    ...(setup.chess960 && { Variant: CHESS960_VARIANT }),
    White: human === 'w' ? 'You' : bot.name,
    Black: human === 'b' ? 'You' : bot.name,
    TimeControl: control,
    StudioMatch: key,
    StudioBot: bot.name,
    StudioPlayer: human,
    StudioMode: mode,
    StudioStartedAt: String(startedAt),
    ...(bot.rating === null ? {} : { StudioBotRating: String(bot.rating) }),
  })
  const seconds = TIME_CONTROLS[control].seconds
  const remaining = { w: seconds * 1000, b: seconds * 1000 }
  return {
    ...setup, chess960: study.nodes.root.chess960, key, study, id: 'root', assisted: mode === 'practice' && setup.evaluation,
    clock: seconds ? { remaining, since: now, history: { root: remaining } } : undefined,
    end: chessResult(openPosition(study.nodes.root.fen, study.nodes.root.chess960)),
  }
}

export function clockRemaining(match: BotMatch, color: Color, now: number) {
  const clock = match.clock
  if (!clock) return 0
  return !match.end && turnOf(match) === color
    ? Math.max(0, clock.remaining[color] - Math.max(0, now - clock.since))
    : clock.remaining[color]
}

function pgnTime(ms: number) {
  const hours = Math.floor(ms / 3600000)
  const minutes = Math.floor(ms / 60000) % 60
  const seconds = ((ms % 60000) / 1000).toFixed(3).padStart(6, '0')
  return `${hours}:${String(minutes).padStart(2, '0')}:${seconds}`
}

export function updateBotMatchClock(match: BotMatch, now: number): BotMatch {
  if (match.end || !match.clock) return match
  const turn = turnOf(match)
  if (clockRemaining(match, turn, now) > 0) return match
  const winner = opposite(turn)
  const chess = openPosition(match.study.nodes[match.id].fen, match.chess960)
  const winnerHasMaterial = chess.board().some((rank) => rank.some((piece) => piece?.color === winner && piece.type !== 'k'))
  return {
    ...match,
    clock: { ...match.clock, remaining: { ...match.clock.remaining, [turn]: 0 } },
    end: winnerHasMaterial ? { result: winResult(winner), reason: 'time' } : { result: '1/2-1/2', reason: 'time-material' },
  }
}

export function playBotMatchMove(match: BotMatch, move: MoveInput, now: number): BotMatch {
  const checked = updateBotMatchClock(match, now)
  if (checked.end) return checked
  const chess = openPosition(match.study.nodes.root.fen, match.chess960)
  for (const node of pathTo(match.study, match.id).slice(1)) chess.move(node.id.split('/').at(-1)!)
  const played = chess.move(move)
  const study = { ...match.study, nodes: { ...match.study.nodes } }
  return appendBotMatchMove(match, chess, played, now, study)
}

function appendBotMatchMove(match: BotMatch, chess: ChessPosition, played: PositionMove, now: number, study: Study): BotMatch {
  const id = insertMove(study.nodes, match.id, played)
  let clock = match.clock
  if (clock) {
    const remaining = { ...clock.remaining, [played.color]: clockRemaining(match, played.color, now) + TIME_CONTROLS[match.control].increment * 1000 }
    study.nodes[id].comments = [`[%clk ${pgnTime(remaining[played.color])}] [%emt ${pgnTime(Math.max(0, now - clock.since))}]`]
    clock = { remaining, since: now, history: { ...clock.history, [id]: remaining } }
  }
  return { ...match, study, id, clock, end: chessResult(chess) }
}

export function replayBotMatch(setup: BotMatchSetup, key: string, startedAt: number, moves: string[], moveTimes?: number[]) {
  let match = createBotMatch(setup, key, 0, startedAt)
  const chess = openPosition(match.study.nodes.root.fen, match.chess960)
  let now = 0
  for (const [index, move] of moves.entries()) {
    now += moveTimes?.[index] ?? 0
    if (match.end || (match.clock && clockRemaining(match, chess.turn(), now) === 0)) return undefined
    const played = chess.move(move)
    if (played.lan !== move) return undefined
    match = appendBotMatchMove(match, chess, played, now, match.study)
  }
  return match
}

export function previousBotTurn(match: BotMatch) {
  if (match.mode !== 'practice' || match.end) return undefined
  return pathTo(match.study, match.id).slice(0, -1).reverse().find((entry) => entry.fen.split(' ')[1] === match.human)
}

export function takeBackBotMatch(match: BotMatch, now: number): BotMatch {
  const checked = updateBotMatchClock(match, now)
  const previous = previousBotTurn(checked)
  if (!previous) return checked
  const line = pathTo(match.study, previous.id)
  const nodes = Object.fromEntries(line.map((entry, index) => [entry.id, { ...entry, children: line[index + 1] ? [line[index + 1].id] : [] }]))
  const clock = match.clock && {
    remaining: match.clock.history[previous.id],
    since: now,
    history: Object.fromEntries(line.map(({ id }) => [id, match.clock!.history[id]])),
  }
  return { ...match, id: previous.id, study: { ...match.study, nodes }, clock, assisted: true }
}

export function resignBotMatch(match: BotMatch, now: number): BotMatch {
  const checked = updateBotMatchClock(match, now)
  if (checked.end) return checked
  const clock = match.clock && { ...match.clock, remaining: {
    w: clockRemaining(match, 'w', now), b: clockRemaining(match, 'b', now),
  } }
  return { ...match, clock, end: { result: winResult(opposite(match.human)), reason: 'resignation' } }
}

export function matchStudioStudy(match: BotMatch): Study {
  return {
    ...match.study,
    result: match.end?.result ?? '*',
    headers: { ...match.study.headers, StudioAssisted: match.assisted ? 'yes' : 'no', ...(match.end ? { Termination: match.end.reason } : {}) },
  }
}

export function matchResultLabel(match: BotMatch) {
  const { end, bot, human } = match
  if (!end) return undefined
  if (end.reason === 'time-material') return 'Draw on time with insufficient mating material'
  if (end.reason === 'material') return 'Draw by insufficient material'
  if (end.result === '1/2-1/2') return `Draw by ${end.reason}`
  const winner = end.result === winResult(human) ? 'You win' : `${bot.name} wins`
  if (end.reason === 'time') return `${winner} on time`
  return `${winner} by ${end.reason}`
}

function completedBotGames(games: LibraryGame[]) {
  const seen = new Set<string>()
  return games.flatMap((game) => {
    const { StudioBot, StudioPlayer, StudioMatch, StudioAssisted, Event, White, Black } = game.study.headers
    const legacy = !StudioMatch && game.source === 'local' && Event === 'Computer practice'
    const legacySide = legacy && (White === 'You' ? 'w' : Black === 'You' ? 'b' : undefined)
    const side = StudioPlayer ?? legacySide
    const bot = StudioBot ?? (legacySide === 'w' ? Black : legacySide === 'b' ? White : undefined)
    const key = StudioMatch ?? (legacy ? game.id : undefined)
    if (!key || seen.has(key) || !bot || (side !== 'w' && side !== 'b') || game.study.nodes.root.fen !== DEFAULT_POSITION || game.study.nodes.root.chess960) return []
    const outcome = gameOutcome({ ...game, myColor: side })
    if (!outcome) return []
    seen.add(key)
    return [{ game, bot, outcome, assisted: StudioAssisted !== 'no' }]
  })
}

export function botRecords(games: LibraryGame[]) {
  const records: Partial<Record<BotName, BotRecord>> = {}
  for (const { bot, outcome, assisted } of completedBotGames(games)) {
    if (bot !== 'Scout' && !BOT_ROSTER.some(({ name }) => name === bot)) continue
    const name = bot as BotName
    const entry = records[name] ?? { wins: 0, draws: 0, losses: 0, unassistedWin: false }
    if (outcome === 'win') {
      entry.wins++
      entry.unassistedWin ||= !assisted
    } else if (outcome === 'loss') entry.losses++
    else entry.draws++
    records[name] = entry
  }
  return records
}

type RatedBot = Exclude<ComputerBot, { rating: null }>

function scoutFromBot(bot: RatedBot): Scout {
  return {
    name: 'Scout', rating: bot.rating, level: 'Adaptive', strength: bot.strength,
    description: 'Moves up after two unassisted wins at the same level and down after two losses.',
  }
}

export function scoutAtRating(rating: number) {
  const bot = BOT_ROSTER.find((entry): entry is RatedBot => entry.rating === rating)
  return bot && scoutFromBot(bot)
}

export function adaptiveOpponent(games: LibraryGame[]): Scout {
  const recent = completedBotGames(games)
    .filter(({ bot, assisted }) => bot === 'Scout' && !assisted)
    .sort((a, b) => Number(b.game.study.headers.StudioStartedAt) - Number(a.game.study.headers.StudioStartedAt))
    .slice(0, 2)
  const levels = BOT_ROSTER.filter((bot): bot is RatedBot => bot.rating !== null)
  const lastRating = recent[0]?.game.study.headers.StudioBotRating
  const previousIndex = levels.findIndex(({ rating }) => String(rating) === lastRating)
  const index = previousIndex < 0 ? 3 : previousIndex
  const repeated = recent.length === 2 && recent[1].game.study.headers.StudioBotRating === lastRating && recent[0].outcome === recent[1].outcome
  const change = repeated ? recent[0].outcome === 'win' ? 1 : recent[0].outcome === 'loss' ? -1 : 0 : 0
  const next = levels[Math.max(0, Math.min(levels.length - 1, index + change))]
  return scoutFromBot(next)
}
