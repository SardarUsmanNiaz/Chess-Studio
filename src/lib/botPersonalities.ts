import { DEFAULT_POSITION } from 'chess.js'
import type { BotName } from './botMatch'
import { BOT_ROSTER, MAIA_BOTS } from './bots'
import { openPosition } from './chess960'
import { gameOutcome, type LibraryGame } from './library'

export type BanterTrigger = 'start' | 'castle' | 'capture' | 'check' | 'win' | 'loss' | 'draw'

export type BotPersonality = {
  style: string
  tagline: string
  bg: string
  accent: string
  ink: string
  /** Opening book keyed by space-separated UCI history */
  book: Record<string, readonly string[]>
  banter: Record<BanterTrigger, readonly string[]>
}

export const BOT_PERSONALITIES: Record<BotName, BotPersonality> = {
  Pip: {
    style: 'Casual Beginner',
    tagline: 'Loves pushing pawns and learning as we go.',
    bg: '#e5f3e6', accent: '#2f855a', ink: '#143824',
    book: {
      '': ['e2e4', 'd2d4'],
      'e2e4': ['e7e5'],
      'd2d4': ['d7d5'],
    },
    banter: {
      start: ['Ready when you are! Go easy on me.', 'Let’s have a fun game!'],
      castle: ['Ooh, nice castle — keeping the king cozy!'],
      capture: ['Hey, I liked that piece!', 'Whoa, good eye!'],
      check: ['Yikes, watch out for my king!'],
      win: ['Wait — I actually won?! Rematch?'],
      loss: ['You got me! Great game!'],
      draw: ['A tie! We’re evenly matched.'],
    },
  },
  Fern: {
    style: 'Friendly Explorer',
    tagline: 'Enjoys open diagonals and lively trades.',
    bg: '#e6f4f1', accent: '#0d9488', ink: '#134e4a',
    book: {
      '': ['e2e4'],
      'e2e4': ['e7e5', 'c7c6'],
      'e2e4 e7e5 g1f3 b8c6': ['f1c4'],
      'e2e4 e7e5 g1f3': ['b8c6'],
    },
    banter: {
      start: ['Let’s build a classic open game.', 'May the best bishop pair win!'],
      castle: ['Smart — getting the rook into play.'],
      capture: ['Fair trade, or did I miss something?'],
      check: ['Careful now, checks can turn fast!'],
      win: ['That was a lively battle — want another?'],
      loss: ['Clean finish! You spotted the tactics.'],
      draw: ['Honors even. Good game!'],
    },
  },
  Rowan: {
    style: 'Club Tactician',
    tagline: 'Hunts for forks and tricky knight jumps.',
    bg: '#fef3c7', accent: '#b45309', ink: '#451a03',
    book: {
      '': ['e2e4'],
      'e2e4': ['c7c5', 'e7e5'],
      'e2e4 e7e5': ['g1f3'],
      'e2e4 c7c5': ['g1f3'],
      'd2d4': ['g8f6'],
    },
    banter: {
      start: ['Keep an eye on your knights — I love tactics.'],
      castle: ['Tucked away. Now the real middlegame begins.'],
      capture: ['Let’s open up the board!'],
      check: ['Always check — it might be mate!'],
      win: ['Spotted the tactical shot! Rematch?'],
      loss: ['Sharp play. You out-calculated me there.'],
      draw: ['Hard-fought draw!'],
    },
  },
  Sable: {
    style: 'Solid Positional',
    tagline: 'Favors the Caro-Kann, London, and rock-solid structure.',
    bg: '#e2e8f0', accent: '#334155', ink: '#0f172a',
    book: {
      '': ['d2d4'],
      'd2d4': ['d7d5', 'g8f6'],
      'd2d4 d7d5': ['c1f4', 'c2c4'],
      'e2e4': ['c7c6'],
      'e2e4 c7c6 d2d4': ['d7d5'],
    },
    banter: {
      start: ['Structure first, tactics second.'],
      castle: ['King safety secured. Let’s fight for the center.'],
      capture: ['A structural shift — interesting choice.'],
      check: ['A timely check. Let me recalculate.'],
      win: ['Patience paid off in the end.'],
      loss: ['Well played — you cracked my fortress.'],
      draw: ['A balanced positional struggle.'],
    },
  },
  Ember: {
    style: 'Aggressive Gambit',
    tagline: 'Plays sharp Sicilian, King’s Gambit, and all-out attacks.',
    bg: '#fee2e2', accent: '#b91c1c', ink: '#450a0a',
    book: {
      '': ['e2e4'],
      'e2e4': ['c7c5'],
      'e2e4 e7e5': ['f2f4', 'g1f3'],
      'e2e4 c7c5 g1f3': ['d7d6', 'b8c6'],
      'd2d4': ['g8f6', 'f7f5'],
    },
    banter: {
      start: ['No quiet games today — let’s light up the board!'],
      castle: ['Hide the king if you can. The attack is coming.'],
      capture: ['Material is temporary. Initiative is everything!'],
      check: ['Heat’s turning up!'],
      win: ['Boom! The attack broke right through.'],
      loss: ['You survived the storm and struck back — respect!'],
      draw: ['Wild game! Barely a draw.'],
    },
  },
  Atlas: {
    style: 'Endgame Grinder',
    tagline: 'Classical Queen’s Gambit & Ruy Lopez pressure.',
    bg: '#e0e7ff', accent: '#3730a3', ink: '#1e1b4b',
    book: {
      '': ['d2d4', 'e2e4'],
      'd2d4': ['d7d5', 'g8f6'],
      'd2d4 d7d5': ['c2c4'],
      'e2e4': ['e7e5', 'e7e6'],
      'e2e4 e7e5 g1f3 b8c6': ['f1b5'],
    },
    banter: {
      start: ['Small advantages compound into winning endgames.'],
      castle: ['Sound development. Let’s see who plays the endgame better.'],
      capture: ['Every trade brings us closer to the endgame.'],
      check: ['Precision matters here.'],
      win: ['Technique carried the day.'],
      loss: ['Impressive accuracy. You earned that win.'],
      draw: ['Accurate defense from both sides.'],
    },
  },
  Nova: {
    style: 'Master Strategist',
    tagline: 'Relentless preparation and deep positional calculation.',
    bg: '#ede9fe', accent: '#6d28d9', ink: '#2e1065',
    book: {
      '': ['c2c4', 'd2d4', 'e2e4'],
      'e2e4': ['c7c5', 'e7e5'],
      'd2d4': ['g8f6'],
      'c2c4': ['e7e5', 'g8f6'],
      'd2d4 g8f6 c2c4': ['e7e6', 'g7g6'],
    },
    banter: {
      start: ['Bring your sharpest preparation.'],
      castle: ['Clean. Now every tempo counts.'],
      capture: ['Let’s see if the concrete details hold up.'],
      check: ['Sharp move. Let’s test it.'],
      win: ['Strong effort — review the turning points and try again.'],
      loss: ['Masterful play! You outplayed me cleanly.'],
      draw: ['Holding a draw here takes real precision.'],
    },
  },
  Scout: {
    style: 'Adaptive Sparring',
    tagline: 'Automatically scales up or down to match your true level.',
    bg: '#dbeafe', accent: '#1d4ed8', ink: '#172554',
    book: {
      '': ['e2e4', 'd2d4'],
      'e2e4': ['e7e5', 'c7c5'],
      'd2d4': ['d7d5', 'g8f6'],
    },
    banter: {
      start: ['Calibrated to your level. Let’s push your rating up!'],
      castle: ['Solid fundamentals.'],
      capture: ['Good test — let’s see how you follow up.'],
      check: ['Keeping the pressure on!'],
      win: ['Tough round — I’ll stay right here until you break through.'],
      loss: ['Nice win! Two unassisted wins and I’ll level up.'],
      draw: ['Close contest!'],
    },
  },
  'Maia 1100': {
    style: 'Maia Neural · Human-Like',
    tagline: 'Modeled on 1100-rated human play — natural ideas, human blindspots.',
    bg: '#ecfdf5', accent: '#10b981', ink: '#064e3b',
    book: { '': ['e2e4', 'd2d4'], 'e2e4': ['e7e5', 'c7c5'] },
    banter: {
      start: ['Playing in 1100 human style — let’s have a real club game!'],
      castle: ['Castled and ready for the middlegame.'],
      capture: ['Natural trade — let’s see who spots the tactics.'],
      check: ['Check! Keeping the initiative.'],
      win: ['Good battle — review the turning points and run it back!'],
      loss: ['Well played! You punished my human slip cleanly.'],
      draw: ['A very human, hard-fought draw!'],
    },
  },
  'Maia 1300': {
    style: 'Maia Neural · Human-Like',
    tagline: 'Modeled on 1300-rated human games — practical developing moves.',
    bg: '#ecfeff', accent: '#06b6d4', ink: '#164e63',
    book: { '': ['e2e4', 'd2d4'], 'e2e4': ['e7e5', 'c7c5', 'e7e6'] },
    banter: {
      start: ['Maia 1300 online — expect natural human responses!'],
      castle: ['King tucked safely away.'],
      capture: ['Fair exchange — keeping pieces active.'],
      check: ['A forcing check!'],
      win: ['Solid human pressure paid off. Rematch?'],
      loss: ['Great game — you out-calculated me!'],
      draw: ['Evenly matched human clash!'],
    },
  },
  'Maia 1500': {
    style: 'Maia Neural · Human-Like',
    tagline: 'Modeled on 1500-rated human play — balanced intuition and traps.',
    bg: '#eff6ff', accent: '#3b82f6', ink: '#1e3a8a',
    book: { '': ['e2e4', 'd2d4', 'c2c4'], 'e2e4': ['c7c5', 'e7e5', 'c7c6'] },
    banter: {
      start: ['Maia 1500 ready — let’s play realistic human chess.'],
      castle: ['Good timing on castling.'],
      capture: ['Dynamic imbalance on the board now.'],
      check: ['Applying pressure to the king.'],
      win: ['Practical play won the day — check Game Review!'],
      loss: ['Super clean! Ready for Maia 1700?'],
      draw: ['Balanced struggle!'],
    },
  },
  'Maia 1700': {
    style: 'Maia Neural · Human-Like',
    tagline: 'Modeled on 1700 tournament players — sharp human instincts.',
    bg: '#f5f3ff', accent: '#8b5cf6', ink: '#4c1d95',
    book: { '': ['e2e4', 'd2d4'], 'e2e4': ['c7c5', 'e7e5'], 'd2d4': ['g8f6', 'd7d5'] },
    banter: {
      start: ['Maia 1700 — watch out for practical human traps!'],
      castle: ['Development complete. Time for a concrete plan.'],
      capture: ['Sharp trade — let’s test the tactics.'],
      check: ['Keeping your king on its toes!'],
      win: ['Tough fight! Let’s check the Move Map in Analysis.'],
      loss: ['Impressive accuracy against 1700-style play!'],
      draw: ['Strong defensive technique from both sides.'],
    },
  },
  'Maia 1900': {
    style: 'Maia Neural · Human-Like',
    tagline: 'Modeled on 1900 human masters — relentless practical pressure.',
    bg: '#fdf4ff', accent: '#c026d3', ink: '#701a75',
    book: { '': ['d2d4', 'e2e4', 'c2c4'], 'e2e4': ['c7c5', 'e7e5'], 'd2d4': ['g8f6'] },
    banter: {
      start: ['Maia 1900 ready — bring your best tournament focus.'],
      castle: ['Solid structure. Now the real fight begins.'],
      capture: ['Every pawn structure detail matters here.'],
      check: ['Tactical precision required!'],
      win: ['A high-level practical struggle — rematch anytime.'],
      loss: ['Masterful win! You handled every human complication.'],
      draw: ['Respectable draw against 1900-strength play.'],
    },
  },
  Stockfish: {
    style: 'Full Engine',
    tagline: 'Maximum-strength Stockfish 18 without artificial limits.',
    bg: '#dcfce7', accent: '#15803d', ink: '#052e16',
    book: {},
    banter: {
      start: ['Stockfish 18 ready. No strength cap active.'],
      castle: ['King castled. Evaluating continuations.'],
      capture: ['Material balance updated.'],
      check: ['Check registered.'],
      win: ['Checkmate or decisive advantage achieved.'],
      loss: ['Remarkable — you defeated uncapped Stockfish.'],
      draw: ['Position reached theoretical equilibrium.'],
    },
  },
}

