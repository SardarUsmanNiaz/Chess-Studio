import type { Color } from 'chess.js'
import type { MaiaElo } from '../engine/maia'
import type { EngineLine } from '../engine/uci'

export type BotStrength =
  | { mode: 'sample'; depth: number; lines: number; tolerance: number }
  | { mode: 'rated'; elo: number }
  | { mode: 'maia'; elo: MaiaElo }
  | { mode: 'uncapped' }

type BotProfile = {
  name: string
  rating: number | null
  level: 'Beginner' | 'Intermediate' | 'Advanced' | 'Expert' | 'Uncapped'
  description: string
  strength: BotStrength
}

export const BOT_ROSTER = [
  { name: 'Pip', rating: 400, level: 'Beginner', description: 'Often leaves pieces free to take. Start here to practice spotting them.', strength: { mode: 'sample', depth: 4, lines: 12, tolerance: 450 } },
  { name: 'Fern', rating: 700, level: 'Beginner', description: 'A gentler opponent that still gives you chances to recover from mistakes.', strength: { mode: 'sample', depth: 5, lines: 9, tolerance: 200 } },
  { name: 'Rowan', rating: 1000, level: 'Intermediate', description: 'Looks deeper for threats but still misses tactical chances.', strength: { mode: 'sample', depth: 7, lines: 6, tolerance: 75 } },
  { name: 'Sable', rating: 1400, level: 'Intermediate', description: 'A solid opponent for practicing development and watching for tactics.', strength: { mode: 'rated', elo: 1400 } },
  { name: 'Ember', rating: 1700, level: 'Advanced', description: 'A tougher test for your opening choices and middlegame plans.', strength: { mode: 'rated', elo: 1700 } },
  { name: 'Atlas', rating: 2000, level: 'Advanced', description: 'Expect fewer easy chances and tougher defense when you get ahead.', strength: { mode: 'rated', elo: 2000 } },
  { name: 'Nova', rating: 2400, level: 'Expert', description: 'The strongest rated opponent. A good test for positions you know well.', strength: { mode: 'rated', elo: 2400 } },
  { name: 'Stockfish', rating: null, level: 'Uncapped', description: 'Play Stockfish with its strength limit turned off.', strength: { mode: 'uncapped' } },
] as const satisfies readonly BotProfile[]

export type ComputerBot = (typeof BOT_ROSTER)[number]

export const MAIA_BOTS = [
  { name: 'Maia 1100', rating: 1100, level: 'Human-Like', description: 'Trained on millions of 1100 Elo human games — makes natural human plans and mistakes.', strength: { mode: 'maia', elo: 1100 } },
  { name: 'Maia 1300', rating: 1300, level: 'Human-Like', description: 'Plays like a 1300 club regular: solid opening instincts with occasional tactical oversights.', strength: { mode: 'maia', elo: 1300 } },
  { name: 'Maia 1500', rating: 1500, level: 'Human-Like', description: 'Balanced human-style opponent calibrated to 1500 rating — no robotic engine blunders.', strength: { mode: 'maia', elo: 1500 } },
  { name: 'Maia 1700', rating: 1700, level: 'Human-Like', description: 'Sharp 1700-strength human intuition that punishes loose tactics and plays natural attacks.', strength: { mode: 'maia', elo: 1700 } },
  { name: 'Maia 1900', rating: 1900, level: 'Human-Like', description: 'Strong tournament-level human style — practical, resourceful, and dangerous in complications.', strength: { mode: 'maia', elo: 1900 } },
] as const

export type MaiaBot = (typeof MAIA_BOTS)[number]

export function sampleBotMove(lines: EngineLine[], turn: Color, tolerance: number, random = Math.random) {
  if (!lines.length) return undefined
  const scores = lines.map(({ score }) => {
    const value = score.value * (turn === 'w' ? 1 : -1)
    if (score.kind === 'cp') return Math.max(-900, Math.min(900, value))
    const direction = value < 0 || Object.is(value, -0) ? -1 : 1
    return direction * (1000 + Math.max(0, 20 - Math.abs(value)) * 10)
  })
  const best = Math.max(...scores)
  // Every additional tolerance-sized drop in evaluation halves a move's weight.
  const weights = scores.map((score) => 2 ** ((score - best) / tolerance))
  let choice = random() * weights.reduce((total, weight) => total + weight, 0)
  for (const [index, weight] of weights.entries()) {
    choice -= weight
    if (choice < 0) return lines[index].moves[0]
  }
  return lines.at(-1)?.moves[0]
}
