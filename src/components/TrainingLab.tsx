import { useEffect, useMemo, useRef, useState } from 'react'
import { ArrowLeft, ArrowRight, Brain, Check, ChevronRight, Crosshair, RotateCcw, Shield } from 'lucide-react'
import { analyzePosition } from '../engine/runtime'
import { defaultSettings } from '../engine/service'
import type { EngineLine } from '../engine/uci'
import { verifiedOutcome, type TrainingPosition } from '../lib/advancedTraining'
import { CHESS960_VARIANT, openPosition } from '../lib/chess960'
import type { LibraryGame } from '../lib/library'
import { moveSound } from '../lib/preferences'
import { formatReviewedMove, type ReviewedPly } from '../lib/review'
import { addMoves, createStudy, type MoveInput, type Study } from '../lib/study'
import { StudyBoard } from './Board'

const settings = { ...defaultSettings, depth: 14, lines: 1 }
type Attempt = { moves: string[]; guide: string[]; decisions: number; solved?: boolean; revealed?: string; missed?: boolean }
type Verdict = { accepted: boolean; line: string[] }
type MistakeGrade = 'again' | 'solved'
type ExerciseNavigation = {
  kind: 'lab'
  index: number
  total: number
  onNext: () => void
  onOpen: (study: Study, cursor?: string) => void
  onReview: (game: LibraryGame) => void
  onLibrary: () => void
} | {
  kind: 'mistake'
  playedMove: string
  onResult: (grade: MistakeGrade) => Promise<void>
  onReturn: () => void
}

function lineSan(fen: string, moves: readonly string[], chess960?: boolean) {
  const board = openPosition(fen, chess960)
  const notation: string[] = []
  for (const coordinate of moves) {
    const number = board.moveNumber()
    const { color, san } = board.move(coordinate)
    if (color === 'w' || !notation.length) notation.push(`${number}${color === 'w' ? '.' : '…'}`)
    notation.push(san)
  }
  return notation.join(' ')
}

async function checkMove(
  fen: string, attempt: Attempt, position: TrainingPosition, defensive: boolean, input: string, signal: AbortSignal, guided: boolean,
): Promise<Verdict> {
  if (input === attempt.guide[0]) return { accepted: true, line: attempt.guide }
  const original = !attempt.moves.length
  const cached = original ? position.alternatives?.find((line) => line.moves[0] === input) : undefined
  if (cached && position.score) {
    return { accepted: verifiedOutcome(position.score, cached.score, position.color, defensive), line: cached.moves }
  }

  const chess960 = position.chess960
  const after = openPosition(fen, chess960)
  const move = after.move(input)
  if (move.san.endsWith('#')) return { accepted: true, line: [input] }
  const best = (await analyzePosition(fen, settings, { signal, chess960 }))[0]
  if (!best) throw new Error('Stockfish did not return a line. Try checking the move again.')
  const goal = original && position.score && (guided || position.score.kind === 'mate') ? position.score : best.score
  if (best.moves[0] === input) {
    return { accepted: verifiedOutcome(goal, best.score, position.color, defensive), line: best.moves }
  }

  let candidate: EngineLine | undefined
  if (after.isDraw()) candidate = { rank: 1, depth: settings.depth, score: { kind: 'cp', value: 0 }, moves: [input] }
  else candidate = (await analyzePosition(fen, settings, { signal, chess960, searchMoves: [input] }))[0]
  if (!candidate) throw new Error('Stockfish could not evaluate that move. Try checking it again.')
  return {
    accepted: verifiedOutcome(goal, candidate.score, position.color, defensive),
    line: candidate.moves,
  }
}

