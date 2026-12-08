import { Crosshair, Cpu, Play, Settings2 } from 'lucide-react'
import type { EngineEvent, EngineSettings } from '../engine/service'
import { scoreLabel, variationSan, type EngineLine, type Score } from '../engine/uci'
import { winPercent } from '../lib/review'

export function EvalBar({ score, flipped }: { score?: Score; flipped: boolean }) {
  const blackMate = score?.kind === 'mate' && (score.value < 0 || Object.is(score.value, -0))
  const whiteShare = !score ? 50 : score.kind === 'mate' ? (blackMate ? 4 : 96) : 50 + 46 * Math.tanh(score.value / 420)
  const favored = (score?.value ?? 0) >= 0 && !blackMate ? 'white' : 'black'
  const whiteAtTop = flipped
  const whitePosition = whiteAtTop ? 'top' : 'bottom'
  const scorePosition = (favored === 'white') === whiteAtTop ? 'top' : 'bottom'
  return (
    <div className="eval-bar" role="img" aria-label={score ? `Evaluation ${scoreLabel(score)}, White’s perspective` : 'No engine evaluation'}>
      <div className={`eval-white align-${whitePosition}`} style={{ height: `${whiteShare}%` }} />
      <div className="eval-center" />
      {score && <span className={`eval-value align-${scorePosition} on-${favored}`}>{scoreLabel(score)}</span>}
    </div>
  )
}

function advantage(score?: Score) {
  if (!score) return ''
  if (score.kind === 'mate') {
    const color = score.value < 0 || Object.is(score.value, -0) ? 'Black' : 'White'
    return score.value === 0 ? `${color} wins by checkmate` : `${color} mates in ${Math.abs(score.value)}`
  }
  if (Math.abs(score.value) <= 20) return 'Balanced position'
  return score.value > 0 ? 'White has the edge' : 'Black has the edge'
}

function notation(fen: string, line: EngineLine, chess960?: boolean) {
  try {
    return variationSan(fen, line.moves, chess960).map((move, index) => {
      const prefix = move.color === 'w' ? `${move.number}. ` : index === 0 ? `${move.number}… ` : ''
      return `${prefix}${move.san}`
    }).join(' ')
  } catch {
    return line.moves.join(' ')
  }
}

