import { useEffect, useMemo, useRef, useState } from 'react'
import { ArrowRight, Calendar, Check, Lightbulb, RotateCcw, Sparkles, X } from 'lucide-react'
import { usePuzzleLibrary, type CuratedPuzzle } from '../data/puzzles'
import { playChessSound } from '../lib/audio'
import { openPosition } from '../lib/chess960'
import { moveSound } from '../lib/preferences'
import { dailyPuzzleForDate } from '../lib/ratedPuzzles'
import { addMoves, createStudy, type MoveInput } from '../lib/study'
import { StudyBoard } from './Board'

export function DailyPuzzleWidget({ solvedToday, sound, onSolved, onOpenFull }: {
  solvedToday: boolean
  sound: boolean
  onSolved: (puzzle: CuratedPuzzle, clean: boolean) => Promise<void>
  onOpenFull: () => void
}) {
  const { puzzles } = usePuzzleLibrary()
  const puzzle = useMemo(() => dailyPuzzleForDate(puzzles), [puzzles])
  const [step, setStep] = useState(0)
  const [status, setStatus] = useState<'playing' | 'replying' | 'solved'>('playing')
  const [missed, setMissed] = useState(false)
  const [wrongSan, setWrongSan] = useState<string>()
  const [showHint, setShowHint] = useState(false)
  const timerRef = useRef<number | undefined>(undefined)

  useEffect(() => () => { if (timerRef.current) window.clearTimeout(timerRef.current) }, [])

  const boardState = useMemo(() => {
    if (puzzle.preFen && puzzle.setupMove) {
      try {
        const pre = createStudy(puzzle.preFen)
        const next = addMoves(pre, 'root', [puzzle.setupMove, ...puzzle.moves.slice(0, step)])
        return next.study.nodes[next.cursor]
      } catch { /* fall through */ }
    }
    const base = createStudy(puzzle.fen)
    const played = puzzle.moves.slice(0, step)
    if (!played.length) return base.nodes.root
    const next = addMoves(base, 'root', [...played])
    return next.study.nodes[next.cursor]
  }, [puzzle, step])

  const solverColor = puzzle.fen.split(' ')[1] === 'b' ? 'b' : 'w'
  const expected = puzzle.moves[step]

  function reset() {
    if (timerRef.current) window.clearTimeout(timerRef.current)
    setStep(0)
    setStatus('playing')
    setMissed(false)
    setWrongSan(undefined)
    setShowHint(false)
  }

  function play(input: MoveInput) {
    if (status !== 'playing' || !expected) return
    const chess = openPosition(boardState.fen)
    const move = chess.move(input)
    const isMate = chess.isCheckmate()
    if (move.lan === expected || (isMate && step === puzzle.moves.length - 1)) {
      moveSound(sound, { san: move.san })
      setWrongSan(undefined)
      const nextStep = step + 1
      if (nextStep >= puzzle.moves.length) {
        setStep(nextStep)
        setStatus('solved')
        playChessSound(sound, 'brilliant')
        void onSolved(puzzle, !missed).catch(() => {})
        return
      }
      setStep(nextStep)
      setStatus('replying')
      timerRef.current = window.setTimeout(() => {
        setStep(nextStep + 1)
        setStatus('playing')
      }, 360)
    } else {
      playChessSound(sound, 'wrong')
      setMissed(true)
      setWrongSan(move.san)
    }
  }

  return (
    <section className="panel home-daily-widget" aria-labelledby="home-daily-heading">
      <div className="home-daily-head">
        <div className="home-daily-title">
          <span className="home-bento-icon" data-tint="gold"><Calendar size={18} aria-hidden="true" /></span>
          <div>
            <h2 id="home-daily-heading">Daily puzzle{solvedToday || status === 'solved' ? ' · Solved' : ''}</h2>
            <p>{puzzle.title} · Rated {puzzle.rating}</p>
          </div>
        </div>
        <span className="home-daily-side">{solverColor === 'w' ? 'White to move' : 'Black to move'}</span>
      </div>

      <div className="home-daily-board-wrap">
        <StudyBoard
          id="home-daily"
          label="Daily puzzle chessboard"
          node={boardState}
          flipped={solverColor === 'b'}
          interactive={status === 'playing'}
          bestMove={showHint && status === 'playing' ? expected : undefined}
          play={play}
        />
      </div>

      <div className="home-daily-foot">
        {status === 'solved' ? (
          <p className="home-daily-status good" role="status"><Sparkles size={15} /> Solved! {puzzle.themes.join(' · ')}</p>
        ) : wrongSan ? (
          <p className="home-daily-status try" role="status"><X size={15} /> {wrongSan} isn’t the tactic — try again!</p>
        ) : showHint ? (
          <p className="home-daily-status" role="status"><Lightbulb size={15} /> {puzzle.hint}</p>
        ) : (
          <p className="home-daily-status">Drag or click pieces right here to solve today’s tactic.</p>
        )}

        <div className="home-daily-actions">
          {status === 'playing' ? (
            <button type="button" className="button secondary" onClick={() => setShowHint(true)}>
              <Lightbulb size={14} /> Hint
            </button>
          ) : (
            <button type="button" className="button secondary" onClick={reset}>
              <RotateCcw size={14} /> Replay
            </button>
          )}
          <button type="button" className="button primary" onClick={onOpenFull}>
            {status === 'solved' ? <><Check size={15} /> More puzzles</> : <>Daily puzzle <ArrowRight size={15} /></>}
          </button>
        </div>
      </div>
    </section>
  )
}
