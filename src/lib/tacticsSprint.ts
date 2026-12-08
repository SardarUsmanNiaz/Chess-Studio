import type { PersonalPuzzle } from './puzzles'

export const SPRINT_DURATION_MS = 180000
export type SprintBest = { solved: number; elapsedMs: number }

type SprintAnswer =
  | { kind: 'solved' | 'missed'; played: string }
  | { kind: 'skipped' | 'unanswered' }
type FinishReason = 'complete' | 'time' | 'stopped'
type SprintMove = { lan: string; san: string }

export type SprintRun = {
  queue: readonly PersonalPuzzle[]
  answers: readonly SprintAnswer[]
  startedAt: number
  finish?: { reason: FinishReason; elapsedMs: number }
}

export function startSprint(puzzles: readonly PersonalPuzzle[], startedAt: number): SprintRun {
  return { queue: [...puzzles], answers: [], startedAt }
}

export function sprintRemaining(run: SprintRun, now: number) {
  return Math.max(0, Math.min(SPRINT_DURATION_MS, run.startedAt + SPRINT_DURATION_MS - now))
}

export function finishSprint(run: SprintRun, now: number, reason: FinishReason): SprintRun {
  if (run.finish) return run
  const elapsedMs = SPRINT_DURATION_MS - sprintRemaining(run, now)
  const finalReason = elapsedMs === SPRINT_DURATION_MS ? 'time' : reason
  const unanswered = finalReason === 'time' && run.answers.length < run.queue.length
  return {
    ...run, answers: unanswered ? [...run.answers, { kind: 'unanswered' }] : run.answers,
    finish: { reason: finalReason, elapsedMs },
  }
}

export function isSprintSolution(puzzle: PersonalPuzzle, move: SprintMove) {
  return move.lan === puzzle.solution[0] || move.san.endsWith('#')
}

export function answerSprint(run: SprintRun, move: SprintMove | undefined, now: number): SprintRun {
  const puzzle = run.queue[run.answers.length]
  if (run.finish || !puzzle) return run
  if (sprintRemaining(run, now) === 0) return finishSprint(run, now, 'time')
  const answer: SprintAnswer = move
    ? { kind: isSprintSolution(puzzle, move) ? 'solved' : 'missed', played: move.san }
    : { kind: 'skipped' }
  const next = { ...run, answers: [...run.answers, answer] }
  return next.answers.length === run.queue.length ? finishSprint(next, now, 'complete') : next
}

export function sprintScore(run: SprintRun): SprintBest | undefined {
  if (!run.finish) return undefined
  return { solved: run.answers.filter((answer) => answer.kind === 'solved').length, elapsedMs: run.finish.elapsedMs }
}

export function isBetterSprint(candidate: SprintBest, previous?: SprintBest) {
  return candidate.solved > 0 && (!previous || candidate.solved > previous.solved ||
    (candidate.solved === previous.solved && candidate.elapsedMs < previous.elapsedMs))
}