export function TrainingLab({ exercises, defensive, sound, onOpen, onReview, onLibrary }: {
  exercises: TrainingPosition[]
  defensive: boolean
  sound: boolean
  onOpen: (study: Study, cursor?: string) => void
  onReview: (game: LibraryGame) => void
  onLibrary: () => void
}) {
  const [selected, setSelected] = useState('')
  const visit = exercises.findIndex((position) => position.id === selected)
  const index = visit < 0 ? 0 : visit
  const position = exercises[index]
  return <TrainingExercise key={position.id} position={position} defensive={defensive} sound={sound}
    navigation={{ kind: 'lab', index, total: exercises.length, onNext: () => setSelected(exercises[(index + 1) % exercises.length].id), onOpen, onReview, onLibrary }} />
}

export function MistakeExercise({ move, sound, onResult, onReturn }: {
  move: ReviewedPly
  sound: boolean
  onResult: (grade: MistakeGrade) => Promise<void>
  onReturn: () => void
}) {
  const position: TrainingPosition = {
    id: move.nodeId, fen: move.beforeFen, color: move.color, goal: `Before ${formatReviewedMove(move)}`,
    line: move.best, score: move.bestScore, alternatives: move.alternatives, chess960: move.chess960,
  }
  return <TrainingExercise key={move.nodeId} position={position} defensive={false} sound={sound} navigation={{ kind: 'mistake', playedMove: move.playedMove, onResult, onReturn }} />
}

