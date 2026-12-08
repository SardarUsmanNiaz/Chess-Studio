import { Activity, ArrowDown, ArrowUpRight, Cpu } from 'lucide-react'
import type { Color } from 'chess.js'
import type { EngineEvent } from '../engine/service'
import { scoreLabel, variationSan, type EngineLine } from '../engine/uci'
import './live-position-analysis.css'

export function LiveAnalysisLink({ target, best, fen, chess960 }: { target: string; best?: EngineLine; fen: string; chess960?: boolean }) {
  let move = best?.moves[0]
  if (move) {
    try { move = variationSan(fen, [move], chess960)[0].san }
    catch { /* Keep coordinate notation if a cached line cannot be replayed. */ }
  }
  return <button type="button" className="live-analysis-link" aria-controls={target} onClick={() => {
    const panel = document.getElementById(target)
    panel?.scrollIntoView({ block: 'start' })
    panel?.querySelector<HTMLButtonElement>('[role="switch"]')?.focus({ preventScroll: true })
  }}>
    <Cpu size={16} aria-hidden="true" /> <span>Live analysis</span>
    {best && <strong>Best {move} <span>{scoreLabel(best.score)}</span></strong>}
    <ArrowDown size={14} aria-hidden="true" />
  </button>
}

export function LivePositionAnalysis({ id, fen, chess960, engine, human, enabled, assisted, reviewing, terminal, onToggle }: {
  id: string
  fen: string
  chess960?: boolean
  engine: EngineEvent & { retry: () => void }
  human?: Color
  enabled: boolean
  assisted?: boolean
  reviewing: boolean
  terminal?: boolean
  onToggle: () => void
}) {
  const turn = fen.split(' ')[1]
  const best = engine.lines[0]
  const candidates = engine.lines.map((line) => {
    const moves = line.moves.slice(0, 6)
    try { return { ...line, moves: variationSan(fen, moves, chess960).map(({ san }) => san) } }
    catch { return { ...line, moves } }
  })
  const side = turn === 'w' ? 'White' : 'Black'
  const context = reviewing ? `Earlier position · ${side} to move` : turn === human ? 'Your turn' : `${side} to move`
  const working = enabled && (engine.status === 'loading' || engine.status === 'searching')

  return (
    <section id={id} className="live-analysis" aria-labelledby={`${id}-title`} data-enabled={enabled}>
      <header className="live-analysis-header">
        <span className="live-analysis-icon"><Cpu size={21} strokeWidth={1.75} aria-hidden="true" /></span>
        <div><h2 id={`${id}-title`}>Live analysis</h2><p>Stockfish</p></div>
        <button className="live-analysis-switch" type="button" role="switch" aria-label="Live analysis" aria-checked={enabled}
          aria-describedby={!enabled ? `${id}-help` : undefined} onClick={onToggle}>
          {enabled ? 'On' : 'Off'}<span className="switch-track" aria-hidden="true"><span /></span>
        </button>
      </header>
      {!enabled ? <div className="live-analysis-off" id={`${id}-help`}>
        <Activity size={21} aria-hidden="true" /><div><strong>{human ? 'See the best move as you play' : 'Find the best move on this board'}</strong>
          <p>{assisted === false ? 'Turn on Stockfish to see its best move on the board. This marks the game as assisted.' : 'Turn on Stockfish to see the evaluation and an arrow on the board.'}</p></div>
      </div> : terminal ? <div className="live-analysis-off">
        <Activity size={21} aria-hidden="true" /><div><strong>No continuation from this position</strong>
          <p>Go back a move to analyze how the game reached this position.</p></div>
      </div> : <>
        <div className="live-analysis-meta">
          <span>{context}</span>
          <span className={working ? 'live-analysis-working' : undefined}>{best ? `Depth ${best.depth}` : working ? 'Analyzing…' : 'Analysis'}</span>
        </div>
        <div className="live-analysis-best">
          <div role="group" aria-label="Best move">
            <span><ArrowUpRight size={15} aria-hidden="true" /> Best move</span>
            <strong>{candidates[0]?.moves[0] ?? '—'}</strong>
          </div>
          <div><span>White’s evaluation</span><strong>{scoreLabel(best?.score)}</strong></div>
        </div>
        {candidates.length > 0 && <ol className="live-analysis-lines" aria-label="Engine continuations">
          {candidates.map(({ rank, moves, score }) => <li key={rank}>
            <strong>{scoreLabel(score)}</strong><span>{moves.join('  ')}</span>
          </li>)}
        </ol>}
        {engine.status === 'error' && <p className="live-analysis-error" role="alert">{engine.error} <button type="button" className="text-button" onClick={engine.retry}>Retry analysis</button></p>}
        {engine.status === 'complete' && !best && <p className="live-analysis-error">Stockfish found no continuation from this position.</p>}
      </>}
    </section>
  )
}
