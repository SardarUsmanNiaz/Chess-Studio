import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { ArrowRight, ChessRook, ChevronRight, Play } from 'lucide-react'
import {
  exactOutcome, getTablebaseDrop, probeEndgame, probeEndgameLine, tablebaseReviewMoves,
  type EndgameCategory, type EndgameDrop, type EndgameProbe,
} from '../lib/tablebase'
import type { ReviewSide } from '../lib/reviewOverview'
import type { StudyNode } from '../lib/study'
import './endgameTablebase.css'

const source = 'https://lichess.org/@/lichess/blog/7-piece-syzygy-tablebases-are-complete/W3WeMyQA'
const outcomeLabels: Record<EndgameCategory, string> = {
  win: 'Win', draw: 'Draw', loss: 'Loss', unknown: 'Unknown',
  'cursed-win': '50-move draw', 'blessed-loss': '50-move draw',
  'maybe-win': 'Uncertain win', 'maybe-loss': 'Uncertain loss',
  'syzygy-win': 'Uncertain win', 'syzygy-loss': 'Uncertain loss',
}

function heading(category: EndgameCategory, color: string) {
  if (category === 'win') return `${color} can win`
  if (category === 'loss') return `${color} is lost with best play`
  if (category === 'draw') return 'Draw with best play'
  if (exactOutcome(category) === 'draw') return 'Draw under the 50-move rule'
  return 'Exact result unavailable'
}

export function EndgameTablebase({ fen, onLine }: { fen: string; onLine: (moves: string[]) => void }) {
  const title = useId()
  const request = useRef<AbortController | undefined>(undefined)
  const [position, setPosition] = useState<EndgameProbe>()
  const [pending, setPending] = useState<'result' | 'line'>()
  const [error, setError] = useState('')
  const color = fen.split(' ')[1] === 'w' ? 'White' : 'Black'
  const outcome = position && exactOutcome(position.category)
  const canPlay = (outcome === 'win' || outcome === 'loss') && !!position?.moves.length

  useEffect(() => () => request.current?.abort(), [fen])

  async function load(kind: 'result' | 'line') {
    if (request.current) return
    const controller = new AbortController()
    request.current = controller
    setPending(kind)
    setError('')
    try {
      if (kind === 'result') {
        const result = await probeEndgame(fen, controller.signal)
        if (controller.signal.aborted) return
        if (result) setPosition(result)
        else setError('Lichess has no exact result for this position.')
      } else {
        const moves = await probeEndgameLine(fen, controller.signal)
        if (controller.signal.aborted) return
        if (moves.length) onLine(moves)
        else setError('There is no tablebase line for this position.')
      }
    } catch (cause) {
      if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : 'Could not check this endgame.')
    } finally {
      if (request.current === controller && !controller.signal.aborted) {
        request.current = undefined
        setPending(undefined)
      }
    }
  }

  function cancel() {
    request.current?.abort()
    request.current = undefined
    setPending(undefined)
  }

  return (
    <section className="panel tablebase-panel" aria-labelledby={title}>
      <div className="panel-heading">
        <div className="panel-title"><span className="panel-icon"><ChessRook size={18} /></span>
          <div><h2 id={title}>Exact endgame</h2><p>Lichess tablebase</p></div>
        </div>
      </div>
      <div className="tablebase-body">
        {position ? <>
          <strong className="tablebase-result" data-outcome={outcome}>{heading(position.category, color)}</strong>
          <p className="field-hint">{position.moves.length ? 'Results assume best play. Select a move to try it on the board.' : 'This position has no legal moves.'}</p>
          {position.moves.length > 0 && <ul className="tablebase-moves" aria-label={`Moves for ${color}`}>
            {position.moves.map(({ uci, san, category }) => <li key={uci}>
              <button type="button" onClick={() => onLine([uci])} disabled={!!pending}>
                <strong>{san}</strong><span data-outcome={exactOutcome(category)}>{outcomeLabels[category]}</span>
              </button>
            </li>)}
          </ul>}
          {canPlay && <button type="button" className="button secondary" onClick={() => void load('line')} disabled={!!pending}>
            <Play size={15} />{pending === 'line' ? 'Getting tablebase line…' : 'Play tablebase line'}
          </button>}
        </> : <>
          <p className="field-hint">Send this position to Lichess to see whether each move wins, draws or loses.</p>
          <button type="button" className="button secondary" onClick={() => void load('result')} disabled={!!pending}>
            {pending === 'result' ? 'Checking endgame…' : 'Check position'}
          </button>
        </>}
        {pending && <button type="button" className="text-button" onClick={cancel}>Cancel lookup</button>}
        {error && <p className="form-error" role="alert">{error}</p>}
        <a className="tablebase-source" href={source} target="_blank" rel="noreferrer">About tablebase results</a>
      </div>
    </section>
  )
}

