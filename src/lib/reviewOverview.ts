import type { Color } from 'chess.js'
import { openPosition } from './chess960'
import { correctionKinds, isReviewMoment, type GamePhase, type ReviewedPly, type ReviewReport } from './review'

export type ReviewSide = Color | 'both'

export type ReviewMoment = { index: number; move: ReviewedPly }

const phases: GamePhase[] = ['Opening', 'Middlegame', 'Endgame']

export function canRetryMove(move: ReviewedPly) {
  return !!move.best[0] && move.best[0] !== move.playedMove &&
    (move.kind === 'Inaccuracy' || correctionKinds.includes(move.kind))
}

export function canTrainMove(move: ReviewedPly) {
  if (!canRetryMove(move)) return false
  try {
    const position = openPosition(move.beforeFen, move.chess960)
    if (position.turn() !== move.color) return false
    for (const coordinate of move.best) position.move(coordinate)
    return true
  } catch {
    return false
  }
}

export function buildReviewOverview(report: ReviewReport, side: ReviewSide) {
  const indexed = report.plies.map((move, index) => ({ move, index: index + 1 }))
  const selected = side === 'both' ? indexed : indexed.filter(({ move }) => move.color === side)
  const finalBook = selected.filter(({ move }) => move.kind === 'Book').at(-1)
  const retry = selected.filter(({ move }) => canRetryMove(move))
  const turningPoint = retry.reduce<ReviewMoment | undefined>((biggest, current) => {
    return !biggest || current.move.loss > biggest.move.loss ? current : biggest
  }, undefined)
  const keyMoments = selected.filter(({ move, index }) => index === finalBook?.index || isReviewMoment(move.kind) || canRetryMove(move))
  const moments = keyMoments.length ? keyMoments : selected.slice(0, 1)

  return { moments, retry, turningPoint }
}

export function reviewPhaseAccuracy(plies: ReviewedPly[]) {
  return phases.map((phase) => {
    const moves = plies.filter((move) => move.phase === phase)
    const average = (color: Color) => {
      const side = moves.filter((move) => move.color === color)
      return side.length ? side.reduce((sum, move) => sum + move.accuracy, 0) / side.length : null
    }
    return { phase, w: average('w'), b: average('b') }
  }).filter(({ w, b }) => w !== null || b !== null)
}
