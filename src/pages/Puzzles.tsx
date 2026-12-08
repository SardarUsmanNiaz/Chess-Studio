import { useEffect, useMemo, useState } from 'react'
import { Brain, Check, CircleHelp, Clock3, Crosshair, Crown, Eye, Flame, GraduationCap, Layers, Shield, Sparkles, Timer, Zap } from 'lucide-react'
import { StudyBoard } from '../components/Board'
import { BoardVision } from '../components/BoardVision'
import { EndgameDrills } from '../components/EndgameDrills'
import { GuessTheMove } from '../components/GuessTheMove'
import { MemoryBoard } from '../components/MemoryBoard'
import { PuzzleRush } from '../components/PuzzleRush'
import { RatedPuzzles } from '../components/RatedPuzzles'
import { TacticsSprint } from '../components/TacticsSprint'
import { TrainingLab } from '../components/TrainingLab'
import { WoodpeckerMode } from '../components/WoodpeckerMode'
import type { CuratedPuzzle } from '../data/puzzles'
import type { WoodpeckerSet } from '../lib/woodpecker'
import type { DrillProgress, SavedReview } from '../db/local'
import { calculationPositions, defensivePositions, starterCalculation, starterDefense } from '../lib/advancedTraining'
import { CHESS960_VARIANT, openPosition } from '../lib/chess960'
import type { LibraryGame } from '../lib/library'
import { moveSound } from '../lib/preferences'
import { inPracticeQueue, type PersonalPuzzle } from '../lib/puzzles'
import { defaultPuzzleRatingProfile, type PuzzleRatingProfile, type RushBest, type RushMode } from '../lib/ratedPuzzles'
import { addMoves, createStudy, type MoveInput, type Study } from '../lib/study'
import type { SprintBest } from '../lib/tacticsSprint'
import './puzzles.css'

type Attempt = { id: string; result?: 'solved' | 'revealed'; missed?: boolean; wrong?: string; hint?: boolean }

function dateLabel(date: number) {
  return new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }).format(date)
}

export type PuzzleMode = 'practice' | 'rated' | 'rush' | 'woodpecker' | 'guessGm' | 'memory' | 'sprint' | 'defense' | 'calculation' | 'vision' | 'drills'

const modes = [
  { value: 'practice', label: 'Spaced practice', icon: Clock3 },
  { value: 'rated', label: 'Rated puzzles', icon: Sparkles },
  { value: 'rush', label: 'Puzzle Rush', icon: Flame },
  { value: 'woodpecker', label: 'Woodpecker', icon: Layers },
  { value: 'guessGm', label: 'Guess the GM', icon: Crown },
  { value: 'memory', label: 'Memory board', icon: Eye },
  { value: 'drills', label: 'Endgame drills', icon: GraduationCap },
  { value: 'sprint', label: 'Tactics sprint', icon: Timer },
  { value: 'defense', label: 'Defensive puzzles', icon: Shield },
  { value: 'calculation', label: 'Calculation', icon: Brain },
  { value: 'vision', label: 'Board vision', icon: Zap },
] as const satisfies readonly { value: PuzzleMode; label: string; icon: typeof Crosshair }[]

