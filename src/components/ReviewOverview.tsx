import { useMemo } from 'react'
import type { Color } from 'chess.js'
import { ArrowUpRight, ChevronDown, Crosshair, Play, Target } from 'lucide-react'
import { analyzeGameCharacter } from '../lib/gameCharacter'
import { formatReviewedMove, moveKinds, type ReviewReport } from '../lib/review'
import { colorName } from '../lib/reviewFeedback'
import { reviewPhaseAccuracy, type ReviewMoment } from '../lib/reviewOverview'
import { estimateGameRating, phaseGradeLabel } from '../lib/tacticalMotifs'
import { BotAvatar } from './BotAvatar'
import { MoveGradeBadge } from './MoveGradeBadge'

const accuracyLabel = (value: number | null) => value === null ? '—' : `${value.toFixed(1)}%`
const archiveAccuracyLabel = (value: number) => `${Number.isInteger(value) ? value.toFixed(1) : value}%`

type AccuracyProps = {
  report?: ReviewReport
  players: Record<Color, string>
  myColor?: Color
  chessComAccuracy?: Partial<Record<Color, number>>
}

export function ReviewAccuracy({ report, players, myColor, chessComAccuracy }: AccuracyProps) {
  return (
    <>
      <div className="review-section-title"><h2>Accuracy</h2>{report && <span>Depth {report.depth}</span>}</div>
      <div className="review-players-dual">
        {(['w', 'b'] as const).map((color) => {
          const archived = chessComAccuracy?.[color]
          const local = report?.accuracy[color] ?? null
          const value = archived ?? local
          const gameRating = report ? estimateGameRating(value, report.plies, color) : null
          return (
            <div className="review-player-card" key={color} data-side={color}>
              <div className="review-player-name">
                <span className={`side-dot ${color}`} aria-hidden="true" />
                <span title={players[color]}>{players[color]}</span>
                {myColor === color && <small>You</small>}
              </div>
              <div className="review-player-big">
                <strong>{archived === undefined ? accuracyLabel(local) : archiveAccuracyLabel(archived)}</strong>
                <span>{archived !== undefined ? 'Chess.com' : local !== null ? 'Stockfish' : 'Unavailable'}</span>
              </div>
              <div className="review-player-track" aria-hidden="true"><span style={{ width: `${value ?? 0}%` }} /></div>
              {gameRating !== null && (
                <div className="review-rating-pill" title="Estimated game performance rating">
                  <small>Game rating</small>
                  <b>{gameRating}</b>
                </div>
              )}
              {archived !== undefined && local !== null && <div className="review-player-local">Stockfish <b>{accuracyLabel(local)}</b></div>}
            </div>
          )
        })}
      </div>
    </>
  )
}

