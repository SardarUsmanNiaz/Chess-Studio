import { winPercent, type ReviewReport } from './review'

export type GameArchetype =
  | 'Wild Tactical Brawl'
  | 'Sharp Attacking Miniature'
  | 'Rollercoaster Comeback'
  | 'Immortal Masterpiece'
  | 'Positional Squeeze'
  | 'Endgame Grind'
  | 'Clean Technical Win'
  | 'Balanced Battle'

export type GameCharacter = {
  archetype: GameArchetype
  tagline: string
  complexity: number // 0–100
  volatility: number // avg win% swing per move
  sharpPlies: number[] // 1-based ply indices with sharp turning points or only-moves
  leadChanges: number
}

export function analyzeGameCharacter(report: ReviewReport): GameCharacter {
  const plies = report.plies
  if (!plies.length) {
    return {
      archetype: 'Balanced Battle',
      tagline: 'Not enough moves yet to profile the game character.',
      complexity: 0,
      volatility: 0,
      sharpPlies: [],
      leadChanges: 0,
    }
  }

  let totalSwing = 0
  let bigSwings = 0
  let leadChanges = 0
  let prevSign = 0
  const sharpPlies: number[] = []
  let maxWhiteWin = 50
  let minWhiteWin = 50

  for (let i = 0; i < plies.length; i++) {
    const ply = plies[i]
    const beforeW = winPercent(ply.beforeScore, 'w')
    const afterW = winPercent(ply.afterScore, 'w')
    const swing = Math.abs(afterW - beforeW)
    totalSwing += swing
    if (swing >= 14) bigSwings++
    maxWhiteWin = Math.max(maxWhiteWin, afterW)
    minWhiteWin = Math.min(minWhiteWin, afterW)

    const sign = afterW >= 62 ? 1 : afterW <= 38 ? -1 : 0
    if (sign !== 0 && prevSign !== 0 && sign !== prevSign) leadChanges++
    if (sign !== 0) prevSign = sign

    if (ply.kind === 'Brilliant' || ply.kind === 'Great' || swing >= 18) {
      sharpPlies.push(i + 1)
    }
  }

  const avgSwing = totalSwing / plies.length
  const brilliants = plies.filter((p) => p.kind === 'Brilliant' || p.kind === 'Great').length
  const blunders = plies.filter((p) => p.kind === 'Blunder').length
  const endgamePlies = plies.filter((p) => p.phase === 'Endgame').length
  const whiteAcc = report.accuracy.w ?? 75
  const blackAcc = report.accuracy.b ?? 75
  const combinedAcc = (whiteAcc + blackAcc) / 2
  const finalW = winPercent(plies.at(-1)!.afterScore, 'w')

  const complexity = Math.max(
    10,
    Math.min(100, Math.round(avgSwing * 5.2 + bigSwings * 6 + brilliants * 10 + leadChanges * 11)),
  )

  let archetype: GameArchetype
  let tagline: string

  if (brilliants >= 2 && combinedAcc >= 86) {
    archetype = 'Immortal Masterpiece'
    tagline = 'High-precision chess illuminated by razor-sharp tactical brilliance.'
  } else if (plies.length <= 44 && (finalW >= 88 || finalW <= 12) && (brilliants >= 1 || bigSwings >= 2)) {
    archetype = 'Sharp Attacking Miniature'
    tagline = 'A swift, decisive strike decided before the endgame ever arrived.'
  } else if (leadChanges >= 2 || (maxWhiteWin >= 78 && finalW <= 22) || (minWhiteWin <= 22 && finalW >= 78)) {
    archetype = 'Rollercoaster Comeback'
    tagline = 'Momentum swung dramatically across both sides before the decisive twist.'
  } else if (bigSwings >= 5 || blunders >= 4 || complexity >= 72) {
    archetype = 'Wild Tactical Brawl'
    tagline = 'Chaotic double-edged complications where every tempo carried huge stakes.'
  } else if (endgamePlies >= 22 || endgamePlies / plies.length >= 0.42) {
    archetype = 'Endgame Grind'
    tagline = 'A patient battle of technique, king activity, and pawn structure in the endgame.'
  } else if (combinedAcc >= 84 && bigSwings <= 2 && (finalW >= 78 || finalW <= 22)) {
    archetype = 'Clean Technical Win'
    tagline = 'Methodical, high-accuracy conversion with barely a ripple of counterplay.'
  } else if (avgSwing <= 4.5 && bigSwings <= 2) {
    archetype = 'Positional Squeeze'
    tagline = 'Controlled strategic maneuvering with subtle structural edges rather than wild tactics.'
  } else {
    archetype = 'Balanced Battle'
    tagline = 'A lively, competitive struggle mixing tactical alertness with strategic plans.'
  }

  return {
    archetype,
    tagline,
    complexity,
    volatility: Math.round(avgSwing * 10) / 10,
    sharpPlies,
    leadChanges,
  }
}
