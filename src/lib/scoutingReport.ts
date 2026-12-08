import type { SavedReview } from '../db/local'
import { gameOutcome, studySignature, type LibraryGame } from './library'
import { aggregateMistakeTags, type MistakeTag, type StoredMistakeTag } from './mistakeTags'
import type { PersonalPuzzle } from './puzzles'
import { winPercent, type ReviewedPly } from './review'
import { collectReviewClocks } from './reviewClocks'
import { aggregateMotifBlindspots } from './statsInsights'
import type { TacticalMotif } from './tacticalMotifs'

export type DnaPillar = {
  pillar: 'Opening' | 'Tactics' | 'Conversion' | 'Defense' | 'Endgame' | 'Time'
  score: number // 0-100
  detail: string
}

export type ThrownLead = {
  gameId: string
  match: string
  fen: string
  chess960?: boolean
  moveNumber: number
  playedSan: string
  bestSan?: string
  swing: number
  result: string
}

export type TiltReport = {
  gamesAfterStreak: number
  winRateNormal: number | null
  winRateTilted: number | null
  tiltDrop: number
  hasEnoughData: boolean
}

export type DailyWorkoutPlan = {
  retryCount: number
  weakestMotif?: TacticalMotif
  thrownLead?: ThrownLead
  headline: string
  estimatedMinutes: number
}

export type ScoutingReport = {
  gamesAnalyzed: number
  pillars: DnaPillar[]
  strongestPillar: DnaPillar
  weakestPillar: DnaPillar
  thrownLeads: ThrownLead[]
  tilt: TiltReport
  mistakeTags: { tag: MistakeTag; count: number; share: number }[]
  topBlindspot?: { motif: TacticalMotif; count: number }
  workout: DailyWorkoutPlan
}

const clamp = (v: number, lo = 10, hi = 99) => Math.max(lo, Math.min(hi, Math.round(v)))
const mean = (values: number[]) => values.length ? values.reduce((a, b) => a + b, 0) / values.length : undefined

