import { useEffect, useRef, useState } from 'react'
import type { Square } from 'chess.js'
import { Crosshair, Timer } from 'lucide-react'
import { nextVisionPrompt, type VisionMode } from '../lib/advancedTraining'
import { BoardSurface } from './Board'

const roundSeconds = 30
const duration = 1000 * roundSeconds
const emptyBoard = '8/8/8/8/8/8/8/8 w - - 0 1'
type Round = { endsAt: number; correct: number; missed: number; prompt: ReturnType<typeof nextVisionPrompt>; feedback?: string }

export function BoardVision() {
  const [mode, setMode] = useState<VisionMode>('square')
  const [orientation, setOrientation] = useState<'white' | 'black' | 'mixed'>('white')
  const [coordinates, setCoordinates] = useState(true)
  const [side, setSide] = useState<'white' | 'black'>('white')
  const [round, setRound] = useState<Round>()
  const [remaining, setRemaining] = useState(0)
  const boardRegion = useRef<HTMLElement>(null)
  const endsAt = round?.endsAt
  const active = Boolean(endsAt && remaining > 0)

  useEffect(() => {
    if (!endsAt || !active) return
    boardRegion.current?.focus()
    function update() {
      if (!endsAt) return
      setRemaining(Math.max(0, Math.ceil((endsAt - Date.now()) / 1000)))
    }
    const ticker = window.setInterval(update, 100)
    const deadline = window.setTimeout(update, Math.max(0, endsAt - Date.now()))
    document.addEventListener('visibilitychange', update)
    return () => {
      window.clearInterval(ticker)
      window.clearTimeout(deadline)
      document.removeEventListener('visibilitychange', update)
    }
  }, [endsAt, active])

  function start() {
    setSide(orientation === 'mixed' ? Math.random() < .5 ? 'white' : 'black' : orientation)
    setRemaining(roundSeconds)
    setRound({ endsAt: Date.now() + duration, correct: 0, missed: 0, prompt: nextVisionPrompt(mode, undefined) })
  }

  function answer(square: Square) {
    if (!round || !active) return
    if (Date.now() >= round.endsAt) {
      setRemaining(0)
      return
    }
    const correct = square === round.prompt.square
    const prompt = nextVisionPrompt(mode, round.prompt.square)
    if (orientation === 'mixed') setSide(Math.random() < .5 ? 'white' : 'black')
    setRound((current) => current === round ? {
      endsAt: round.endsAt, correct: round.correct + Number(correct), missed: round.missed + Number(!correct), prompt,
      feedback: correct ? `Correct. ${square}.` : `You chose ${square}. The target was ${round.prompt.square}.`,
    } : current)
  }

  return (
    <div className="workspace-grid practice-grid">
      <section tabIndex={-1} ref={boardRegion} className="board-workbench sprint-board" aria-label="Board vision drill">
        <div className="board-topline"><div className="turn-status"><span className={`side-dot ${side === 'white' ? 'w' : 'b'}`} /><strong>{side === 'white' ? 'White' : 'Black'} perspective</strong></div>
          {active && <span className="sprint-timer" role="timer" aria-label="Vision time remaining"><Timer size={16} aria-hidden="true" /> {remaining}s</span>}
        </div>
        {active && round && <header className="vision-prompt">
          <span>Find the destination square</span>
          <h2 aria-live="polite">{round.prompt.label}</h2>
        </header>}
        <BoardSurface label="Vision chessboard" options={{
          id: 'vision', position: emptyBoard, boardOrientation: side, showNotation: coordinates, allowDragging: false,
          onSquareClick: ({ square }) => answer(square as Square),
        }} />
      </section>
      <aside className="analysis-sidebar">
        <section className="panel training-panel vision-panel" aria-labelledby="vision-heading">
          {active && round ? <>
            <div className="panel-heading"><h2 id="vision-heading" className="small-panel-title">Vision drill</h2></div>
            <div className="training-body">
              <p className="training-feedback" role="status">{round.feedback ?? 'Tap the matching square.'}</p>
              <p className="vision-score"><strong>{round.correct} correct</strong><span>{round.missed} missed</span></p>
              <button type="button" className="button quiet" onClick={() => setRemaining(0)}>End drill</button>
            </div>
          </> : <>
            <div className="panel-heading"><div className="panel-title"><span className="panel-icon"><Crosshair size={18} aria-hidden="true" /></span>
              <div><h2 id="vision-heading">{round ? 'Round complete' : 'Board vision'}</h2><p>{round ? 'Try another setup or run it back.' : 'Find destinations in a 30-second drill.'}</p></div>
            </div></div>
            <div className="training-body">
              {round && <p className="vision-score"><strong>{round.correct} correct</strong><span>{round.missed} missed</span></p>}
              <div className="settings-grid">
                <label className="field"><span>Prompt type</span><select value={mode} onChange={(event) => setMode(event.target.value as VisionMode)}>
                  <option value="square">Coordinates</option><option value="move">Move notation</option><option value="mixed">Both</option>
                </select></label>
                <label className="field"><span>Play as</span><select value={orientation} onChange={(event) => {
                  const next = event.target.value as typeof orientation
                  setOrientation(next)
                  if (next !== 'mixed') setSide(next)
                }}>
                  <option value="white">White</option><option value="black">Black</option><option value="mixed">Alternate at random</option>
                </select></label>
              </div>
              <label className="checkbox-field"><input type="checkbox" checked={coordinates} onChange={(event) => setCoordinates(event.target.checked)} /> Show coordinates</label>
              <button type="button" className="button primary" onClick={start}>{round ? 'Start another drill' : 'Start vision drill'}</button>
            </div>
          </>}
        </section>
      </aside>
    </div>
  )
}
