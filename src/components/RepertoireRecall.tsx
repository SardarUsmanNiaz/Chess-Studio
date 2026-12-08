import { useEffect, useMemo, useRef, useState } from 'react'
import { Chess } from 'chess.js'
import { BookOpenText, Check, ChevronRight, Lightbulb } from 'lucide-react'
import type { RecallGrade, RecallPosition } from '../lib/repertoireRecall'
import { addMoves, createStudy, type MoveInput } from '../lib/study'
import { StudyBoard } from './Board'

type Feedback = 'missed' | 'hint' | 'correct'

export function RepertoireRecall({ queue, onGrade, onClose }: {
  queue: RecallPosition[]
  onGrade: (id: string, grade: RecallGrade) => void
  onClose: () => void
}) {
  const [index, setIndex] = useState(0)
  const [feedback, setFeedback] = useState<Feedback>()
  const graded = useRef(new Map<string, RecallGrade>())
  const position = queue[index]
  const board = useMemo(() => {
    if (!position) return undefined
    const study = createStudy(position.fen)
    if (feedback !== 'correct') return study.nodes.root
    const played = addMoves(study, 'root', [position.uci])
    return played.study.nodes[played.cursor]
  }, [position, feedback])

  useEffect(() => {
    if (feedback !== 'correct') return
    const timer = window.setTimeout(() => {
      setIndex(index + 1)
      setFeedback(undefined)
    }, 650)
    return () => window.clearTimeout(timer)
  }, [feedback, index])

  if (!position || !board) {
    const solved = [...graded.current.values()].filter((grade) => grade === 'solved').length
    return (
      <section className="panel workshop-recall-finished" aria-label="Opening recall results">
        <span className="large-panel-icon"><Check size={24} /></span>
        <h2>Recall complete</h2>
        <p>{solved} of {queue.length} remembered on the first try. Missed decisions will come back sooner.</p>
        <button type="button" className="button primary" onClick={onClose}>Back to repertoire</button>
      </section>
    )
  }

  function grade(result: RecallGrade) {
    if (graded.current.has(position.id)) return
    graded.current.set(position.id, result)
    onGrade(position.id, result)
  }

  function play(input: MoveInput) {
    if (feedback === 'correct') return
    const move = new Chess(position.fen).move(input)
    if (move.lan === position.uci) {
      grade('solved')
      setFeedback('correct')
    } else {
      grade('again')
      setFeedback('missed')
    }
  }

  const heading = `Move ${position.number} as ${position.color === 'w' ? 'White' : 'Black'}`
  return (
    <div className="workshop-trainer">
      <div className="workshop-training-board">
        <StudyBoard id="opening-recall" label="Opening recall chessboard" node={board} flipped={position.color === 'b'}
          interactive={feedback !== 'correct'} play={play} bestMove={feedback === 'hint' ? position.uci : undefined} />
      </div>
      <section className="panel workshop-training-info" aria-label="Opening recall">
        <div className="panel-heading">
          <div className="panel-title"><span className="panel-icon"><BookOpenText size={18} /></span>
            <div><h2>Opening recall</h2><p title={position.name}>{position.name}</p></div>
          </div>
          <span className="workshop-counter">{index + 1} / {queue.length}</span>
        </div>
        <progress className="workshop-progress" value={index + Number(feedback === 'correct')} max={queue.length} aria-label="Recall positions completed" />
        <div className="workshop-training-feedback" role="status">
          <h3>{heading}</h3>
          <p>{feedback === 'correct' ? 'Correct. Loading your next decision…' : feedback === 'missed' ? 'Try again or show the saved move.'
            : feedback === 'hint' ? `Your saved move is ${position.san}.` : 'Play your saved move for this line.'}</p>
        </div>
        <div className="workshop-actions">
          {feedback === 'hint' ? <button type="button" className="button secondary" onClick={() => { setIndex(index + 1); setFeedback(undefined) }}>
            {index + 1 === queue.length ? 'Finish recall' : 'Next position'} <ChevronRight size={15} />
          </button> : <button type="button" className="button secondary" onClick={() => { grade('again'); setFeedback('hint') }}
            disabled={feedback === 'correct'}><Lightbulb size={16} /> Show saved move</button>}
          <button type="button" className="button quiet" onClick={onClose}>Back to repertoire</button>
        </div>
      </section>
    </div>
  )
}