export function buildScoutingReport(
  games: readonly LibraryGame[],
  reviews: readonly SavedReview[],
  puzzles: readonly PersonalPuzzle[] = [],
  tags: readonly StoredMistakeTag[] = [],
): ScoutingReport {
  const byId = new Map(games.map((g) => [g.id, g]))
  const matched = reviews.flatMap((rev) => {
    const game = byId.get(rev.gameId)
    if (!game || studySignature(game.study) !== rev.signature) return []
    const myPlies = rev.report.plies.filter((p) => !game.myColor || p.color === game.myColor)
    return [{ game, report: rev.report, myPlies }]
  }).sort((a, b) => a.game.playedAt - b.game.playedAt)

  const allMyPlies: ReviewedPly[] = matched.flatMap((m) => m.myPlies)

  // 1. Opening pillar
  const openingPlies = allMyPlies.filter((p) => p.phase === 'Opening')
  const openingScore = clamp(mean(openingPlies.map((p) => p.accuracy)) ?? 68)

  // 2. Tactics pillar (inverse of tactical blunder/miss rate + brilliants/greats)
  const tacticalErrors = allMyPlies.filter((p) => p.kind === 'Blunder' || p.kind === 'Miss').length
  const tacticalRate = allMyPlies.length ? tacticalErrors / allMyPlies.length : 0.08
  const sharpBonuses = allMyPlies.filter((p) => p.kind === 'Brilliant' || p.kind === 'Great').length
  const tacticsScore = clamp(94 - tacticalRate * 420 + Math.min(8, sharpBonuses * 2))

  // 3. Conversion pillar (+3.0 / >=82% win chance positions -> game outcome & accuracy)
  let winningOpportunities = 0
  let convertedWins = 0
  const thrownLeads: ThrownLead[] = []

  // 4. Defense pillar (accuracy when down <= -2.0 / <= 25% win chance)
  const defenseAccuracies: number[] = []

  // 5. Endgame pillar
  const endgamePlies = allMyPlies.filter((p) => p.phase === 'Endgame')
  const endgameScore = clamp(mean(endgamePlies.map((p) => p.accuracy)) ?? mean(allMyPlies.map((p) => p.accuracy)) ?? 66)

  // 6. Time management pillar (accuracy when <30s on clock vs normal, or clock blunders)
  let timeTroubleErrors = 0
  let timeTroubleMoves = 0
  let hasClockData = false

  for (const { game, myPlies } of matched) {
    const side = game.myColor ?? 'w'
    const outcome = gameOutcome(game)
    const clocks = collectReviewClocks(game.study)
    if (clocks.size > 0) hasClockData = true

    let hadBigLead = false
    let worstBlown: { ply: ReviewedPly; swing: number } | undefined

    for (const ply of myPlies) {
      const beforeW = winPercent(ply.beforeScore, side)
      const afterW = winPercent(ply.afterScore, side)
      if (beforeW >= 82) {
        hadBigLead = true
        const drop = beforeW - afterW
        if (drop >= 18 && (!worstBlown || drop > worstBlown.swing)) {
          worstBlown = { ply, swing: drop }
        }
      }
      if (beforeW <= 26) {
        defenseAccuracies.push(ply.accuracy)
      }
      const clk = clocks.get(ply.nodeId)
      if (clk?.remainingMs !== undefined && clk.remainingMs <= 30_000) {
        timeTroubleMoves++
        if (ply.kind === 'Mistake' || ply.kind === 'Blunder' || ply.kind === 'Miss') timeTroubleErrors++
      }
    }

    if (hadBigLead) {
      winningOpportunities++
      if (outcome === 'win') {
        convertedWins++
      } else if (worstBlown) {
        thrownLeads.push({
          gameId: game.id,
          match: `${game.white} vs ${game.black}`,
          fen: worstBlown.ply.beforeFen,
          chess960: worstBlown.ply.chess960,
          moveNumber: worstBlown.ply.number,
          playedSan: worstBlown.ply.played,
          swing: Math.round(worstBlown.swing),
          result: game.result,
        })
      }
    }
  }

  thrownLeads.sort((a, b) => b.swing - a.swing)
  const conversionScore = winningOpportunities > 0
    ? clamp((convertedWins / winningOpportunities) * 95 + 4)
    : clamp(mean(allMyPlies.map((p) => p.accuracy)) ?? 70)

  const defenseScore = defenseAccuracies.length > 0
    ? clamp(mean(defenseAccuracies)! + 4)
    : clamp((mean(allMyPlies.map((p) => p.accuracy)) ?? 68) - 2)

  const timeScore = hasClockData && timeTroubleMoves > 0
    ? clamp(92 - (timeTroubleErrors / timeTroubleMoves) * 140)
    : clamp(78 - tacticalRate * 120)

  const pillars: DnaPillar[] = [
    { pillar: 'Opening', score: openingScore, detail: openingPlies.length ? `${openingPlies.length} opening moves analyzed` : 'Play & review more openings' },
    { pillar: 'Tactics', score: tacticsScore, detail: `${tacticalErrors} blunders/misses across ${allMyPlies.length} moves` },
    { pillar: 'Conversion', score: conversionScore, detail: winningOpportunities ? `Converted ${convertedWins}/${winningOpportunities} winning leads` : 'No +3.0 winning leads tracked yet' },
    { pillar: 'Defense', score: defenseScore, detail: defenseAccuracies.length ? `${defenseAccuracies.length} tough defensive moves` : 'Few losing positions faced' },
    { pillar: 'Endgame', score: endgameScore, detail: endgamePlies.length ? `${endgamePlies.length} endgame moves analyzed` : 'Few endgames reached yet' },
    { pillar: 'Time', score: timeScore, detail: hasClockData && timeTroubleMoves ? `${timeTroubleErrors} errors in <30s scrambles` : 'Import timed games with clocks for deeper splits' },
  ]

  const sortedPillars = [...pillars].sort((a, b) => b.score - a.score)
  const strongestPillar = sortedPillars[0]
  const weakestPillar = sortedPillars[sortedPillars.length - 1]

  // Tilt & Session Fatigue detector across all completed library games
  const completed = [...games]
    .filter((g) => gameOutcome(g) !== undefined)
    .sort((a, b) => a.playedAt - b.playedAt)
  let streakLosses = 0
  let lastPlayedAt = 0
  let normalCount = 0
  let normalWins = 0
  let tiltedCount = 0
  let tiltedWins = 0

  for (const g of completed) {
    const out = gameOutcome(g)!
    const withinSession = lastPlayedAt > 0 && (g.playedAt - lastPlayedAt) <= 35 * 60_000
    if (streakLosses >= 2 && withinSession) {
      tiltedCount++
      if (out === 'win') tiltedWins++
    } else {
      normalCount++
      if (out === 'win') normalWins++
    }
    if (out === 'loss') {
      streakLosses = withinSession || streakLosses === 0 ? streakLosses + 1 : 1
    } else {
      streakLosses = 0
    }
    lastPlayedAt = g.playedAt
  }

  const winRateNormal = normalCount > 0 ? Math.round((100 * normalWins) / normalCount) : null
  const winRateTilted = tiltedCount > 0 ? Math.round((100 * tiltedWins) / tiltedCount) : null
  const tiltDrop = winRateNormal !== null && winRateTilted !== null ? winRateNormal - winRateTilted : 0
  const tilt: TiltReport = {
    gamesAfterStreak: tiltedCount,
    winRateNormal,
    winRateTilted,
    tiltDrop,
    hasEnoughData: tiltedCount >= 2 && normalCount >= 3,
  }

  const blindspots = aggregateMotifBlindspots(allMyPlies)
  const topBlindspot = blindspots[0]
  const mistakeTags = aggregateMistakeTags(tags)
  const dueRetries = puzzles.filter((p) => p.dueAt <= Date.now()).length

  const workoutParts: string[] = []
  if (dueRetries > 0) workoutParts.push(`${Math.min(5, dueRetries)} personal mistake retries`)
  if (topBlindspot) workoutParts.push(`5 ${topBlindspot.motif} drills`)
  if (thrownLeads[0]) workoutParts.push('1 thrown-lead conversion')
  if (!workoutParts.length) workoutParts.push('5 rated tactics + 1 endgame drill')

  return {
    gamesAnalyzed: matched.length,
    pillars,
    strongestPillar,
    weakestPillar,
    thrownLeads: thrownLeads.slice(0, 5),
    tilt,
    mistakeTags,
    topBlindspot,
    workout: {
      retryCount: Math.min(5, dueRetries),
      weakestMotif: topBlindspot?.motif,
      thrownLead: thrownLeads[0],
      headline: workoutParts.join(' · '),
      estimatedMinutes: 10,
    },
  }
}
