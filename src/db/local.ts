import Dexie, { liveQuery, type EntityTable } from 'dexie'
import type { EngineSettings } from '../engine/service'
import type { EngineLine } from '../engine/uci'
import { mergeChessComAccuracy, studySignature, type LibraryGame } from '../lib/library'
import type { RepertoireLine } from '../lib/openings'
import { defaultPreferences, type Preferences } from '../lib/preferences'
import { gamePuzzles, gradePuzzle, puzzleFromReviewMove, puzzleSchedule, type PersonalPuzzle } from '../lib/puzzles'
import { gradeRecallPosition, type RecallGrade, type RecallSchedule } from '../lib/repertoireRecall'
import { compareReviewQuality, type ReviewedPly, type ReviewReport } from '../lib/review'
import type { Study } from '../lib/study'
import { isBetterSprint, type SprintBest } from '../lib/tacticsSprint'
import { defaultPuzzleRatingProfile, isBetterRush, updatePuzzleRating, type PuzzleRatingProfile, type RushBest, type RushMode } from '../lib/ratedPuzzles'
import { todayDateKey, type ActivityKind, type DailyActivity } from '../lib/streaks'
import type { CuratedPuzzle } from '../data/puzzles'
import type { StoredMistakeTag } from '../lib/mistakeTags'
import type { MultiChapterStudy } from '../lib/studies'
import type { WoodpeckerSet } from '../lib/woodpecker'

export type CachedMaiaModel = {
  id: string
  bytes: ArrayBuffer
  cachedAt: number
}

export type DrillProgress = {
  id: string
  completed: boolean
  bestMoves?: number
  completedAt?: number
}

export type Workspace = {
  study: Study
  cursor: string
  gameId?: string
  choices: Record<string, string>
  flipped: boolean
  enabled: boolean
  bestArrow: boolean
  settings: EngineSettings
}

export type SavedReview = { gameId: string; signature: string; report: ReviewReport; reviewedAt: number }
export type ReviewJob = { gameId: string; status: 'queued' | 'failed'; queuedAt: number; error?: string }
type SavedPreferences = Preferences & { id: 'preferences' }

const db = new Dexie('chess-studio') as Dexie & {
  workspace: EntityTable<Workspace & { id: string }, 'id'>
  analysis: EntityTable<{ key: string; lines: EngineLine[] }, 'key'>
  games: EntityTable<LibraryGame, 'id'>
  reviews: EntityTable<SavedReview, 'gameId'>
  puzzles: EntityTable<PersonalPuzzle, 'id'>
  repertoire: EntityTable<RepertoireLine, 'id'>
  repertoireRecall: EntityTable<RecallSchedule, 'id'>
  preferences: EntityTable<SavedPreferences, 'id'>
  jobs: EntityTable<ReviewJob, 'gameId'>
  sprint: EntityTable<SprintBest & { id: 'best' }, 'id'>
  puzzleStats: EntityTable<PuzzleRatingProfile & { id: 'rating' }, 'id'>
  rushBests: EntityTable<RushBest, 'id'>
  drills: EntityTable<DrillProgress, 'id'>
  activity: EntityTable<DailyActivity, 'date'>
  woodpeckerSets: EntityTable<WoodpeckerSet, 'id'>
  mistakeTags: EntityTable<StoredMistakeTag, 'id'>
  studies: EntityTable<MultiChapterStudy, 'id'>
  maiaModels: EntityTable<CachedMaiaModel, 'id'>
}

db.version(1).stores({ workspace: 'id', analysis: 'key' })
db.version(2).stores({
  workspace: 'id', analysis: 'key', games: 'id, playedAt', reviews: 'gameId',
  puzzles: 'id, gameId, dueAt', repertoire: 'id', preferences: 'id', jobs: 'gameId, queuedAt',
})
db.version(3).stores({ sprint: 'id' })
db.version(4).stores({ repertoireRecall: 'id' })
db.version(5).stores({ puzzleStats: 'id', rushBests: 'id', drills: 'id', activity: 'date' })
db.version(6).stores({
  woodpeckerSets: 'id, createdAt',
  mistakeTags: 'id, gameId',
  studies: 'id, updatedAt',
  maiaModels: 'id',
})

