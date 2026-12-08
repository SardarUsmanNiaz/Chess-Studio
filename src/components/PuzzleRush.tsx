import { useEffect, useMemo, useRef, useState } from 'react'
import { ArrowRight, Check, Flame, Heart, RotateCcw, Timer, Trophy, X } from 'lucide-react'
import { usePuzzleLibrary } from '../data/puzzles'
import { playChessSound } from '../lib/audio'
import { openPosition } from '../lib/chess960'
import { moveSound } from '../lib/preferences'
import { RUSH_MODES, startRushRun, type RushBest, type RushMode, type RushRun } from '../lib/ratedPuzzles'
import { addMoves, createStudy, type MoveInput, type Study } from '../lib/study'
import { StudyBoard } from './Board'

const clockText = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`

export function PuzzleRush({ bests, sound, onSaveBest, onOpenAnalysis }: {
  bests: readonly RushBest[]
  sound: boolean
  onSaveBest: (mode: RushMode, solved: number, elapsedMs: number) => Promise<void>
  onOpenAnalysis: (study: Study, cursor?: string) => void
}) {
  const { puzzles } = usePuzzleLibrary()
  const [selectedMode, setSelectedMode] = useState<RushMode>('3m')
  const [run, setRun] = useState<RushRun>()
  const [step, setStep] = useState(0)
  const [replying, setReplying] = useState(false)
  const [seconds, setSeconds] = useState(180)
  const replyTimer = useRef<number | undefined>(undefined)
  const savedRef = useRef<RushRun | undefined>(undefined)

  useEffect(() => () => { if (replyTimer.current) window.clearTimeout(replyTimer.current) }, [])

  const bestByMode = useMemo(() => new Map(bests.map((b) => [b.id, b])), [bests])
  const puzzle = run && !run.finished ? run.queue[run.index] : undefined

  const boardState = useMemo(() => {
    if (!puzzle) return undefined
    if (puzzle.preFen && puzzle.setupMove) {
      try {
        const pre = createStudy(puzzle.preFen)
        const next = addMoves(pre, 'root', [puzzle.setupMove, ...puzzle.moves.slice(0, step)])
        return { study: next.study, node: next.study.nodes[next.cursor] }
      } catch { /* fall through */ }
    }
    const base = createStudy(puzzle.fen)
    const moves = puzzle.moves.slice(0, step)
    if (!moves.length) return { study: base, node: base.nodes.root }
    const next = addMoves(base, 'root', [...moves])
    return { study: next.study, node: next.study.nodes[next.cursor] }
  }, [puzzle, step])

  useEffect(() => {
    if (!run || run.finished) return
    const duration = RUSH_MODES[run.mode].durationMs
    if (!duration) return
    const deadline = run.startedAt + duration
    function sync() {
      const now = Date.now()
      const left = Math.ceil(Math.max(0, deadline - now) / 1000)
      setSeconds(left)
      if (now >= deadline) {
        playChessSound(sound, 'gameEnd')
        setRun((current) => current && !current.finished ? { ...current, finished: { at: now, reason: 'time' } } : current)
      }
    }
    sync()
    const timer = window.setInterval(sync, 250)
    return () => window.clearInterval(timer)
  }, [run?.startedAt, run?.mode, run?.finished, sound])

  useEffect(() => {
    if (!run?.finished || run.finished.reason === 'stopped' || savedRef.current === run) return
    savedRef.current = run
    const solved = run.answers.filter((a) => a.correct).length
    const elapsed = Math.max(0, run.finished.at - run.startedAt)
    if (solved > 0) void onSaveBest(run.mode, solved, elapsed).catch(() => {})
  }, [run, onSaveBest])

  function start(mode: RushMode = selectedMode) {
    if (replyTimer.current) window.clearTimeout(replyTimer.current)
    savedRef.current = undefined
    setSelectedMode(mode)
    setStep(0)
    setReplying(false)
    const duration = RUSH_MODES[mode].durationMs
    setSeconds(duration ? duration / 1000 : 0)
    setRun(startRushRun(puzzles, mode, Date.now()))
    playChessSound(sound, 'gameStart')
  }

  function advance(correct: boolean) {
    if (!run || !puzzle) return
    const now = Date.now()
    const strikes = run.strikes + (correct ? 0 : 1)
    const answers = [...run.answers, { puzzle, correct }]
    const nextIndex = run.index + 1
    const maxStrikes = RUSH_MODES[run.mode].maxStrikes
    const finished = strikes >= maxStrikes
      ? { at: now, reason: 'strikes' as const }
      : nextIndex >= run.queue.length
        ? { at: now, reason: 'completed' as const }
        : undefined
    if (finished) playChessSound(sound, 'gameEnd')
    setStep(0)
    setReplying(false)
    setRun({ ...run, answers, strikes, index: nextIndex, finished })
  }

  function play(input: MoveInput) {
    if (!run || !puzzle || !boardState || replying || run.finished) return
    const expected = puzzle.moves[step]
    const chess = openPosition(boardState.node.fen)
    const move = chess.move(input)
    const isMate = chess.isCheckmate()
    if (move.lan === expected || (isMate && step === puzzle.moves.length - 1)) {
      moveSound(sound, { san: move.san })
      const nextStep = step + 1
      if (nextStep >= puzzle.moves.length) {
        playChessSound(sound, 'correct')
        advance(true)
        return
      }
      setStep(nextStep)
      setReplying(true)
      replyTimer.current = window.setTimeout(() => {
        setStep(nextStep + 1)
        setReplying(false)
      }, 260)
    } else {
      playChessSound(sound, 'wrong')
      advance(false)
    }
  }

  if (run?.finished) {
    const solved = run.answers.filter((a) => a.correct).length
    const modeInfo = RUSH_MODES[run.mode]
    const best = bestByMode.get(run.mode)
    return (
      <section className="panel rush-summary" aria-label="Puzzle Rush complete">
        <div className="rush-summary-head">
          <span className="large-panel-icon"><Trophy size={28} /></span>
          <div>
            <h2>Puzzle Rush complete · {modeInfo.label}</h2>
            <p>
              {run.finished.reason === 'strikes' ? 'Three strikes reached.' : run.finished.reason === 'time' ? 'Time is up!' : run.finished.reason === 'completed' ? 'You cleared the entire set!' : 'Run ended early.'}
            </p>
          </div>
          <div className="rush-final-score">
            <strong>{solved}</strong>
            <small>Solved{best ? ` · Best ${Math.max(best.solved, solved)}` : ''}</small>
          </div>
        </div>
        <div className="rush-strip" aria-label="Puzzle results">
          {run.answers.map((item, idx) => (
            <button key={`${item.puzzle.id}-${idx}`} type="button" className="rush-chip" data-correct={item.correct}
              title={`${item.puzzle.title} (${item.puzzle.rating}) — Click to analyze`}
              onClick={() => onOpenAnalysis(createStudy(item.puzzle.fen))}>
              {item.correct ? <Check size={13} /> : <X size={13} />} {item.puzzle.rating}
            </button>
          ))}
        </div>
        <div className="analysis-game-actions">
          <button type="button" className="button primary" onClick={() => start(run.mode)}><RotateCcw size={15} /> Play again</button>
          <button type="button" className="button secondary" onClick={() => setRun(undefined)}>Change mode</button>
        </div>
      </section>
    )
  }

  if (run && puzzle && boardState) {
    const solved = run.answers.filter((a) => a.correct).length
    const maxStrikes = RUSH_MODES[run.mode].maxStrikes
    const color = puzzle.fen.split(' ')[1] === 'b' ? 'b' : 'w'
    return (
      <div className="workspace-grid practice-grid">
        <section className="board-workbench sprint-board" aria-label="Puzzle Rush board">
          <div className="board-topline">
            <div className="turn-status">
              <span className={`side-dot ${color}`} />
              <strong>{color === 'w' ? 'White' : 'Black'} to move</strong>
              <span className="rated-step-pill">Rated {puzzle.rating}</span>
            </div>
            {RUSH_MODES[run.mode].durationMs !== null && (
              <span role="timer" aria-label="Rush time remaining" className="sprint-timer" data-low={seconds <= 20}>
                <Timer size={16} aria-hidden="true" /> {clockText(seconds)}
              </span>
            )}
          </div>
          <StudyBoard id="rush" label="Puzzle Rush chessboard" node={boardState.node} flipped={color === 'b'} interactive={!replying} play={play} />
        </section>

        <aside className="analysis-sidebar">
          <section className="panel training-panel" aria-labelledby="rush-live-heading">
            <div className="panel-heading">
              <div className="panel-title">
                <span className="panel-icon"><Flame size={17} /></span>
                <div>
                  <h2 id="rush-live-heading">Puzzle Rush · {RUSH_MODES[run.mode].label}</h2>
                  <p>Escalating multi-move tactics</p>
                </div>
              </div>
            </div>
            <div className="training-body">
              <div className="rush-live-score">
                <div><small>Score</small><strong>{solved}</strong></div>
                <div className="rush-strikes" aria-label={`${maxStrikes - run.strikes} lives remaining`}>
                  {Array.from({ length: maxStrikes }, (_, i) => (
                    <span key={i} className="rush-life" data-lost={i < run.strikes}>
                      {i < run.strikes ? <X size={15} /> : <Heart size={15} fill="currentColor" />}
                    </span>
                  ))}
                </div>
              </div>
              {run.answers.length > 0 && (
                <div className="rush-strip">
                  {run.answers.slice(-12).map((item, idx) => (
                    <span key={idx} className="rush-chip" data-correct={item.correct}>
                      {item.correct ? <Check size={12} /> : <X size={12} />}
                    </span>
                  ))}
                </div>
              )}
              <button type="button" className="button quiet" onClick={() => setRun((c) => c ? { ...c, finished: { at: Date.now(), reason: 'stopped' } } : c)}>
                End run
              </button>
            </div>
          </section>
        </aside>
      </div>
    )
  }

  return (
    <section className="panel rush-intro" aria-labelledby="rush-intro-title">
      <div className="rush-intro-head">
        <span className="large-panel-icon"><Flame size={27} /></span>
        <div>
          <h2 id="rush-intro-title">Puzzle Rush</h2>
          <p>Race through escalating multi-move tactics from 600 to 2000+. Three strikes and you’re out.</p>
        </div>
      </div>
      <div className="rush-mode-cards">
        {(['3m', '5m', 'survival'] as const).map((mode) => {
          const info = RUSH_MODES[mode]
          const best = bestByMode.get(mode)
          return (
            <button key={mode} type="button" className="rush-mode-card" data-selected={selectedMode === mode} onClick={() => setSelectedMode(mode)}>
              <strong>{info.label}</strong>
              <p>{info.description}</p>
              <small>{best ? `Best: ${best.solved} solved` : 'No record yet'}</small>
            </button>
          )
        })}
      </div>
      <div className="analysis-game-actions">
        <button type="button" className="button primary" onClick={() => start(selectedMode)}>
          Start {RUSH_MODES[selectedMode].label} Rush <ArrowRight size={17} />
        </button>
      </div>
    </section>
  )
}