export function ReviewOverview({ report, players, myColor, chessComAccuracy, turningPoint, moments, retries, onStart, onInspect, onPractice, onTrain }: AccuracyProps & {
  report: ReviewReport
  turningPoint?: ReviewMoment
  moments: number
  retries: number
  onStart: () => void
  onInspect: (index: number) => void
  onPractice: () => void
  onTrain?: () => void
}) {
  const phases = useMemo(() => reviewPhaseAccuracy(report.plies), [report.plies])
  const character = useMemo(() => analyzeGameCharacter(report), [report])
  const counts = useMemo(() => {
    const totals = moveKinds.map((kind) => ({ kind, w: 0, b: 0 }))
    for (const move of report.plies) {
      const count = totals[moveKinds.indexOf(move.kind)]
      if (count) count[move.color]++
    }
    return totals
  }, [report.plies])

  const focusSide: Color = myColor ?? 'w'
  const focusAcc = chessComAccuracy?.[focusSide] ?? report.accuracy[focusSide]
  const focusRating = estimateGameRating(focusAcc, report.plies, focusSide)
  const coachSummary = focusAcc !== null
    ? `${myColor ? 'You' : players[focusSide]} played with ${focusAcc.toFixed(1)}% accuracy${focusRating ? ` (est. ${focusRating})` : ''}.${turningPoint ? ` Let’s review the key turning point on ${formatReviewedMove(turningPoint.move)}.` : ' Very clean game!'}`
    : 'Walk through the turning points to see where the evaluation swung.'

  return (
    <section className="panel review-summary" aria-label="Both players’ accuracy and move counts">
      {/* Chess.com Coach Summary Speech Bubble */}
      <div className="review-coach-banner">
        <BotAvatar name="Coach" size={44} />
        <div className="review-coach-bubble">
          <strong>Game Coach</strong>
          <p>{coachSummary}</p>
        </div>
      </div>

      <ReviewAccuracy report={report} players={players} myColor={myColor} chessComAccuracy={chessComAccuracy} />
      {(report.scoringVersion ?? 0) < 2 && <p className="review-scoring-note">Review again to refresh the Stockfish scores.</p>}

      {report.plies.length >= 6 && (
        <div className="review-character-card" aria-label="Game character">
          <div>
            <strong>{character.archetype}</strong>
            <p>{character.tagline}</p>
          </div>
          <div className="review-complexity-pill" title={`Average swing ${character.volatility}% win-chance per move`}>
            <b>{character.complexity}</b>
            <small>Complexity</small>
          </div>
        </div>
      )}

      {!!phases.length && (
        <div className="review-phase-strip" aria-label="Phase performance summary">
          {phases.map(({ phase, w, b }) => {
            const score = myColor ? (myColor === 'w' ? w : b) : (w !== null && b !== null ? (w + b) / 2 : w ?? b)
            const verdict = phaseGradeLabel(score)
            return (
              <div key={phase} className="review-phase-pill" data-tone={verdict?.tone ?? 'good'}>
                <small>{phase}</small>
                <strong>{verdict ? verdict.label : '—'}</strong>
                <span>{accuracyLabel(score)}</span>
              </div>
            )
          })}
        </div>
      )}

      {turningPoint && (
        <button className="review-turning-point" type="button" data-kind={turningPoint.move.kind.toLowerCase()} aria-label={`Biggest missed chance, ${formatReviewedMove(turningPoint.move)}`} aria-describedby="review-turning-point-loss" onClick={() => onInspect(turningPoint.index)}>
          <MoveGradeBadge kind={turningPoint.move.kind} />
          <span><small>Biggest missed chance</small><strong>{formatReviewedMove(turningPoint.move)}</strong><span id="review-turning-point-loss">{colorName(turningPoint.move.color)} lost {turningPoint.move.loss.toFixed(1)} win-chance points</span></span>
          <ArrowUpRight size={18} aria-hidden="true" />
        </button>
      )}

      <div className="review-recap-actions">
        <div className="review-recap-buttons">
          <button type="button" className="button primary" onClick={onStart} disabled={!moments}><Play size={16} /> Start walkthrough</button>
          {retries > 0 && <button type="button" className="button secondary" onClick={onPractice}><Crosshair size={16} /> Retry mistakes</button>}
          {onTrain && <button type="button" className="button secondary" onClick={onTrain}><Target size={16} /> Train this mistake</button>}
        </div>
        {moments > 0 && <p>{moments} {moments === 1 ? 'key position' : 'key positions'}{retries ? ` · ${retries} to retry` : ''}</p>}
      </div>

      {/* Always-visible Chess.com Side-by-Side Move Classification Scorecard */}
      <div className="review-scorecard" aria-label="Move classification breakdown">
        <div className="review-scorecard-head">
          <span>White</span>
          <span>Classification</span>
          <span>Black</span>
        </div>
        {counts.filter(({ w, b, kind }) => w > 0 || b > 0 || ['Brilliant', 'Great', 'Best', 'Inaccuracy', 'Mistake', 'Blunder'].includes(kind)).map(({ kind, w, b }) => (
          <div key={kind} className="review-scorecard-row" data-kind={kind.toLowerCase()}>
            <strong className={w > 0 ? 'has-count' : ''}>{w}</strong>
            <span className="review-scorecard-label"><MoveGradeBadge kind={kind} /><span>{kind}</span></span>
            <strong className={b > 0 ? 'has-count' : ''}>{b}</strong>
          </div>
        ))}
      </div>

      {!!phases.length && (
        <details className="review-counts">
          <summary>Phase accuracy breakdown <ChevronDown size={15} aria-hidden="true" /></summary>
          <table>
            <caption>Stockfish move accuracy by phase</caption>
            <thead><tr><th scope="col">Phase</th><th scope="col">White</th><th scope="col">Black</th></tr></thead>
            <tbody>{phases.map(({ phase, w, b }) => <tr key={phase}><th scope="row">{phase}</th><td>{accuracyLabel(w)}</td><td>{accuracyLabel(b)}</td></tr>)}</tbody>
          </table>
        </details>
      )}
    </section>
  )
}