async function loadSprintBest(): Promise<SprintBest | undefined> {
  const best = await db.sprint.get('best')
  return best && { solved: best.solved, elapsedMs: best.elapsedMs }
}

async function updateSprintBest(best: SprintBest) {
  if (isBetterSprint(best, await loadSprintBest())) await db.sprint.put({ ...best, id: 'best' })
}

export function recordSprintBest(best: SprintBest) {
  return db.transaction('rw', db.sprint, () => updateSprintBest(best))
}

export async function recordDailyActivity(kind: ActivityKind, now = Date.now()) {
  const date = todayDateKey(now)
  return db.transaction('rw', db.activity, async () => {
    const existing = await db.activity.get(date) ?? { date, puzzles: 0, games: 0, reviews: 0, drills: 0 }
    await db.activity.put({ ...existing, [kind]: existing[kind] + 1 })
  })
}

export async function recordRatedPuzzleResult(puzzle: Pick<CuratedPuzzle, 'id' | 'rating'>, solved: boolean, isDaily: boolean) {
  const now = Date.now()
  return db.transaction('rw', db.puzzleStats, db.activity, async () => {
    const existing = await db.puzzleStats.get('rating')
    const base: PuzzleRatingProfile = existing ? { ...defaultPuzzleRatingProfile, ...existing } : defaultPuzzleRatingProfile
    const { next, delta } = updatePuzzleRating(base, puzzle, solved, isDaily, now)
    await db.puzzleStats.put({ ...next, id: 'rating' })
    if (solved) {
      const date = todayDateKey(now)
      const day = await db.activity.get(date) ?? { date, puzzles: 0, games: 0, reviews: 0, drills: 0 }
      await db.activity.put({ ...day, puzzles: day.puzzles + 1 })
    }
    return { profile: next, delta }
  })
}

export async function recordRushBest(mode: RushMode, solved: number, elapsedMs: number) {
  const now = Date.now()
  return db.transaction('rw', db.rushBests, db.activity, async () => {
    const existing = await db.rushBests.get(mode)
    const candidate: RushBest = { id: mode, solved, elapsedMs, achievedAt: now }
    if (isBetterRush(candidate, existing)) await db.rushBests.put(candidate)
    if (solved > 0) {
      const date = todayDateKey(now)
      const day = await db.activity.get(date) ?? { date, puzzles: 0, games: 0, reviews: 0, drills: 0 }
      await db.activity.put({ ...day, puzzles: day.puzzles + solved })
    }
  })
}

export async function recordDrillCompletion(id: string, moves: number) {
  const now = Date.now()
  return db.transaction('rw', db.drills, db.activity, async () => {
    const existing = await db.drills.get(id)
    const bestMoves = existing?.bestMoves !== undefined ? Math.min(existing.bestMoves, moves) : moves
    await db.drills.put({ id, completed: true, bestMoves, completedAt: now })
    const date = todayDateKey(now)
    const day = await db.activity.get(date) ?? { date, puzzles: 0, games: 0, reviews: 0, drills: 0 }
    await db.activity.put({ ...day, drills: day.drills + 1 })
  })
}

