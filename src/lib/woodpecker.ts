import type { CuratedPuzzle, PuzzleTheme } from '../data/puzzles'

export type WoodpeckerCycleRecord = {
  cycle: number
  completedAt: number
  elapsedMs: number
  solved: number
  total: number
}

export type WoodpeckerSet = {
  id: string
  name: string
  theme: PuzzleTheme | 'all'
  minRating: number
  maxRating: number
  puzzleIds: string[]
  createdAt: number
  currentCycle: number
  currentIndex: number
  cycleStartedAt: number
  cycleSolved: number
  cycleMissedIds: string[]
  history: WoodpeckerCycleRecord[]
}

export function createWoodpeckerSet(
  puzzles: readonly CuratedPuzzle[],
  options: {
    name?: string
    size: number
    minRating: number
    maxRating: number
    theme: PuzzleTheme | 'all'
    now?: number
  },
): WoodpeckerSet {
  const now = options.now ?? Date.now()
  const filtered = puzzles.filter((p) =>
    p.rating >= options.minRating
    && p.rating <= options.maxRating
    && (options.theme === 'all' || p.themes.includes(options.theme)),
  )
  const pool = filtered.length >= Math.min(10, options.size)
    ? filtered
    : puzzles.filter((p) => options.theme === 'all' || p.themes.includes(options.theme))
  const source = pool.length ? pool : puzzles

  // Deterministic spread across the filtered pool so the set spans the rating range cleanly
  const sorted = [...source].sort((a, b) => a.rating - b.rating)
  const count = Math.min(options.size, sorted.length)
  const picked: string[] = []
  const step = sorted.length / count
  for (let i = 0; i < count; i++) {
    const idx = Math.min(sorted.length - 1, Math.floor(i * step))
    picked.push(sorted[idx].id)
  }

  const label = options.name?.trim()
    || `${options.theme === 'all' ? 'Mixed' : options.theme} · ${options.minRating}–${options.maxRating} (${picked.length})`

  return {
    id: `wp-${now.toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    name: label,
    theme: options.theme,
    minRating: options.minRating,
    maxRating: options.maxRating,
    puzzleIds: picked,
    createdAt: now,
    currentCycle: 1,
    currentIndex: 0,
    cycleStartedAt: now,
    cycleSolved: 0,
    cycleMissedIds: [],
    history: [],
  }
}

export function recordWoodpeckerAnswer(
  set: WoodpeckerSet,
  puzzleId: string,
  correct: boolean,
  now = Date.now(),
): { next: WoodpeckerSet; cycleCompleted?: WoodpeckerCycleRecord } {
  const nextIndex = set.currentIndex + 1
  const nextSolved = set.cycleSolved + (correct ? 1 : 0)
  const nextMissed = correct ? set.cycleMissedIds : [...new Set([...set.cycleMissedIds, puzzleId])]

  if (nextIndex >= set.puzzleIds.length) {
    const record: WoodpeckerCycleRecord = {
      cycle: set.currentCycle,
      completedAt: now,
      elapsedMs: Math.max(1000, now - set.cycleStartedAt),
      solved: nextSolved,
      total: set.puzzleIds.length,
    }
    return {
      cycleCompleted: record,
      next: {
        ...set,
        currentCycle: set.currentCycle + 1,
        currentIndex: 0,
        cycleStartedAt: now,
        cycleSolved: 0,
        cycleMissedIds: [],
        history: [...set.history, record],
      },
    }
  }

  return {
    next: {
      ...set,
      currentIndex: nextIndex,
      cycleSolved: nextSolved,
      cycleMissedIds: nextMissed,
    },
  }
}

export function woodpeckerSpeedup(history: readonly WoodpeckerCycleRecord[]): number | undefined {
  if (history.length < 2) return undefined
  const first = history[0].elapsedMs
  const latest = history[history.length - 1].elapsedMs
  if (latest <= 0) return undefined
  return Math.round((first / latest) * 10) / 10
}
