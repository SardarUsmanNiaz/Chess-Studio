import type { Color } from 'chess.js'
import type { SavedReview } from '../db/local'
import { studySignature, type LibraryGame } from './library'
import type { ReviewedPly, ReviewReport } from './review'
import { canRetryMove, canTrainMove } from './reviewOverview'

export type PuzzleSchedule = {
  dueAt: number
  intervalDays: number
  streak: number
  attempts: number
  misses: number
  updatedAt: number
}

export type PersonalPuzzle = PuzzleSchedule & {
  id: string
  gameId: string
  nodeId: string
  fen: string
  solution: string[]
  color: Color
  played: string
  number: number
  kind: 'Inaccuracy' | 'Mistake' | 'Miss' | 'Blunder'
  chess960?: true
  guided?: true
}

export function isPracticeKind(kind: unknown): kind is PersonalPuzzle['kind'] {
  return kind === 'Inaccuracy' || kind === 'Mistake' || kind === 'Miss' || kind === 'Blunder'
}

const minute = 60000
const day = 24 * 60 * minute

export function initialSchedule(now: number): PuzzleSchedule {
  return { dueAt: now, intervalDays: 0, streak: 0, attempts: 0, misses: 0, updatedAt: now }
}

export function puzzleSchedule({ dueAt, intervalDays, streak, attempts, misses, updatedAt }: PuzzleSchedule): PuzzleSchedule {
  return { dueAt, intervalDays, streak, attempts, misses, updatedAt }
}

export function inPracticeQueue(puzzle: PersonalPuzzle, game?: LibraryGame) {
  return puzzle.guided || !game?.myColor || game.myColor === puzzle.color
}

export function gradePuzzle(schedule: PuzzleSchedule, grade: 'again' | 'solved', now: number): PuzzleSchedule {
  if (grade === 'again') return {
    ...schedule, dueAt: now + 10 * minute, intervalDays: 0, streak: 0,
    attempts: schedule.attempts + 1, misses: schedule.misses + 1, updatedAt: now,
  }
  const intervalDays = schedule.streak === 0 ? 1 : Math.min(120, Math.max(3, Math.round(schedule.intervalDays * 2.25)))
  return {
    ...schedule, dueAt: now + intervalDays * day, intervalDays, streak: schedule.streak + 1,
    attempts: schedule.attempts + 1, updatedAt: now,
  }
}

export function puzzleFromReviewMove(gameId: string, ply: ReviewedPly, now: number): PersonalPuzzle | undefined {
  if (!isPracticeKind(ply.kind) || !canRetryMove(ply)) return undefined
  return {
    ...initialSchedule(now), id: `${gameId}|${ply.nodeId}`, gameId, nodeId: ply.nodeId,
    fen: ply.beforeFen, solution: ply.best, color: ply.color, played: ply.played, number: ply.number, kind: ply.kind,
    ...(ply.chess960 && { chess960: true }),
  }
}

export function gamePuzzles(game: LibraryGame, report: ReviewReport, now: number): PersonalPuzzle[] {
  return report.plies.flatMap((ply) => {
    if (ply.kind !== 'Mistake' && ply.kind !== 'Blunder') return []
    const puzzle = puzzleFromReviewMove(game.id, ply, now)
    return puzzle ? [puzzle] : []
  })
}

export function nextGuidedPractice(puzzles: PersonalPuzzle[], games: LibraryGame[], reviews: SavedReview[], now: number) {
  const gamesById = new Map(games.map((game) => [game.id, game]))
  const reviewsById = new Map(reviews.map((review) => [review.gameId, review]))
  for (const puzzle of puzzles) {
    if (puzzle.dueAt > now) continue
    const game = gamesById.get(puzzle.gameId)
    const saved = reviewsById.get(puzzle.gameId)
    if (!game || !saved || !inPracticeQueue(puzzle, game) || saved.signature !== studySignature(game.study)) continue
    const move = saved.report.plies.find((ply) => ply.nodeId === puzzle.nodeId && ply.beforeFen === puzzle.fen)
    const parent = game.study.nodes[puzzle.nodeId]?.parent
    if (parent && game.study.nodes[parent]?.fen === puzzle.fen && move && canTrainMove(move)) return { game, move }
  }
}