export const loadWorkspace = () => db.workspace.get('current')
export const saveWorkspace = (state: Workspace) => db.workspace.put({ ...state, id: 'current' })
export const loadAnalysis = async (key: string) => (await db.analysis.get(key))?.lines
export const saveAnalysis = (key: string, lines: EngineLine[]) => db.analysis.put({ key, lines })
export const listRepertoire = () => db.repertoire.toArray()
export const saveRepertoire = (line: RepertoireLine) => db.repertoire.put(line)
export const deleteRepertoire = (id: string) => db.repertoire.delete(id)
export const listRepertoireRecall = () => db.repertoireRecall.toArray()
export function recordRepertoireRecall(id: string, grade: RecallGrade) {
  return db.transaction('rw', db.repertoireRecall, async () => {
    const existing = await db.repertoireRecall.get(id)
    const next = gradeRecallPosition(existing, id, grade, Date.now())
    if (next !== existing) await db.repertoireRecall.put(next)
    return next
  })
}
export const savePreferences = (preferences: Preferences) => db.preferences.put({ ...preferences, id: 'preferences' })
export function saveStudyGame(game: LibraryGame) {
  return db.transaction('rw', db.games, async () => {
    const previous = await db.games.get(game.id)
    return db.games.put(previous ? { ...previous, study: game.study } : game)
  })
}

export function updateGameMetadata(game: LibraryGame) {
  return db.transaction('rw', db.games, async () => {
    const previous = await db.games.get(game.id)
    return db.games.put(previous ? { ...previous, tags: game.tags, myColor: game.myColor } : game)
  })
}

export const saveWoodpeckerSet = (set: WoodpeckerSet) => db.woodpeckerSets.put(set)
export const deleteWoodpeckerSet = (id: string) => db.woodpeckerSets.delete(id)
export const saveMistakeTag = (entry: StoredMistakeTag) => db.mistakeTags.put(entry)
export const deleteMistakeTag = (id: string) => db.mistakeTags.delete(id)
export const saveMultiChapterStudy = (study: MultiChapterStudy) => db.studies.put(study)
export const deleteMultiChapterStudy = (id: string) => db.studies.delete(id)
export const loadMaiaModel = (id: string) => db.maiaModels.get(id)
export const saveMaiaModel = (model: CachedMaiaModel) => db.maiaModels.put(model)

async function readStudioData() {
  const [games, reviews, puzzles, preferences, jobs, sprintBest, savedPuzzleStats, rushBests, drills, activity, woodpeckerSets, mistakeTags, studies] = await Promise.all([
    db.games.orderBy('playedAt').reverse().toArray(), db.reviews.toArray(), db.puzzles.orderBy('dueAt').toArray(),
    db.preferences.get('preferences'), db.jobs.orderBy('queuedAt').toArray(), loadSprintBest(),
    db.puzzleStats.get('rating'), db.rushBests.toArray(), db.drills.toArray(), db.activity.orderBy('date').toArray(),
    db.woodpeckerSets.orderBy('createdAt').reverse().toArray(), db.mistakeTags.toArray(), db.studies.orderBy('updatedAt').reverse().toArray(),
  ])
  const puzzleStats: PuzzleRatingProfile = savedPuzzleStats ? { ...defaultPuzzleRatingProfile, ...savedPuzzleStats } : defaultPuzzleRatingProfile
  return { games, reviews, puzzles, preferences: { ...defaultPreferences, ...preferences }, jobs, sprintBest, puzzleStats, rushBests, drills, activity, woodpeckerSets, mistakeTags, studies }
}

export type StudioData = Awaited<ReturnType<typeof readStudioData>>
export const studioChanges = () => liveQuery(readStudioData)

export async function addLibraryGames(games: LibraryGame[], autoReview: boolean) {
  const unique = [...new Map(games.map((game) => [game.id, game])).values()]
  return db.transaction('rw', db.games, db.jobs, async () => {
    const originals = await db.games.bulkGet(unique.map((game) => game.id))
    const added = unique.filter((_, index) => !originals[index])
    const refreshed = unique.flatMap((game, index) => {
      const original = originals[index]
      const updated = original && mergeChessComAccuracy(original, game)
      return updated ? [updated] : []
    })
    await db.games.bulkPut([...added, ...refreshed])
    if (autoReview) {
      const queuedAt = Date.now()
      await db.jobs.bulkPut(added.filter((game) => game.study.nodes.root.children.length > 0).map((game) => ({
        gameId: game.id, queuedAt, status: 'queued' as const,
      })))
    }
    return { added: added.length, refreshed: refreshed.length, duplicates: unique.length - added.length - refreshed.length }
  })
}

