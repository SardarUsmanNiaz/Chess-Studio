import { gameOutcome, type LibraryGame } from './library'
import { findOpening, openingFamily } from './openings'
import { correctionKinds, type ReviewedPly } from './review'
import { describeCoachInsight, type TacticalMotif } from './tacticalMotifs'

export type MotifBlindspot = { motif: TacticalMotif; count: number }

export function aggregateMotifBlindspots(plies: readonly ReviewedPly[]): MotifBlindspot[] {
  const counts = new Map<TacticalMotif, number>()
  for (const ply of plies) {
    if (ply.kind !== 'Inaccuracy' && !correctionKinds.includes(ply.kind)) continue
    const { motif } = describeCoachInsight(ply)
    if (!motif) continue
    counts.set(motif, (counts.get(motif) ?? 0) + 1)
  }
  return [...counts.entries()]
    .map(([motif, count]) => ({ motif, count }))
    .sort((a, b) => b.count - a.count)
}

export type OpeningWinStat = {
  name: string
  wins: number
  draws: number
  losses: number
  total: number
  winRate: number
}

export function bestOpeningStats(games: readonly LibraryGame[]): OpeningWinStat[] {
  const byFamily = new Map<string, { wins: number; draws: number; losses: number }>()
  for (const game of games) {
    const outcome = gameOutcome(game)
    if (!outcome) continue
    const opening = findOpening(game.study)
    if (!opening) continue
    const name = openingFamily(opening.name)
    const row = byFamily.get(name) ?? { wins: 0, draws: 0, losses: 0 }
    if (outcome === 'win') row.wins++
    else if (outcome === 'draw') row.draws++
    else row.losses++
    byFamily.set(name, row)
  }
  return [...byFamily.entries()]
    .map(([name, r]) => {
      const total = r.wins + r.draws + r.losses
      return { name, ...r, total, winRate: total ? (100 * (r.wins + 0.5 * r.draws)) / total : 0 }
    })
    .sort((a, b) => b.winRate - a.winRate || b.total - a.total)
    .slice(0, 6)
}