export function pickBookMove(
  botName: BotName,
  moves: readonly string[],
  fen: string,
  chess960 = false,
  random = Math.random,
): string | undefined {
  if (chess960 || moves.length > 8) return undefined
  const personality = BOT_PERSONALITIES[botName]
  const key = moves.join(' ')
  const candidates = personality.book[key]
  if (!candidates?.length) return undefined
  try {
    const board = openPosition(fen, false)
    const legal = candidates.filter((uci) => {
      try {
        const probe = openPosition(board.fen(), false)
        probe.move(uci)
        return true
      } catch {
        return false
      }
    })
    if (!legal.length) return undefined
    return legal[Math.floor(random() * legal.length)]
  } catch {
    return undefined
  }
}

export function pickBotBanter(botName: BotName, trigger: BanterTrigger, seed = 0): string {
  const lines = BOT_PERSONALITIES[botName].banter[trigger]
  return lines[Math.abs(seed) % lines.length]
}

export type CrownLevel = 0 | 1 | 2 | 3

export function computeBotCrowns(games: readonly LibraryGame[]): {
  byBot: Partial<Record<BotName, CrownLevel>>
  earned: number
  max: number
} {
  const byBot: Partial<Record<BotName, CrownLevel>> = {}
  const validBots = new Set<string>([...BOT_ROSTER.map((b) => b.name), ...MAIA_BOTS.map((b) => b.name), 'Scout'])
  for (const game of games) {
    const { StudioBot, StudioPlayer, StudioAssisted, StudioMode, Event, White, Black } = game.study.headers
    const legacy = !game.study.headers.StudioMatch && game.source === 'local' && Event === 'Computer practice'
    const legacySide = legacy && (White === 'You' ? 'w' : Black === 'You' ? 'b' : undefined)
    const side = StudioPlayer ?? legacySide
    const bot = StudioBot ?? (legacySide === 'w' ? Black : legacySide === 'b' ? White : undefined)
    if (!bot || !validBots.has(bot) || (side !== 'w' && side !== 'b')) continue
    if (game.study.nodes.root.fen !== DEFAULT_POSITION || game.study.nodes.root.chess960) continue
    if (gameOutcome({ ...game, myColor: side }) !== 'win') continue

    const name = bot as BotName
    const assisted = StudioAssisted !== 'no'
    const challenge = StudioMode === 'challenge'
    const level: CrownLevel = !assisted && challenge ? 3 : !assisted ? 2 : 1
    byBot[name] = Math.max(byBot[name] ?? 0, level) as CrownLevel
  }
  const earned = Object.values(byBot).reduce<number>((sum, c) => sum + (c ?? 0), 0)
  return { byBot, earned, max: (BOT_ROSTER.length + MAIA_BOTS.length + 1) * 3 }
}
