import { useEffect, useMemo, useRef, useState } from 'react'
import { ArrowRight, Check, RotateCcw, Timer, Trophy } from 'lucide-react'
import { StudyBoard } from './Board'
import { CHESS960_VARIANT, openPosition } from '../lib/chess960'
import { moveSound } from '../lib/preferences'
import type { PersonalPuzzle } from '../lib/puzzles'
import { addMoves, createStudy, type MoveInput, type Study } from '../lib/study'
import {
  answerSprint, finishSprint, isBetterSprint, isSprintSolution, SPRINT_DURATION_MS, sprintRemaining, sprintScore, startSprint,
  type SprintBest, type SprintRun,
} from '../lib/tacticsSprint'

const clockText = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`

export function TacticsSprint({ puzzles, best, sound, onBest, onOpen, onLibrary }: {
  puzzles: PersonalPuzzle[]
  best?: SprintBest
  sound: boolean
  onBest: (best: SprintBest) => Promise<void>
  onOpen: (study: Study, cursor?: string) => void
  onLibrary: () => void
}) {
  const [run, setRun] = useState<SprintRun>()
  const [seconds, setSeconds] = useState(SPRINT_DURATION_MS / 1000)
  const [saveError, setSaveError] = useState('')
  const sent = useRef<SprintRun | undefined>(undefined)
  const boardRegion = useRef<HTMLElement>(null)
  const runningSince = run && !run.finish ? run.startedAt : undefined
  const puzzle = run && !run.finish ? run.queue[run.answers.length] : undefined
  const board = useMemo(() => puzzle ? createStudy(puzzle.fen, puzzle.chess960 ? { Variant: CHESS960_VARIANT } : {}).nodes.root : undefined, [puzzle])
  const solved = run?.answers.filter((answer) => answer.kind === 'solved').length ?? 0
  const lastAnswer = run?.answers.at(-1)

  useEffect(() => {
    if (runningSince === undefined) return
    boardRegion.current?.focus()
    const deadline = runningSince + SPRINT_DURATION_MS
    function syncTimer() {
      const now = Date.now()
      setSeconds(Math.ceil(Math.max(0, Math.min(SPRINT_DURATION_MS, deadline - now)) / 1000))
      if (now >= deadline) setRun((current) => current && current.startedAt === runningSince ? finishSprint(current, now, 'time') : current)
    }
    syncTimer()
    const tick = window.setInterval(syncTimer, 250)
    document.addEventListener('visibilitychange', syncTimer)
    return () => {
      window.clearInterval(tick)
      document.removeEventListener('visibilitychange', syncTimer)
    }
  }, [runningSince])

  useEffect(() => {
    if (!run?.finish || run.finish.reason === 'stopped' || sent.current === run) return
    const score = sprintScore(run)
    if (!score || !isBetterSprint(score, best)) return
    sent.current = run
    void onBest(score).catch(() => {
      if (sent.current === run) setSaveError('Your personal best could not be saved.')
    })
  }, [run, best, onBest])

  function start() {
    if (!puzzles.length) return
    sent.current = undefined
    setSaveError('')
    setSeconds(SPRINT_DURATION_MS / 1000)
    setRun(startSprint(puzzles, Date.now()))
  }

  function play(input: MoveInput) {
    if (!run || !puzzle) return
    const now = Date.now()
    if (sprintRemaining(run, now) === 0) {
      setRun(finishSprint(run, now, 'time'))
      return
    }
    const move = openPosition(puzzle.fen, puzzle.chess960).move(input)
    setRun((current) => current === run ? answerSprint(run, move, now) : current)
    moveSound(sound, !!move.captured)
  }

  if (run?.finish) return <SprintResults run={run} best={best} saveError={saveError} onRestart={start} onOpen={onOpen} sound={sound} />

  if (run && puzzle && board) return (
    <div className="workspace-grid practice-grid">
      <section className="board-workbench sprint-board" aria-label="Sprint position" tabIndex={-1} ref={boardRegion}>
        <div className="board-topline">
          <div className="turn-status"><span className={`side-dot ${puzzle.color}`} /><strong>{puzzle.color === 'w' ? 'White' : 'Black'} to move</strong></div>
          <span role="timer" aria-label="Time remaining" className="sprint-timer" data-low={seconds <= 20}><Timer size={16} aria-hidden="true" /> {clockText(seconds)}</span>
        </div>
        <StudyBoard id="sprint" label="Tactics sprint chessboard" node={board} flipped={puzzle.color === 'b'} play={play} />
      </section>
      <aside className="analysis-sidebar">
        <section className="panel training-panel" aria-labelledby="sprint-run-heading">
          <div className="panel-heading"><div className="panel-title"><span className="panel-icon"><Timer size={17} /></span><div><h2 id="sprint-run-heading">Find the best move</h2><p>Position {run.answers.length + 1} of {run.queue.length}</p></div></div></div>
          <div className="training-body">
            <SprintStats solved={solved} missed={run.answers.length - solved} best={best} />
            <p className="training-feedback" role="status">
              {lastAnswer?.kind === 'solved' ? `Correct. You found ${lastAnswer.played}.`
                : lastAnswer?.kind === 'missed' ? `${lastAnswer.played} missed the best move.`
                  : lastAnswer?.kind === 'skipped' ? 'Position skipped.' : 'Play one move for each position.'}
            </p>
            <div className="analysis-game-actions sprint-controls">
              <button type="button" className="button secondary" onClick={() => setRun((current) => current === run ? answerSprint(run, undefined, Date.now()) : current)}>Skip puzzle <ArrowRight size={15} /></button>
              <button type="button" className="button quiet" onClick={() => setRun((current) => current === run ? finishSprint(run, Date.now(), 'stopped') : current)}>End sprint</button>
            </div>
          </div>
        </section>
      </aside>
    </div>
  )

  return (
    <section className="panel sprint-intro" aria-labelledby="sprint-title">
      <div className="sprint-intro-main">
        <span className="large-panel-icon"><Timer size={27} /></span>
        <h2 id="sprint-title">Tactics sprint</h2>
        <p>{puzzles.length ? 'Solve as many positions from your own games as you can in three minutes. Each position gets one attempt.' : 'Review a game to add the mistakes and blunders you’ll use in your sprint.'}</p>
        {puzzles.length
          ? <button type="button" className="button primary" onClick={start}>Start sprint <ArrowRight size={17} /></button>
          : <button type="button" className="button secondary" onClick={onLibrary}>Open game library</button>}
      </div>
      <div className="sprint-intro-record">
        <Trophy size={22} aria-hidden="true" />
        <span>Personal best</span>
        <strong>{best ? `${best.solved} solved` : '—'}</strong>
        {best && <small>In {clockText(Math.ceil(best.elapsedMs / 1000))}</small>}
        {puzzles.length > 0 && <small>{puzzles.length} {puzzles.length === 1 ? 'position' : 'positions'} available</small>}
      </div>
    </section>
  )
}

function SprintStats({ solved, missed, best }: { solved: number; missed: number; best?: SprintBest }) {
  return (
    <dl className="sprint-stats">
      <div><dt>Solved</dt><dd>{solved}</dd></div>
      <div><dt>To revisit</dt><dd>{missed}</dd></div>
      <div><dt>Personal best</dt><dd>{best?.solved ?? '—'}</dd></div>
    </dl>
  )
}

function SprintResults({ run, best, sound, saveError, onRestart, onOpen }: {
  run: SprintRun
  best?: SprintBest
  sound: boolean
  saveError: string
  onRestart: () => void
  onOpen: (study: Study, cursor?: string) => void
}) {
  const [retry, setRetry] = useState<{ index: number; feedback?: string; solvedWith?: string; revealed?: boolean }>()
  const retryRegion = useRef<HTMLElement>(null)
  const summaryRegion = useRef<HTMLElement>(null)
  const selected = retry === undefined ? undefined : run.queue[retry.index]
  const root = useMemo(() => selected ? createStudy(selected.fen, selected.chess960 ? { Variant: CHESS960_VARIANT } : {}) : undefined, [selected])
  const board = useMemo(() => {
    if (!root || !selected) return undefined
    if (retry?.solvedWith) {
      const completed = addMoves(root, 'root', [retry.solvedWith])
      return completed.study.nodes[completed.cursor]
    }
    return root.nodes.root
  }, [root, selected, retry?.solvedWith])
  const missed = run.answers.flatMap((answer, index) => answer.kind === 'solved' ? [] : [{ answer, index, puzzle: run.queue[index] }])
  const score = sprintScore(run)
  const duration = clockText(Math.ceil((score?.elapsedMs ?? 0) / 1000))

  useEffect(() => { summaryRegion.current?.focus() }, [])

  useEffect(() => {
    if (selected) retryRegion.current?.focus()
  }, [selected])

  function retryMove(input: MoveInput) {
    if (!selected || !retry || retry.solvedWith || retry.revealed) return
    const move = openPosition(selected.fen, selected.chess960).move(input)
    const solved = isSprintSolution(selected, move)
    setRetry({ ...retry, solvedWith: solved ? move.lan : undefined, feedback: solved ? `Correct. ${move.san} solves the position.` : `${move.san} misses the best move. Try again.` })
    moveSound(sound, !!move.captured)
  }

  return (
    <div className="sprint-result-stack">
      <section className="panel sprint-summary sprint-board" aria-labelledby="sprint-result-heading" tabIndex={-1} ref={summaryRegion}>
        <div className="sprint-summary-heading">
          <div><h2 id="sprint-result-heading">{run.finish?.reason === 'stopped' ? 'Sprint ended early' : 'Sprint complete'}</h2><p>{run.finish?.reason === 'stopped'
            ? 'Finish a round to record a personal best.'
            : run.finish?.reason === 'time' ? 'Time’s up.' : `Elapsed time ${duration}.`}</p></div>
          <button type="button" className="button primary" onClick={onRestart}><RotateCcw size={16} /> New sprint</button>
        </div>
        <SprintStats solved={score?.solved ?? 0} missed={missed.length} best={best} />
        {saveError && <p className="form-error" role="alert">{saveError}</p>}
      </section>
      {missed.length > 0 && <section className="panel training-panel" aria-labelledby="sprint-missed-heading">
        <div className="panel-heading"><h2 id="sprint-missed-heading" className="small-panel-title">Revisit positions</h2></div>
        <div className="sprint-missed-list">
          {missed.map(({ answer, index, puzzle }) => (
            <button type="button" className="sprint-missed-row" key={puzzle.id} aria-pressed={retry?.index === index} onClick={() => setRetry({ index })}>
              <span><strong>Position {index + 1}</strong><small>{answer.kind === 'missed' ? `You tried ${answer.played}` : answer.kind === 'skipped' ? 'Skipped' : 'Time ran out'}</small></span>
              <span>Retry <ArrowRight size={15} aria-hidden="true" /></span>
            </button>
          ))}
        </div>
      </section>}
      {selected && retry && board && root && (
        <div className="workspace-grid practice-grid">
          <section className="board-workbench sprint-board" aria-label="Retry position" tabIndex={-1} ref={retryRegion}>
            <div className="board-topline"><div className="turn-status"><span className={`side-dot ${selected.color}`} /><strong>{selected.color === 'w' ? 'White' : 'Black'} to move</strong></div></div>
            <StudyBoard id="sprint-retry" label="Retry chessboard" node={board} flipped={selected.color === 'b'} play={retryMove}
              bestMove={retry.revealed ? selected.solution[0] : undefined} interactive={!retry.solvedWith && !retry.revealed} />
          </section>
          <aside className="analysis-sidebar">
            <section className="panel training-panel" aria-labelledby="sprint-retry-heading">
              <div className="panel-heading"><h2 id="sprint-retry-heading" className="small-panel-title">Retry position {retry.index + 1}</h2></div>
              <div className="training-body">
                <p className={`training-feedback${retry.solvedWith ? ' good' : ''}`} role="status">
                  {retry.solvedWith && <Check size={16} aria-hidden="true" />}
                  {retry.feedback ?? 'Find the best move at your own pace.'}
                </p>
                <div className="analysis-game-actions sprint-controls">
                  {!retry.solvedWith && !retry.revealed && <button type="button" className="button secondary" onClick={() => {
                    const answer = openPosition(selected.fen, selected.chess960).move(selected.solution[0])
                    setRetry({ ...retry, revealed: true, feedback: `Best move ${answer.san}.` })
                  }}>Show solution</button>}
                  <button type="button" className="button secondary" onClick={() => onOpen(addMoves(root, 'root', selected.solution).study, 'root')}>Study best line</button>
                </div>
              </div>
            </section>
          </aside>
        </div>
      )}
    </div>
  )
}
