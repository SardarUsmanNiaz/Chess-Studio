import type { CuratedPuzzle, PuzzleTheme } from '../data/puzzles'
import { todayDateKey } from './streaks'

export type PuzzleRatingProfile = {
  rating: number
  peak: number
  solved: number
  failed: number
  streak: number
  bestStreak: number
  dailySolvedDate?: string
  solvedIds: string[]
  history: { date: number; rating: number }[]
}

export const defaultPuzzleRatingProfile: PuzzleRatingProfile = {
  rating: 1000,
  peak: 1000,
  solved: 0,
  failed: 0,
  streak: 0,
  bestStreak: 0,
  solvedIds: [],
  history: [],
}

export function updatePuzzleRating(
  profile: PuzzleRatingProfile,
  puzzle: Pick<CuratedPuzzle, 'id' | 'rating'>,
  solved: boolean,
  isDaily: boolean,
  now = Date.now(),
): { next: PuzzleRatingProfile; delta: number } {
  const expected = 1 / (1 + 10 ** ((puzzle.rating - profile.rating) / 400))
  const totalAttempts = profile.solved + profile.failed
  const k = totalAttempts < 15 ? 32 : 20
  const rawDelta = Math.round(k * ((solved ? 1 : 0) - expected))
  const delta = solved ? Math.max(4, rawDelta) : Math.min(-4, rawDelta)
  const rating = Math.max(400, Math.min(2800, profile.rating + delta))
  const streak = solved ? profile.streak + 1 : 0
  const solvedIds = solved && !profile.solvedIds.includes(puzzle.id)
    ? [...profile.solvedIds.slice(-999), puzzle.id]
    : profile.solvedIds
  const history = [...profile.history.slice(-49), { date: now, rating }]

  return {
    delta,
    next: {
      rating,
      peak: Math.max(profile.peak, rating),
      solved: profile.solved + (solved ? 1 : 0),
      failed: profile.failed + (solved ? 0 : 1),
      streak,
      bestStreak: Math.max(profile.bestStreak, streak),
      dailySolvedDate: isDaily && solved ? todayDateKey(now) : profile.dailySolvedDate,
      solvedIds,
      history,
    },
  }
}

export function dailyPuzzleForDate(puzzles: readonly CuratedPuzzle[], dateKey = todayDateKey()): CuratedPuzzle {
  let hash = 2166136261
  for (let i = 0; i < dateKey.length; i++) {
    hash ^= dateKey.charCodeAt(i)
    hash = Math.imul(hash, 16777619)
  }
  const index = Math.abs(hash) % puzzles.length
  return puzzles[index]
}

export function selectNextRatedPuzzle(
  puzzles: readonly CuratedPuzzle[],
  profile: PuzzleRatingProfile,
  theme?: PuzzleTheme | 'all',
  excludeId?: string,
  opening?: string,
): CuratedPuzzle {
  let filtered = theme && theme !== 'all'
    ? puzzles.filter((p) => p.themes.includes(theme))
    : puzzles
  if (opening && opening !== 'all') {
    const byOpening = filtered.filter((p) => p.opening === opening)
    if (byOpening.length) filtered = byOpening
  }
  const pool = filtered.length ? filtered : puzzles
  const unsolved = pool.filter((p) => p.id !== excludeId && !profile.solvedIds.includes(p.id))
  const candidates = unsolved.length ? unsolved : pool.filter((p) => p.id !== excludeId)
  const source = candidates.length ? candidates : pool
  const ranked = [...source].sort((a, b) => Math.abs(a.rating - profile.rating) - Math.abs(b.rating - profile.rating))
  // Pick among the closest 8 matches for fresh variety around your exact rating
  const top = ranked.slice(0, Math.min(8, ranked.length))
  return top[Math.floor(Math.random() * top.length)]
}

export type RushMode = '3m' | '5m' | 'survival'

export const RUSH_MODES: Record<RushMode, { label: string; durationMs: number | null; maxStrikes: number; description: string }> = {
  '3m': { label: '3 min', durationMs: 3 * 60_000, maxStrikes: 3, description: 'Solve as many escalating puzzles as you can in 3 minutes (3 strikes).' },
  '5m': { label: '5 min', durationMs: 5 * 60_000, maxStrikes: 3, description: 'Five minutes of escalating puzzles with 3 strikes.' },
  survival: { label: 'Survival', durationMs: null, maxStrikes: 3, description: 'No clock — keep solving tougher tactics until 3 mistakes.' },
}

export type RushBest = {
  id: RushMode
  solved: number
  elapsedMs: number
  achievedAt: number
}

export type RushAnswer = {
  puzzle: CuratedPuzzle
  correct: boolean
}

export type RushRun = {
  mode: RushMode
  queue: CuratedPuzzle[]
  index: number
  answers: RushAnswer[]
  strikes: number
  startedAt: number
  finished?: { at: number; reason: 'time' | 'strikes' | 'completed' | 'stopped' }
}

export function startRushRun(puzzles: readonly CuratedPuzzle[], mode: RushMode, now = Date.now()): RushRun {
  // Shuffle within 100-Elo bands so every Rush run is fresh while still escalating smoothly
  const bands = new Map<number, CuratedPuzzle[]>()
  for (const puzzle of puzzles) {
    const band = Math.floor(puzzle.rating / 100) * 100
    const list = bands.get(band) ?? []
    list.push(puzzle)
    bands.set(band, list)
  }
  const queue: CuratedPuzzle[] = []
  for (const band of [...bands.keys()].sort((a, b) => a - b)) {
    const bucket = bands.get(band)!
    for (let i = bucket.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1))
      ;[bucket[i], bucket[j]] = [bucket[j], bucket[i]]
    }
    // Keep strictly non-decreasing within the band after sampling up to 12 per band (or all if small)
    const sample = bucket.slice(0, 14).sort((a, b) => a.rating - b.rating)
    queue.push(...sample)
  }
  return { mode, queue, index: 0, answers: [], strikes: 0, startedAt: now }
}

export function isBetterRush(candidate: RushBest, existing?: RushBest): boolean {
  if (!existing) return candidate.solved > 0
  if (candidate.solved !== existing.solved) return candidate.solved > existing.solved
  return candidate.elapsedMs < existing.elapsedMs
}
