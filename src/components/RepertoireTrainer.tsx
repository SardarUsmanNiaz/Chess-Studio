import { useEffect, useRef, useState } from 'react'
import { Chess } from 'chess.js'
import { BookOpenText, Check, Lightbulb, RotateCcw } from 'lucide-react'
import type { RepertoireLine } from '../lib/openings'
import { recallPositionId, type RecallGrade } from '../lib/repertoireRecall'
import type { MoveInput, StudyNode } from '../lib/study'
import { StudyBoard } from './Board'

export function RepertoireTrainer({ line, path, onClose, onGrade }: {
  line: RepertoireLine
  path: StudyNode[]
  onClose: () => void
  onGrade: (id: string, grade: RecallGrade) => void
}) {
  const [step, setStep] = useState(0)
  const [showHint, setShowHint] = useState(false)
  const [feedback, setFeedback] = useState<'correct' | 'incorrect'>()
  const [mistakes, setMistakes] = useState(0)
  const graded = useRef(new Set<string>())
  const node = path[step]
  const expected = path[step + 1]
  const waiting = expected && expected.color !== line.color
  const side = line.color === 'w' ? 'White' : 'Black'
  const yourMoves = path.filter((position) => position.color === line.color).length
  const played = path.slice(0, step + 1).filter((position) => position.color === line.color).length

  useEffect(() => {
    if (!waiting) return
    const timer = window.setTimeout(() => setStep(step + 1), 430)
    return () => window.clearTimeout(timer)
  }, [step, waiting])

  function play(move: MoveInput) {
    if (!expected || waiting) return
    const chess = new Chess(node.fen)
    if (`${node.id}/${chess.move(move).lan}` !== expected.id) {
      grade('again')
      setFeedback('incorrect')
      setMistakes((count) => count + 1)
      return
    }
    grade('solved')
    setFeedback('correct')
    setShowHint(false)
    setStep(step + 1)
  }

  function grade(result: RecallGrade) {
    if (!expected || waiting) return
    const id = recallPositionId(node.fen, expected.id.split('/').at(-1)!)
    if (graded.current.has(id)) return
    graded.current.add(id)
    onGrade(id, result)
  }

  function restart() {
    setStep(0)
    setFeedback(undefined)
    setShowHint(false)
    setMistakes(0)
    graded.current.clear()
  }

  const message = !expected ? 'Line completed' : waiting ? 'Playing the reply…' : `Your move as ${side}`
  return (
    <div className="workshop-trainer">
      <div className="workshop-training-board">
        <StudyBoard id="repertoire" label="Repertoire chessboard" interactive={!!expected && !waiting} node={node} flipped={line.color === 'b'} play={play} bestMove={showHint && expected?.from && expected.to ? `${expected.from}${expected.to}` : undefined} />
      </div>
      <section className="panel workshop-training-info" aria-label="Recall progress">
        <div className="panel-heading">
          <div className="panel-title"><div className="panel-icon"><BookOpenText size={18} /></div><div><h2>{line.name}</h2><p>Practice as {side}</p></div></div>
          <span className="workshop-counter">{played} / {yourMoves}</span>
        </div>
        <progress className="workshop-progress" value={played} max={yourMoves || 1} aria-label="Your moves completed" />
        <div className="workshop-training-feedback" role="status">
          <h3>{!expected && <Check size={18} />}{message}</h3>
          <p>{!expected ? (mistakes ? `${mistakes} ${mistakes === 1 ? 'retry' : 'retries'} this round.` : 'You remembered every move.') : showHint ? `The saved move is ${expected.san}.` : feedback === 'incorrect' ? 'That move leaves your repertoire. Try again.' : feedback === 'correct' ? 'Correct. Follow your saved line.' : 'Play the move you saved for this position.'}</p>
        </div>
        <div className="workshop-actions">
          {expected && !waiting && <button type="button" className="button primary" onClick={() => { grade('again'); setShowHint(true) }} disabled={showHint}><Lightbulb size={16} /> Show hint</button>}
          <button type="button" className="button secondary" onClick={restart}><RotateCcw size={16} /> Restart</button>
          <button type="button" className="button quiet" onClick={onClose}>Back to lines</button>
        </div>
      </section>
    </div>
  )
}