type Scan = { done: number; known: number; drops: EndgameDrop[]; running: boolean; error?: string }

export function useTablebaseReview(nodes: StudyNode[], variant?: string) {
  const candidates = useMemo(() => tablebaseReviewMoves(nodes, variant), [nodes, variant])
  const [state, setState] = useState<Scan>()
  const request = useRef<AbortController | undefined>(undefined)

  useEffect(() => () => request.current?.abort(), [candidates])

  async function check() {
    if (request.current || !candidates.length) return
    const controller = new AbortController()
    request.current = controller
    const { signal } = controller
    let next: Scan = { done: 0, known: 0, drops: [], running: true }
    setState(next)
    try {
      for (const move of candidates) {
        if (signal.aborted) return
        const probe = await probeEndgame(move.fen, signal)
        if (signal.aborted) return
        const played = probe?.moves.find(({ uci }) => uci === move.uci)
        const known = probe && played && exactOutcome(probe.category) && exactOutcome(played.category)
        const drop = probe ? getTablebaseDrop(move, probe) : undefined
        next = {
          done: next.done + 1,
          known: next.known + (known ? 1 : 0),
          drops: drop ? [...next.drops, drop] : next.drops,
          running: true,
        }
        setState(next)
        if (next.done < candidates.length) await new Promise((resolve) => window.setTimeout(resolve, 150))
      }
      if (!signal.aborted) setState({ ...next, running: false })
    } catch (cause) {
      if (!signal.aborted) setState({ ...next, running: false, error: cause instanceof Error ? cause.message : 'Could not check these endgames.' })
    } finally {
      if (request.current === controller) request.current = undefined
    }
  }

  function cancel() {
    request.current?.abort()
    request.current = undefined
    setState((previous) => previous && { ...previous, running: false })
  }

  return { total: candidates.length, state, check, cancel }
}

export function ReviewEndgames({ scan, selected, side, onInspect }: {
  scan: ReturnType<typeof useTablebaseReview>
  selected: number
  side: ReviewSide
  onInspect: (index: number) => void
}) {
  const title = useId()
  if (!scan.total) return null
  const state = scan.state
  const drops = state?.drops.filter((drop) => side === 'both' || drop.color === side) ?? []
  const completed = state?.done === scan.total
  return (
    <section className="panel tablebase-panel" aria-labelledby={title}>
      <div className="panel-heading">
        <div className="panel-title"><span className="panel-icon"><ChessRook size={18} /></span>
          <div><h2 id={title}>Tablebase review</h2><p>Exact turning points</p></div>
        </div>
      </div>
      <div className="tablebase-body">
        {!state && <p className="field-hint">Send endgame positions to Lichess to see which moves gave up a win or draw.</p>}
        {state && <p className="field-hint" role="status">
          {state.running ? `Checking position ${Math.min(state.done + 1, scan.total)} of ${scan.total}…`
            : `Exact results for ${state.known} of ${scan.total} endgame ${scan.total === 1 ? 'move' : 'moves'}.`}
        </p>}
        {state?.running && <progress className="tablebase-progress" value={state.done} max={scan.total} aria-label="Endgame check progress" />}
        {completed && !drops.length && !!state?.known && <p className="tablebase-result">No outcome drops found{side === 'both' ? '' : ` for ${side === 'w' ? 'White' : 'Black'}`}.</p>}
        {state?.error && <p className="form-error" role="alert">{state.error}</p>}
        {drops.length > 0 && <ul className="tablebase-drops" aria-label="Exact endgame outcome changes">
          {drops.map(({ index, number, color, san, from, to, best }) => <li key={index}>
            <button type="button" aria-current={selected === index ? 'step' : undefined} onClick={() => onInspect(index)}>
              <strong>{number}{color === 'w' ? '.' : '…'} {san}</strong>
              <span className="tablebase-shift" aria-label={`${outcomeLabels[from]} to ${to}`}>
                <span data-outcome={from}>{outcomeLabels[from]}</span><ArrowRight size={13} aria-hidden="true" /><span data-outcome={to}>{outcomeLabels[to]}</span>
              </span>
              <ChevronRight size={15} aria-hidden="true" />
              {best && <small>{best.san} {from === 'win' ? 'keeps the win' : 'holds the draw'}.</small>}
            </button>
          </li>)}
        </ul>}
        {state?.running ? <button type="button" className="button secondary" onClick={scan.cancel}>Cancel endgame check</button>
          : !completed && <button type="button" className="button secondary" onClick={() => void scan.check()}>{state ? 'Retry endgame check' : 'Check endgame'}</button>}
      </div>
    </section>
  )
}
