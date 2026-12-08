import { useEffect, useMemo } from 'react'
import { ChevronLeft, ChevronRight, Clock3, Crosshair, MessageSquare, Play, RotateCcw, Square, Target, Volume2, VolumeX } from 'lucide-react'
import { scoreLabel } from '../engine/uci'
import { isCoachVoiceSupported, speakCoachText, stopCoachVoice } from '../lib/coachVoice'
import { MISTAKE_TAGS, type MistakeTag } from '../lib/mistakeTags'
import { correctionKinds, formatReviewedMove, winPercent, type ReviewedPly } from '../lib/review'
import { formatReviewDuration, type ReviewMoveClock } from '../lib/reviewClocks'
import { reviewFeedback } from '../lib/reviewFeedback'
import { PieceArt } from './Board'
import { BotAvatar } from './BotAvatar'
import { MoveGradeBadge } from './MoveGradeBadge'

const percent = (value: number) => `${Math.round(value)}%`

export function MoveComparison({ move, view, progress, clock, opponentReply, voiceEnabled = false, onToggleVoice, animating = false, mistakeTag, onToggleMistakeTag, onAskCoach, onBefore, onPlayed, onBest, onAnimateFollowUp, onRetry, onTrain, onPreviousMoment, onNextMoment }: {
  move: ReviewedPly
  view: 'before' | 'played' | 'engine'
  progress: string
  clock?: ReviewMoveClock
  opponentReply?: string
  voiceEnabled?: boolean
  onToggleVoice?: () => void
  animating?: boolean
  mistakeTag?: MistakeTag
  onToggleMistakeTag?: (tag: MistakeTag) => void
  onAskCoach?: () => void
  onBefore: () => void
  onPlayed: () => void
  onBest: () => void
  onAnimateFollowUp?: () => void
  onRetry?: () => void
  onTrain?: () => void
  onPreviousMoment?: () => void
  onNextMoment?: () => void
}) {
  const feedback = useMemo(() => {
    try { return reviewFeedback(move, opponentReply) } catch { return undefined }
  }, [move, opponentReply])
  const best = feedback?.best
  const better = feedback?.better
  const distinct = best && best.lan !== move.playedMove
  const playedChance = winPercent(move.playedScore, move.color)
  const bestChance = winPercent(move.bestScore, move.color)
  const voiceSupported = isCoachVoiceSupported()

  useEffect(() => {
    if (!voiceEnabled || !feedback?.explanation) {
      stopCoachVoice()
      return
    }
    speakCoachText(`${move.kind}. ${move.played}. ${feedback.explanation}`)
    return () => stopCoachVoice()
  }, [voiceEnabled, move.nodeId, move.kind, move.played, feedback?.explanation])

  return (
    <section className="panel review-comparison" aria-label="Played move and best move" data-kind={move.kind.toLowerCase()}>
      <div className="review-feedback-header">
        <MoveGradeBadge kind={move.kind} />
        <div><h2>{move.kind}</h2><span>{formatReviewedMove(move)}</span></div>
        <div className="review-moment-nav" role="group" aria-label="Jump between key moments">
          <span className="review-moment-progress">{progress}</span>
          <div>
            <button type="button" className="icon-button" aria-label="Previous key moment" title="Previous key moment" disabled={!onPreviousMoment} onClick={onPreviousMoment}><ChevronLeft size={17} /></button>
            <button type="button" className="icon-button" aria-label="Next key moment" title="Next key moment" disabled={!onNextMoment} onClick={onNextMoment}><ChevronRight size={17} /></button>
          </div>
        </div>
      </div>

      <div className="review-coach-card">
        <BotAvatar name="Coach" size={44} />
        <div className="review-coach-bubble">
          <div className="review-coach-meta">
            <strong>Coach</strong>
            {feedback?.motif && <span className="review-motif-pill">{feedback.motif}</span>}
            <div className="review-coach-pills">
              {onAskCoach && (
                <button type="button" className="review-voice-toggle review-ask-pill" onClick={onAskCoach}>
                  <MessageSquare size={13} /> <span>Ask Coach</span>
                </button>
              )}
              {voiceSupported && onToggleVoice && (
                <button
                  type="button"
                  className="review-voice-toggle"
                  aria-pressed={voiceEnabled}
                  aria-label={voiceEnabled ? 'Mute coach voice' : 'Speak coach commentary'}
                  title={voiceEnabled ? 'Mute coach voice' : 'Speak coach commentary'}
                  onClick={onToggleVoice}
                >
                  {voiceEnabled ? <Volume2 size={14} /> : <VolumeX size={14} />}
                  <span>{voiceEnabled ? 'Voice on' : 'Voice'}</span>
                </button>
              )}
            </div>
          </div>
          <p className="review-loss">{feedback?.explanation ?? 'Review the game again to refresh this move’s analysis.'}</p>
        </div>
      </div>

      {clock && <dl className="review-move-clock" aria-label="Played move timing">
        <Clock3 size={15} aria-hidden="true" />
        {clock.spentMs !== undefined && <div><dt>Time spent</dt><dd>{formatReviewDuration(clock.spentMs)}</dd></div>}
        {clock.remainingMs !== undefined && <div><dt>Time left after move</dt><dd>{formatReviewDuration(clock.remainingMs)}</dd></div>}
      </dl>}

      <div className="review-choices" role="group" aria-label="Compare positions">
        <button type="button" className="review-choice" aria-label={`Played ${move.played}`} aria-description={`Evaluation from White’s perspective: ${scoreLabel(move.playedScore)}`} aria-pressed={view === 'played'} onClick={onPlayed}>
          <small>Played move</small>
          <span>{feedback && <PieceArt color={move.color} piece={feedback.played.piece} />}<strong>{move.played}</strong></span>
          <b title="Evaluation from White’s perspective">{scoreLabel(move.playedScore)}</b>
        </button>
        {distinct && <button type="button" className="review-choice review-choice--engine" aria-label={`${better ? 'Show better move' : 'Show engine choice'} ${best.san}`} aria-description={`Evaluation from White’s perspective: ${scoreLabel(move.bestScore)}`} aria-pressed={view === 'engine'} onClick={onBest}>
          <small>{better ? 'Better move' : 'Engine choice'}</small>
          <span><PieceArt color={move.color} piece={best.piece} /><strong>{best.san}</strong></span>
          <b title="Evaluation from White’s perspective">{scoreLabel(move.bestScore)}</b>
        </button>}
      </div>

      {better && move.loss >= .35 && <div className="review-chance">
        <div className="review-chance-label"><strong>Estimated win chance</strong><span>{move.loss.toFixed(1)} percentage points higher</span></div>
        <div className="review-chance-track" aria-hidden="true"><span style={{ width: percent(bestChance) }} /><span style={{ width: percent(playedChance) }} /></div>
        <div className="review-chance-key"><span>Played {percent(playedChance)}</span><span>Better move {percent(bestChance)}</span></div>
      </div>}

      <div className="review-comparison-tools">
        <button className="button quiet" type="button" aria-pressed={view === 'before'} onClick={onBefore}><RotateCcw size={14} /> Before move</button>
        {onRetry && <button className="button secondary review-retry-current" type="button" onClick={onRetry}><Crosshair size={14} /> Retry this move</button>}
        {onTrain && <button className="button primary" type="button" onClick={onTrain}><Target size={14} /> Train this mistake</button>}
      </div>

      {onToggleMistakeTag && (move.kind === 'Inaccuracy' || correctionKinds.includes(move.kind)) && (
        <div className="mistake-tag-strip" role="group" aria-label="Tag why this mistake happened">
          <small>Why did this happen? (tracked in Stats)</small>
          <div className="mistake-tag-pills">
            {MISTAKE_TAGS.map((tag) => (
              <button
                key={tag}
                type="button"
                className="mistake-tag-pill"
                aria-pressed={mistakeTag === tag}
                onClick={() => onToggleMistakeTag(tag)}
              >
                {tag}
              </button>
            ))}
          </div>
        </div>
      )}

      {feedback?.line && <div className="review-best-line">
        <div><small>Stockfish continuation</small><strong title={feedback.line}>{feedback.line}</strong></div>
        <div className="review-line-actions">
          {onAnimateFollowUp && move.best.length > 1 && (
            <button className="button secondary" type="button" onClick={onAnimateFollowUp}>
              {animating ? <Square size={14} /> : <Play size={14} />}{animating ? 'Stop' : 'Show follow-up'}
            </button>
          )}
          <button className="button quiet" type="button" onClick={view === 'engine' ? onPlayed : onBest}
            aria-label={view === 'engine' ? 'Return to played game' : 'Play best line'} title={view === 'engine' ? 'Return to played game' : 'Play best line'}>
            {view === 'engine' ? <RotateCcw size={16} /> : <Play size={16} />}{view === 'engine' ? 'Return' : 'Play line'}
          </button>
        </div>
      </div>}
    </section>
  )
}
