import type { Color } from 'chess.js'
import { variationSan, type Score } from '../engine/uci'
import { correctionKinds, type ReviewedPly } from './review'
import { openPosition } from './chess960'
import { describeCoachInsight, type TacticalMotif } from './tacticalMotifs'

export const colorName = (color: Color) => color === 'w' ? 'White' : 'Black'

function sideWithMate(score: Score): Color | undefined {
  if (score.kind === 'mate') return score.value < 0 || Object.is(score.value, -0) ? 'b' : 'w'
}

export function reviewFeedback(move: ReviewedPly, opponentReplyUci?: string) {
  const position = openPosition(move.beforeFen, move.chess960)
  const played = position.move(move.playedMove)
  const bestGame = openPosition(move.beforeFen, move.chess960)
  const best = move.best.length ? bestGame.move(move.best[0]) : undefined
  const better = !!best && played.lan !== best.lan && (move.kind === 'Inaccuracy' || correctionKinds.includes(move.kind))
  const bestMate = sideWithMate(move.bestScore)
  const playedMate = sideWithMate(move.playedScore)
  const insight = describeCoachInsight(move, opponentReplyUci)
  let motif: TacticalMotif | undefined = insight.motif
  let explanation: string

  if (position.isCheckmate()) {
    motif = 'Checkmate'
    explanation = `${played.san} delivers checkmate.`
  } else if (move.kind === 'Book') {
    explanation = 'This move reaches a position in opening theory.'
  } else if (position.isStalemate()) {
    explanation = `${played.san} ends the game in stalemate.${better && bestGame.isCheckmate() ? ` ${best?.san} delivers checkmate.` : ''}`
  } else if (better && bestMate === move.color && bestMate !== playedMate) {
    motif = motif ?? 'Mate threat'
    explanation = bestGame.isCheckmate() ? `${best?.san} delivers checkmate. ${played.san} gives up the immediate win.`
      : `${best?.san} keeps a forced mate in ${Math.abs(move.bestScore.value)}. ${played.san} lets it go.`
  } else if (better && playedMate && playedMate !== move.color && playedMate !== bestMate) {
    motif = 'Mate threat'
    explanation = `${played.san} allows a forced mate for ${colorName(playedMate)}. ${best?.san} avoids it in Stockfish’s line.`
  } else if (insight.detail) {
    explanation = insight.detail
  } else if (move.kind === 'Brilliant') {
    motif = 'Sacrifice'
    explanation = 'Stockfish finds compensation for the material sacrificed here.'
  } else if (move.kind === 'Great') {
    explanation = 'This move keeps a much stronger evaluation than the alternatives Stockfish found.'
  } else if (better) {
    explanation = `${best?.san} gives ${colorName(move.color)} better winning chances in this position.`
  } else {
    explanation = 'This move stays close to Stockfish’s strongest line.'
  }

  const line = variationSan(move.beforeFen, move.best.slice(0, 8), move.chess960).map(({ san, color, number }, index) => {
    return color === 'w' ? `${number}. ${san}` : index === 0 ? `${number}… ${san}` : san
  }).join(' ')

  return { played, best, better, line, explanation, motif, arrows: insight.arrows ?? [] }
}