export function EnginePanel({
  fen, chess960, settings, engine, enabled, terminal, evaluation, onToggle, onSettings, onLine, onPreview,
  bestArrow, onBestArrowChange, showEvaluation, onEvaluationChange, showThreats, onThreatsChange, threatText, threatReady,
  showHeatmap = false, onHeatmapChange,
}: {
  fen: string
  chess960?: boolean
  settings: EngineSettings
  engine: EngineEvent & { retry: () => void }
  enabled: boolean
  terminal?: string
  evaluation?: Score
  onToggle: () => void
  onSettings: () => void
  onLine: (moves: string[]) => void
  onPreview: (move?: string) => void
  bestArrow: boolean
  onBestArrowChange: (enabled: boolean) => void
  showEvaluation: boolean
  onEvaluationChange: (enabled: boolean) => void
  showThreats: boolean
  onThreatsChange: (enabled: boolean) => void
  threatText: string
  threatReady: boolean
  showHeatmap?: boolean
  onHeatmapChange?: (enabled: boolean) => void
}) {
  const { lines, status } = engine
  const depth = lines[0]?.depth
  const statusText = terminal ? 'Game over' : !enabled ? 'Paused' : status === 'error' ? 'Engine error'
    : status === 'complete' ? 'Complete' : status === 'searching' ? 'Analyzing' : 'Starting'
  const isWorking = enabled && !terminal && (status === 'loading' || status === 'searching')
  const winChance = evaluation ? Math.round(winPercent(evaluation, 'w')) : undefined
  const winBadge = winChance === undefined ? undefined
    : winChance >= 52 ? `White ${winChance}%`
    : winChance <= 48 ? `Black ${100 - winChance}%`
    : 'Equal 50%'

  return (
    <section className="panel engine-panel" aria-labelledby="engine-title">
      <div className="panel-heading">
        <div className="panel-title">
          <div className="panel-icon"><Cpu size={18} /></div>
          <div><h2 id="engine-title">Engine analysis</h2><p>Stockfish 18 {settings.build === 'lite' ? 'Lite' : 'Full'}</p></div>
        </div>
        <div className="engine-controls">
          <button type="button" className="engine-switch" role="switch" aria-checked={enabled} aria-label="Stockfish engine" onClick={onToggle}>
            <span className="switch-track" aria-hidden="true"><span /></span>
          </button>
          <button type="button" className="icon-button" title="Engine settings" aria-label="Engine settings" onClick={onSettings}><Settings2 size={18} /></button>
        </div>
      </div>

      <div className="eval-summary">
        <div>
          <div className="eval-number-row">
            <div className="eval-number" data-testid="evaluation">{scoreLabel(evaluation)}</div>
            {winBadge && <span className="eval-win-badge" title="Estimated winning chances">{winBadge}</span>}
          </div>
          <div className="eval-description">{terminal || advantage(evaluation) || (enabled ? 'White’s perspective' : 'Engine paused')}</div>
        </div>
        <div className="eval-state">
          <span><i className={isWorking ? 'working' : enabled && status === 'complete' && !terminal ? 'complete' : ''} />{statusText}</span>
          {enabled && !terminal && <span className="depth-label">Depth {depth ?? '—'}{settings.limit === 'depth' && ` / ${settings.depth}`}</span>}
        </div>
      </div>

      <div className="engine-lines">
        <div className="line-heading"><h3>Candidate lines</h3><span>{settings.lines} {settings.lines === 1 ? 'line' : 'lines'}</span></div>
        {enabled && !terminal && lines.length > 0 ? (
          <div className="line-list">
            {lines.map((line) => (
              <button
                type="button" key={line.rank} className="engine-line" data-testid="engine-line" onClick={() => onLine(line.moves)}
                onPointerEnter={() => onPreview(line.moves[0])} onPointerLeave={() => onPreview()}
                onFocus={(event) => { if (event.currentTarget.matches(':focus-visible')) onPreview(line.moves[0]) }} onBlur={() => onPreview()}
                title={`Play line, depth ${line.depth} · ${notation(fen, line, chess960)}`}
              >
                <span className={`line-score ${line.rank === 1 ? 'top-line' : ''}`}>{scoreLabel(line.score)}</span>
                <span className="line-notation">{notation(fen, line, chess960)}</span>
                <Play size={14} aria-hidden="true" className="line-action" />
              </button>
            ))}
          </div>
        ) : (
          <div className="lines-empty">
            {terminal ? 'There are no further lines to analyze.' : !enabled ? 'Turn on Stockfish to see candidate moves.' : status === 'error' ? (
              <><p>{engine.error}</p><button type="button" className="text-button" onClick={engine.retry}>Retry engine</button></>
            ) : 'Stockfish is looking for the strongest moves.'}
          </div>
        )}
      </div>
      <div className="engine-footer" role="group" aria-label="Board overlays">
        <label className="checkbox-label"><input type="checkbox" checked={showEvaluation} onChange={(event) => onEvaluationChange(event.target.checked)} /><span>Evaluation bar</span></label>
        <label className="checkbox-label"><input type="checkbox" checked={bestArrow} onChange={(event) => onBestArrowChange(event.target.checked)} /><span>Best move arrow</span></label>
        <label className="checkbox-label"><input type="checkbox" checked={showThreats} onChange={(event) => onThreatsChange(event.target.checked)} /><span>Opponent threats</span></label>
        {onHeatmapChange && <label className="checkbox-label"><input type="checkbox" checked={showHeatmap} onChange={(event) => onHeatmapChange(event.target.checked)} /><span>Square control</span></label>}
      </div>
      {showThreats && <div className="engine-threat" data-threat={threatReady || undefined} aria-live="polite">
        <Crosshair size={16} aria-hidden="true" /> <span>{threatText}</span>
      </div>}
    </section>
  )
}