export type LibraryImportCounts = Awaited<ReturnType<typeof addLibraryGames>>

export function storeReview(game: LibraryGame, report: ReviewReport) {
  return db.transaction('rw', db.games, db.reviews, db.puzzles, db.jobs, async () => {
    const reviewedAt = Date.now()
    const signature = studySignature(game.study)
    const [previous, storedGame] = await Promise.all([db.reviews.get(game.id), db.games.get(game.id)])
    if (!storedGame) await db.games.put(game)
    if (previous?.signature === signature && compareReviewQuality(previous.report, report) > 0) {
      await db.jobs.delete(game.id)
      return
    }
    await db.reviews.put({ gameId: game.id, signature, report, reviewedAt })
    const next = gamePuzzles(game, report, reviewedAt)
    const prior = await db.puzzles.where('gameId').equals(game.id).toArray()
    const schedules = new Map(prior.map((puzzle) => [puzzle.id, puzzle]))
    const kept = new Set(next.map((puzzle) => puzzle.id))
    for (const ply of report.plies) {
      const id = `${game.id}|${ply.nodeId}`
      if (kept.has(id) || !schedules.get(id)?.guided) continue
      const puzzle = puzzleFromReviewMove(game.id, ply, reviewedAt)
      if (!puzzle) continue
      next.push(puzzle)
      kept.add(id)
    }
    await db.puzzles.bulkDelete(prior.filter((puzzle) => !kept.has(puzzle.id) && puzzle.attempts === 0).map((puzzle) => puzzle.id))
    await db.puzzles.bulkPut(next.map((puzzle) => {
      const previous = schedules.get(puzzle.id)
      if (previous?.fen !== puzzle.fen) return puzzle
      return { ...puzzle, ...puzzleSchedule(previous), ...(previous.guided && { guided: true as const }) }
    }))
    await db.jobs.delete(game.id)
  })
}

export const markReviewFailed = (job: ReviewJob, error: string) => db.jobs.put({ ...job, status: 'failed', error })

export async function recordPuzzle(id: string, grade: 'again' | 'solved') {
  return db.transaction('rw', db.puzzles, async () => {
    const puzzle = await db.puzzles.get(id)
    if (puzzle) await db.puzzles.put({ ...puzzle, ...gradePuzzle(puzzle, grade, Date.now()) })
  })
}

export function recordGuidedPractice(game: LibraryGame, move: ReviewedPly, grade: 'again' | 'solved') {
  const now = Date.now()
  const seed = puzzleFromReviewMove(game.id, move, now)
  if (!seed) return Promise.reject(new Error('This move is no longer available for practice.'))
  return db.transaction('rw', db.games, db.puzzles, async () => {
    const [stored, previous] = await Promise.all([db.games.get(game.id), db.puzzles.get(seed.id)])
    if (stored && studySignature(stored.study) !== studySignature(game.study)) throw new Error('The game changed. Open its latest review to practice this move.')
    if (!stored) await db.games.put(game)
    const schedule = puzzleSchedule(previous?.fen === seed.fen ? previous : seed)
    await db.puzzles.put({ ...seed, ...gradePuzzle(schedule, grade, now), guided: true })
  })
}

export type StudioBackup = {
  format: 'chess-studio-backup'
  version: 1
  exportedAt: number
  workspace?: Workspace
  games: LibraryGame[]
  reviews: SavedReview[]
  puzzles: PersonalPuzzle[]
  repertoire: RepertoireLine[]
  repertoireRecall?: RecallSchedule[]
  preferences: Preferences
  analysis: { key: string; lines: EngineLine[] }[]
  jobs: ReviewJob[]
  sprintBest?: SprintBest
}