export function Puzzles({
  puzzles, games, reviews, sound, sprintBest, puzzleStats = defaultPuzzleRatingProfile, rushBests = [], drills = [], woodpeckerSets = [],
  launchRequest, onSprintBest, onRatedResult, onRushBest, onDrillComplete, onSaveWoodpecker, onDeleteWoodpecker, onGrade, onOpen, onReview, onLibrary,
}: {
  puzzles: PersonalPuzzle[]; games: LibraryGame[]; reviews: SavedReview[]; sound: boolean
  sprintBest: SprintBest | undefined
  puzzleStats?: PuzzleRatingProfile
  rushBests?: readonly RushBest[]
  drills?: readonly DrillProgress[]
  woodpeckerSets?: readonly WoodpeckerSet[]
  launchRequest?: { mode: PuzzleMode; daily?: boolean; nonce: number }
  onSprintBest: (best: SprintBest) => Promise<void>
  onRatedResult?: (puzzle: CuratedPuzzle, solved: boolean, isDaily: boolean) => Promise<{ delta: number }>
  onRushBest?: (mode: RushMode, solved: number, elapsedMs: number) => Promise<void>
  onDrillComplete?: (id: string, moves: number) => Promise<void>
  onSaveWoodpecker?: (set: WoodpeckerSet) => Promise<void>
  onDeleteWoodpecker?: (id: string) => Promise<void>
  onGrade: (id: string, grade: 'again' | 'solved') => Promise<void>
  onOpen: (study: Study, cursor?: string) => void
  onReview: (game: LibraryGame) => void
  onLibrary: () => void
}) {
  const [mode, setMode] = useState<PuzzleMode>('practice')
  const [dailyNonce, setDailyNonce] = useState(0)
  const [attempt, setAttempt] = useState<Attempt>()

  useEffect(() => {
    if (!launchRequest) return
    setMode(launchRequest.mode)
    if (launchRequest.daily) setDailyNonce((n) => n + 1)
  }, [launchRequest?.nonce])
  const [now, setNow] = useState(Date.now)
  const [error, setError] = useState('')
  const byId = useMemo(() => new Map(games.map((game) => [game.id, game])), [games])
  const visible = useMemo(() => puzzles.filter((puzzle) => inPracticeQueue(puzzle, byId.get(puzzle.gameId))), [puzzles, byId])
  const defense = useMemo(() => mode === 'defense' ? defensivePositions(games, reviews) : [], [mode, games, reviews])
  const calculation = useMemo(() => mode === 'calculation' ? calculationPositions(visible, games, reviews) : [], [mode, visible, games, reviews])
  const due = visible.filter((puzzle) => puzzle.dueAt <= now)
  const puzzle = visible.find((item) => item.id === attempt?.id) ?? due[0]
  const game = puzzle ? byId.get(puzzle.gameId) : undefined
  const current = puzzle && attempt?.id === puzzle.id ? attempt : undefined

  useEffect(() => {
    setNow(Date.now())
    const timer = window.setInterval(() => setNow(Date.now()), 30000)
    return () => window.clearInterval(timer)
  }, [puzzles])

  const board = useMemo(() => {
    const root = createStudy(puzzle?.fen, puzzle?.chess960 ? { Variant: CHESS960_VARIANT } : {})
    if (puzzle && current?.result === 'solved') {
      const played = addMoves(root, 'root', [puzzle.solution[0]])
      return played.study.nodes[played.cursor]
    }
    return root.nodes.root
  }, [puzzle, current?.result])

  function grade(id: string, score: 'again' | 'solved') {
    setError('')
    void onGrade(id, score).catch(() => setError('Your practice result could not be saved.'))
  }

  function play(input: MoveInput) {
    if (!puzzle || current?.result) return
    const move = openPosition(puzzle.fen, puzzle.chess960).move(input)
    if (move.lan === puzzle.solution[0]) {
      setAttempt({ ...current, id: puzzle.id, wrong: undefined, result: 'solved' })
      if (!current?.missed) grade(puzzle.id, 'solved')
      moveSound(sound, !!move.captured)
    } else {
      setAttempt({ ...current, id: puzzle.id, missed: true, wrong: move.san })
      if (!current?.missed) grade(puzzle.id, 'again')
    }
  }

  const next = due.find((item) => item.id !== puzzle?.id)
  const nextDue = visible.find((item) => item.dueAt > now)

  return (
    <main className="workspace feature-workspace">
      <div className="workspace-heading"><div><h1>Personal puzzles</h1><p>Practice tactics, calculation, and board awareness.</p></div>{mode === 'practice' && <span className="studio-badge"><Clock3 size={15} /> {due.length} due</span>}</div>
      <div className="segmented puzzle-modes" role="group" aria-label="Puzzle mode">
        {modes.map(({ value, label, icon: Icon }) => (
          <button key={value} type="button" aria-pressed={mode === value} onClick={() => setMode(value)}>
            <Icon size={14} aria-hidden="true" /> {label}
          </button>
        ))}
      </div>
      <div hidden={mode !== 'sprint'}><TacticsSprint puzzles={visible} best={sprintBest} sound={sound} onBest={onSprintBest} onOpen={onOpen} onLibrary={onLibrary} /></div>
      {mode === 'rated' && <RatedPuzzles profile={puzzleStats} sound={sound} dailyRequest={dailyNonce}
        onComplete={(puzzle, solved, isDaily) => onRatedResult ? onRatedResult(puzzle, solved, isDaily) : Promise.resolve({ delta: 0 })}
        onOpenAnalysis={onOpen} />}
      {mode === 'rush' && <PuzzleRush bests={rushBests} sound={sound}
        onSaveBest={(rushMode, solved, elapsed) => onRushBest ? onRushBest(rushMode, solved, elapsed) : Promise.resolve()}
        onOpenAnalysis={onOpen} />}
      {mode === 'woodpecker' && <WoodpeckerMode sets={woodpeckerSets} sound={sound}
        onSaveSet={(set) => onSaveWoodpecker ? onSaveWoodpecker(set) : Promise.resolve()}
        onDeleteSet={(id) => onDeleteWoodpecker ? onDeleteWoodpecker(id) : Promise.resolve()}
        onOpenAnalysis={onOpen} />}
      {mode === 'guessGm' && <GuessTheMove sound={sound} onOpenAnalysis={onOpen} />}
      {mode === 'memory' && <MemoryBoard sound={sound} />}
      {mode === 'drills' && <EndgameDrills progress={drills} sound={sound}
        onComplete={(id, moves) => onDrillComplete ? onDrillComplete(id, moves) : Promise.resolve()}
        onOpenAnalysis={onOpen} />}
      {mode === 'defense' && <TrainingLab key="defense" exercises={defense.length ? defense : [starterDefense]} defensive sound={sound} onOpen={onOpen} onLibrary={onLibrary} onReview={onReview} />}
      {mode === 'calculation' && <TrainingLab key="calculation" exercises={calculation.length ? calculation : [starterCalculation]} defensive={false} sound={sound} onOpen={onOpen} onLibrary={onLibrary} onReview={onReview} />}
      {mode === 'vision' && <BoardVision />}
      {mode === 'practice' && (!puzzle ? (
        <section className="panel feature-empty"><span className="large-panel-icon"><Crosshair size={28} /></span><h2>{visible.length ? 'You’re caught up' : 'Your mistakes become puzzles'}</h2>
          <p>{nextDue ? `Next puzzle due ${dateLabel(nextDue.dueAt)}.` : 'Review a game to turn its mistakes and blunders into practice positions, or jump straight into rated tactics.'}</p>
          <div className="analysis-game-actions">
            {nextDue ? <button type="button" className="button secondary" onClick={() => setAttempt({ id: nextDue.id })}>Practice ahead</button>
              : <button type="button" className="button primary" onClick={onLibrary}>Open game library</button>}
            <button type="button" className="button secondary" onClick={() => setMode('rated')}>Play rated puzzles</button>
          </div>
        </section>
      ) : (
        <div className="workspace-grid practice-grid">
          <section className="board-workbench" aria-label="Puzzle position">
            <div className="board-topline"><div className="turn-status"><span className={`side-dot ${puzzle.color}`} /><strong>{puzzle.color === 'w' ? 'White' : 'Black'} to find the best move</strong></div></div>
            <StudyBoard id="puzzle" label="Puzzle chessboard" node={board} flipped={puzzle.color === 'b'} interactive={!current?.result} bestMove={current?.hint && current.result !== 'solved' ? puzzle.solution[0] : undefined} play={play} />
          </section>
          <aside className="analysis-sidebar">
            <section className="panel training-panel" aria-labelledby="puzzle-heading">
              <div className="panel-heading"><div className="panel-title"><span className="panel-icon"><Crosshair size={17} /></span><div><h2 id="puzzle-heading">Find the best move</h2><p>{puzzle.kind} on move {puzzle.number}</p></div></div></div>
              <div className="training-body">
                {current?.result === 'solved' ? <p className="training-feedback good" role="status"><Check size={18} /> {current.missed ? 'Found it. You’ll see this position again soon.' : 'Correct. Scheduled for a later session.'}</p>
                  : current?.result === 'revealed' ? <p className="training-feedback" role="status">Best move: {openPosition(puzzle.fen, puzzle.chess960).move(puzzle.solution[0]).san}. You’ll practice this position again soon.</p>
                    : current?.wrong ? <p className="training-feedback try" role="status">{current.wrong} gives up some of the position’s advantage. Try again.</p>
                      : <p className="training-feedback"><CircleHelp size={17} /> Play the engine’s best move on the board.</p>}
                {!current?.result ? <button className="button secondary" type="button" onClick={() => {
                  if (!current?.missed) grade(puzzle.id, 'again')
                  setAttempt({ id: puzzle.id, result: 'revealed', hint: true, missed: true })
                }}>Show solution</button> : <div className="analysis-game-actions">
                  <button className="button secondary" type="button" onClick={() => {
                    const line = addMoves(createStudy(puzzle.fen, puzzle.chess960 ? { Variant: CHESS960_VARIANT } : {}), 'root', puzzle.solution)
                    onOpen(line.study, 'root')
                  }}>Study best line</button>
                  {next ? <button className="button primary" type="button" onClick={() => setAttempt({ id: next.id })}>Next puzzle</button>
                    : <button className="button primary" type="button" onClick={() => { setAttempt(undefined); setNow(Date.now()) }}>Finish session</button>}
                </div>}
                {error && <p className="form-error" role="alert">{error}</p>}
              </div>
            </section>
            {game && <section className="panel training-panel"><div className="training-body"><div><h2 className="small-panel-title">Source game</h2><p className="field-hint">{game.white} vs {game.black}</p></div>
              {current?.result && <p className="field-hint">You originally played {puzzle.played}.</p>}
              <button className="button secondary" type="button" onClick={() => onReview(game)}>Open game review</button></div></section>}
            {visible.length > 1 && <section className="panel training-panel"><div className="training-body"><h2 className="small-panel-title">Practice queue</h2><div className="practice-queue">
              {visible.slice(0, 20).map((item) => <button className="queue-item" type="button" key={item.id} aria-current={item.id === puzzle.id ? 'true' : undefined} onClick={() => setAttempt({ id: item.id })}>
                <span>{item.kind} · Move {item.number}</span><span>{item.dueAt <= now ? 'Due' : dateLabel(item.dueAt)}</span>
              </button>)}
            </div></div></section>}
          </aside>
        </div>
      ))}
    </main>
  )
}