function TrainingExercise({ position, defensive, sound, navigation }: {
  position: TrainingPosition
  defensive: boolean
  sound: boolean
  navigation: ExerciseNavigation
}) {
  const guided = navigation.kind === 'mistake'
  const initial = { moves: [], guide: position.line, decisions: 0 }
  const [attempt, setAttempt] = useState<Attempt>(initial)
  const [ready, setReady] = useState(defensive || guided)
  const [feedback, setFeedback] = useState<string>()
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string>()
  const [saveState, setSaveState] = useState<'saving' | 'saved' | 'error'>()
  const writingResult = useRef(false)
  const request = useRef<AbortController>(undefined)
  const boardRegion = useRef<HTMLElement>(null)
  const Icon = guided ? Crosshair : defensive ? Shield : Brain
  const turn = position.color === 'b' ? 'Black' : 'White'
  const targets = defensive ? 1 : Math.min(3, Math.ceil(position.line.length / 2))
  const root = useMemo(() => createStudy(position.fen, position.chess960 ? { Variant: CHESS960_VARIANT } : {}), [position.fen, position.chess960])
  const { study, cursor } = useMemo(() => addMoves(root, 'root', attempt.moves), [root, attempt.moves])
  const node = study.nodes[cursor]
  const complete = attempt.solved || attempt.revealed
  const solving = ready && !complete && !pending
  const resultGrade = attempt.revealed || attempt.missed ? 'again' : 'solved'

  useEffect(() => () => request.current?.abort(), [])

  async function saveResult(grade: MistakeGrade) {
    if (navigation.kind !== 'mistake' || writingResult.current) return
    writingResult.current = true
    setSaveState('saving')
    try {
      await navigation.onResult(grade)
      setSaveState('saved')
    } catch {
      writingResult.current = false
      setSaveState('error')
    }
  }

  async function play(input: MoveInput) {
    if (!solving || request.current) return
    const controller = new AbortController()
    request.current = controller
    setPending(true)
    setError(undefined)
    setFeedback(undefined)
    try {
      const game = openPosition(node.fen, position.chess960)
      const move = game.move(input)
      if (navigation.kind === 'mistake' && !attempt.moves.length && move.lan === navigation.playedMove) {
        setAttempt({ ...attempt, missed: true })
        setFeedback(`${move.san} was your move in the game. Try another move.`)
        return
      }
      const verdict = await checkMove(node.fen, attempt, position, defensive, move.lan, controller.signal, guided)
      if (controller.signal.aborted) return
      if (!verdict.accepted) {
        if (guided) setAttempt({ ...attempt, missed: true })
        const answer = verdict.line[1] ? ` Stockfish replies with ${game.move(verdict.line[1]).san}.` : ''
        setFeedback(`${move.san} misses the goal.${answer} Try another move.`)
        return
      }

      const decisions = attempt.decisions + 1
      const line = [...attempt.moves, move.lan]
      let guide = verdict.line.slice(1)
      let solved = decisions >= targets || game.isGameOver()
      if (!solved) {
        if (!guide.length) guide = (await analyzePosition(game.fen(), settings, { signal: controller.signal, chess960: position.chess960 }))[0]?.moves ?? []
        const reply = guide[0]
        if (!reply) throw new Error('Stockfish could not find a reply. Try the move again.')
        const response = game.move(reply)
        line.push(reply)
        guide = guide.slice(1)
        solved = game.isGameOver()
        if (guided && !solved && !guide.length) {
          guide = (await analyzePosition(game.fen(), settings, { signal: controller.signal, chess960: position.chess960 }))[0]?.moves ?? []
          if (!guide.length) throw new Error('Stockfish did not return a continuation. Try the move again.')
        }
        if (!solved) setFeedback(`${response.san} is the strongest reply. Keep calculating.`)
      }
      if (controller.signal.aborted) return
      setAttempt({ ...attempt, moves: line, guide, decisions, solved })
      moveSound(sound, Boolean(move.captured))
      if (guided && solved) void saveResult(resultGrade)
    } catch (cause) {
      if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : 'The move could not be checked.')
    } finally {
      if (request.current === controller) {
        request.current = undefined
        if (!controller.signal.aborted) setPending(false)
      }
    }
  }

  function restart() {
    setAttempt(initial)
    setReady(defensive)
    setFeedback(undefined)
    setError(undefined)
  }

  function openLine() {
    if (navigation.kind !== 'lab') return
    const result = addMoves(root, 'root', position.line)
    navigation.onOpen(result.study, 'root')
  }

  function reveal() {
    try {
      const notation = guided ? lineSan(node.fen, attempt.guide, position.chess960) : lineSan(position.fen, position.line, position.chess960)
      if (!notation) throw new Error('The saved line is empty.')
      setAttempt({ ...attempt, revealed: notation })
      setError(undefined)
      if (guided) void saveResult('again')
    } catch {
      setError('The saved line could not be played. Open the game review and run it again to refresh the line.')
    }
  }

  return (
    <div className={`workspace-grid practice-grid${guided ? ' review-training-grid' : ''}`}>
      <section className="board-workbench sprint-board" tabIndex={-1} ref={boardRegion} aria-label={guided ? 'Mistake position' : defensive ? 'Defensive position' : 'Calculation position'}>
        <div className="board-topline"><div className="turn-status"><span className={`side-dot ${position.color}`} /><strong>{guided && attempt.solved ? 'Final position' : `${turn} to move`}</strong></div>
          {guided ? <div className="review-training-progress">
            <span>{complete ? `${attempt.decisions} of ${targets} moves found` : `Move ${attempt.decisions + 1} of ${targets}`}</span>
            <progress value={attempt.decisions} max={targets} aria-label="Training moves found" />
          </div> : !ready && <span className="studio-badge">Planning</span>}
        </div>
        <StudyBoard id={guided ? 'mistake' : defensive ? 'defense' : 'calculation'} label={guided ? 'Mistake training chessboard' : defensive ? 'Defensive chessboard' : 'Calculation chessboard'}
          node={node} flipped={position.color === 'b'} interactive={solving} bestMove={attempt.revealed ? attempt.guide[0] : undefined} play={(move) => { void play(move) }} />
      </section>
      <aside className="analysis-sidebar">
        <section className="panel training-panel lab-panel" aria-labelledby="lab-goal">
          <div className="panel-heading"><div className="panel-title">
            <span className="panel-icon"><Icon size={18} aria-hidden="true" /></span>
            <div><h2 id="lab-goal">{position.goal}</h2><p>{guided ? 'Find a stronger continuation' : defensive ? 'Defensive puzzles' : 'Calculation training'}</p></div>
          </div>{navigation.kind === 'lab' && <span className="subtle-count">{navigation.index + 1} / {navigation.total}</span>}</div>
          <div className="training-body">
            {attempt.solved ? <p className="training-feedback good" role="status"><Check size={18} aria-hidden="true" /> {defensive ? 'Defense found. This move holds the position.' : guided && attempt.missed ? 'Line completed after a miss.' : 'Line solved. Your moves held up against the reply.'}</p>
              : attempt.revealed ? <p className="training-feedback" role="status">Reference line {attempt.revealed}.</p>
              : pending ? <p className="training-feedback" role="status">Checking the position with Stockfish…</p>
              : feedback ? <p className={`training-feedback${feedback.includes('Try another move') ? ' try' : ''}`} role="status">{feedback}</p>
              : <p className="training-feedback">{defensive ? 'Find a move that keeps the position playable.' : ready ? 'Play your line. Stockfish will provide the strongest reply.' : 'Work out your first move and the best reply before touching the pieces.'}</p>}
            {error && <p className="form-error" role="alert">{error}</p>}
            {attempt.moves.length > 0 && <p className="lab-notation"><strong>Your line</strong> {lineSan(position.fen, attempt.moves, position.chess960)}</p>}
            {navigation.kind === 'mistake' ? <>
              {saveState === 'saving' && <p className="field-hint" role="status">Saving your attempt…</p>}
              {saveState === 'saved' && <p className="field-hint" role="status">{resultGrade === 'solved' ? 'Saved as solved.' : 'Saved for another try.'}</p>}
              {saveState === 'error' && <p className="form-error" role="alert">Your attempt could not be saved.</p>}
              <div className="analysis-game-actions review-training-actions">
                <button type="button" className={`button ${complete ? 'primary' : 'secondary'}`} disabled={saveState === 'saving'} onClick={navigation.onReturn}><ArrowLeft size={16} /> Return to review</button>
                {!complete && <button type="button" className="button secondary" disabled={pending} onClick={reveal}>Reveal solution</button>}
                {saveState === 'error' && <button type="button" className="button secondary" onClick={() => void saveResult(resultGrade)}>Retry saving</button>}
              </div>
            </> : !ready ? <button type="button" className="button primary" onClick={() => { setReady(true); boardRegion.current?.focus() }}>Play my line <ArrowRight size={16} /></button>
              : complete ? <div className="analysis-game-actions">
                <button type="button" className="button secondary" onClick={restart}><RotateCcw size={16} /> Retry position</button>
                <button type="button" className="button secondary" onClick={openLine}>Study reference line</button>
                {navigation.total > 1 && <button type="button" className="button primary" onClick={navigation.onNext}>Next position <ChevronRight size={16} /></button>}
              </div> : <div className="analysis-game-actions">
                <button type="button" className="button secondary" disabled={pending} onClick={reveal}>Show solution</button>
                {navigation.total > 1 && <button type="button" className="button quiet" disabled={pending} onClick={navigation.onNext}>Skip position</button>}
              </div>}
          </div>
        </section>
        {navigation.kind === 'lab' && <section className="panel training-panel">
          <div className="training-body">
            <div><h2 className="small-panel-title">{position.game ? 'From your game' : 'Starter position'}</h2>
              <p className="field-hint">{position.game ? `${position.game.white} vs ${position.game.black} · Move ${position.number}`
                : defensive ? 'Review a loss and set your side in the Library to train defenses from your games.' : 'Review a game to practice its longer variations here.'}</p></div>
            {complete && position.original && <p className="field-hint">You originally played {position.original}.</p>}
            <button type="button" className="button secondary" onClick={() => position.game ? navigation.onReview(position.game) : navigation.onLibrary()}>
              {position.game ? 'Open game review' : 'Open game library'}
            </button>
          </div>
        </section>}
      </aside>
    </div>
  )
}