export async function exportBackup(): Promise<StudioBackup> {
  return db.transaction('r', [db.workspace, db.games, db.reviews, db.puzzles, db.repertoire, db.preferences, db.analysis, db.jobs, db.sprint, db.repertoireRecall], async () => {
    const [workspace, games, reviews, puzzles, repertoire, preferences, analysis, jobs, sprintBest, repertoireRecall] = await Promise.all([
      loadWorkspace(), db.games.toArray(), db.reviews.toArray(), db.puzzles.toArray(), db.repertoire.toArray(),
      db.preferences.get('preferences'), db.analysis.toArray(), db.jobs.toArray(), loadSprintBest(), listRepertoireRecall(),
    ])
    return { format: 'chess-studio-backup', version: 1, exportedAt: Date.now(), workspace, games, reviews, puzzles, repertoire, repertoireRecall,
      preferences: { ...defaultPreferences, ...preferences }, analysis, jobs, sprintBest }
  })
}

export async function restoreBackup(backup: StudioBackup, restoreBoard: boolean) {
  await db.transaction('rw', [db.workspace, db.games, db.reviews, db.puzzles, db.repertoire, db.preferences, db.analysis, db.jobs, db.sprint, db.repertoireRecall], async () => {
    const [existingGames, existingReviews, existingPuzzles, existingLines, existingJobs] = await Promise.all([
      db.games.bulkGet(backup.games.map((game) => game.id)), db.reviews.bulkGet(backup.reviews.map((review) => review.gameId)),
      db.puzzles.bulkGet(backup.puzzles.map((puzzle) => puzzle.id)), db.repertoire.bulkGet(backup.repertoire.map((line) => line.id)),
      db.jobs.bulkGet(backup.jobs.map((job) => job.gameId)),
    ])
    await db.games.bulkPut(backup.games.flatMap((game, index) => {
      const existing = existingGames[index]
      if (!existing) return [game]
      const updated = mergeChessComAccuracy(existing, game, 'fill-missing')
      return updated ? [updated] : []
    }))
    const linkedGameIds = [...new Set([...backup.reviews, ...backup.puzzles, ...backup.jobs].map((item) => item.gameId))]
    const linkedGames = new Map((await db.games.bulkGet(linkedGameIds)).flatMap((game) => game ? [[game.id, game] as const] : []))
    await db.reviews.bulkPut(backup.reviews.filter((review, index) => {
      const game = linkedGames.get(review.gameId)
      if (!game || review.signature !== studySignature(game.study)) return false
      const previous = existingReviews[index]
      if (!previous || previous.signature !== review.signature) return true
      const quality = compareReviewQuality(review.report, previous.report)
      return quality > 0 || (quality === 0 && review.reviewedAt > previous.reviewedAt)
    }))
    await db.puzzles.bulkPut(backup.puzzles.filter((puzzle, index) => {
      const study = linkedGames.get(puzzle.gameId)?.study
      const parent = study?.nodes[puzzle.nodeId]?.parent
      return !!parent && study?.nodes[parent]?.fen === puzzle.fen && puzzle.updatedAt > (existingPuzzles[index]?.updatedAt ?? 0)
    }))
    await db.repertoire.bulkPut(backup.repertoire.filter((_, index) => !existingLines[index]))
    if (backup.repertoireRecall?.length) {
      const schedules = backup.repertoireRecall
      const existing = await db.repertoireRecall.bulkGet(schedules.map(({ id }) => id))
      await db.repertoireRecall.bulkPut(schedules.filter((schedule, index) => schedule.updatedAt > (existing[index]?.updatedAt ?? -1)))
    }
    await db.jobs.bulkPut(backup.jobs.filter((job, index) => !existingJobs[index] && linkedGames.has(job.gameId)))
    await db.analysis.bulkPut(backup.analysis)
    if (backup.sprintBest) await updateSprintBest(backup.sprintBest)
    await savePreferences({ ...defaultPreferences, ...backup.preferences })
    if (restoreBoard && backup.workspace) await saveWorkspace(backup.workspace)
  })
}
