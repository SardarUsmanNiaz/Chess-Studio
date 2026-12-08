import { useEffect, useMemo, useRef, useState } from 'react'
import { ArrowRight, BookOpen, Calendar, Check, Crosshair, Flame, Lightbulb, Sparkles, TrendingUp, X } from 'lucide-react'
import { CURATED_PUZZLES, PUZZLE_THEMES, usePuzzleLibrary, type CuratedPuzzle, type PuzzleTheme } from '../data/puzzles'
import { variationSan } from '../engine/uci'
import { playChessSound } from '../lib/audio'
import { openPosition } from '../lib/chess960'
import { moveSound } from '../lib/preferences'
import { dailyPuzzleForDate, selectNextRatedPuzzle, type PuzzleRatingProfile } from '../lib/ratedPuzzles'
import { todayDateKey } from '../lib/streaks'
import { addMoves, createStudy, type MoveInput, type Study } from '../lib/study'
import { StudyBoard } from './Board'
import { BotAvatar } from './BotAvatar'
import { CelebrationBurst } from './CelebrationBurst'

type SolveState = {
  puzzle: CuratedPuzzle
  isDaily: boolean
  step: number
  hintLevel: 0 | 1 | 2
  missed: boolean
  status: 'playing' | 'replying' | 'solved' | 'revealed'
  wrongSan?: string
  ratingDelta?: number
}

type SessionEntry = { puzzle: CuratedPuzzle; solved: boolean }

function ratingTier(elo: number) {
  if (elo >= 2000) return 'Master Tactician'
  if (elo >= 1600) return 'Sharp Expert'
  if (elo >= 1300) return 'Club Tactician'
  if (elo >= 1000) return 'Rising Strategist'
  return 'Tactics Apprentice'
}

export function RatedPuzzles({ profile, sound, dailyRequest, onComplete, onOpenAnalysis }: {
  profile: PuzzleRatingProfile
  sound: boolean
  dailyRequest?: number
  onComplete: (puzzle: CuratedPuzzle, solved: boolean, isDaily: boolean) => Promise<{ delta: number }>
  onOpenAnalysis: (study: Study, cursor?: string) => void
}) {
  const { puzzles, openings, loaded } = usePuzzleLibrary()
  const [theme, setTheme] = useState<PuzzleTheme | 'all'>('all')
  const [opening, setOpening] = useState<string>('all')
  const [sessionLog, setSessionLog] = useState<SessionEntry[]>([])
  const [settingUp, setSettingUp] = useState(false)
  const daily = useMemo(() => dailyPuzzleForDate(puzzles), [puzzles])
  const dailyDone = profile.dailySolvedDate === todayDateKey()
  const [state, setState] = useState<SolveState>(() => ({
    puzzle: selectNextRatedPuzzle(CURATED_PUZZLES, profile, 'all'),
    isDaily: false,
    step: 0,
    hintLevel: 0,
    missed: false,
    status: 'playing',
  }))
  const replyTimer = useRef<number | undefined>(undefined)
  const setupTimer = useRef<number | undefined>(undefined)

  useEffect(() => () => {
    if (replyTimer.current) window.clearTimeout(replyTimer.current)
    if (setupTimer.current) window.clearTimeout(setupTimer.current)
  }, [])

  // Animate opponent's setup blunder onto the board whenever a puzzle with preFen loads
  useEffect(() => {
    if (setupTimer.current) window.clearTimeout(setupTimer.current)
    if (!state.puzzle.preFen || !state.puzzle.setupMove || state.step > 0) {
      setSettingUp(false)
      return
    }
    setSettingUp(true)
    setupTimer.current = window.setTimeout(() => {
      setSettingUp(false)
      try {
        const move = openPosition(state.puzzle.preFen!).move(state.puzzle.setupMove!)
        if (move?.san) moveSound(sound, { san: move.san })
      } catch { /* ignore */ }
    }, 220)
    return () => { if (setupTimer.current) window.clearTimeout(setupTimer.current) }
  }, [state.puzzle.id])

  useEffect(() => {
    if (!dailyRequest) return
    if (replyTimer.current) window.clearTimeout(replyTimer.current)
    setState({ puzzle: daily, isDaily: true, step: 0, hintLevel: 0, missed: false, status: 'playing' })
  }, [dailyRequest, daily])

  const boardState = useMemo(() => {
    if (state.puzzle.preFen && state.puzzle.setupMove) {
      const preStudy = createStudy(state.puzzle.preFen)
      if (settingUp && state.step === 0) {
        return { study: preStudy, node: preStudy.nodes.root }
      }
      try {
        const result = addMoves(preStudy, 'root', [state.puzzle.setupMove, ...state.puzzle.moves.slice(0, state.step)])
        return { study: result.study, node: result.study.nodes[result.cursor] }
      } catch { /* fall through to fen */ }
    }
    const base = createStudy(state.puzzle.fen)
    const playedMoves = state.puzzle.moves.slice(0, state.step)
    if (!playedMoves.length) return { study: base, node: base.nodes.root }
    const result = addMoves(base, 'root', [...playedMoves])
    return { study: result.study, node: result.study.nodes[result.cursor] }
  }, [state.puzzle, state.step, settingUp])

  const playedSan = useMemo(() => {
    if (!state.step) return []
    try { return variationSan(state.puzzle.fen, [...state.puzzle.moves.slice(0, state.step)]) }
    catch { return [] }
  }, [state.puzzle, state.step])

  const solverColor = state.puzzle.fen.split(' ')[1] === 'b' ? 'b' : 'w'
  const expectedMove = state.puzzle.moves[state.step]
  const totalPlayerMoves = Math.ceil(state.puzzle.moves.length / 2)
  const completedPlayerMoves = Math.ceil(state.step / 2)

  function loadNext(nextTheme: PuzzleTheme | 'all' = theme, nextOpening: string = opening) {
    if (replyTimer.current) window.clearTimeout(replyTimer.current)
    const next = selectNextRatedPuzzle(puzzles, profile, nextTheme, state.puzzle.id, nextOpening)
    setState({ puzzle: next, isDaily: false, step: 0, hintLevel: 0, missed: false, status: 'playing' })
  }

  function loadDaily() {
    if (replyTimer.current) window.clearTimeout(replyTimer.current)
    setState({ puzzle: daily, isDaily: true, step: 0, hintLevel: 0, missed: false, status: 'playing' })
  }

  function finish(solved: boolean, nextStep: number, reveal = false) {
    const cleanSolve = solved && !state.missed
    setState((current) => ({ ...current, step: nextStep, status: reveal ? 'revealed' : 'solved', wrongSan: undefined }))
    setSessionLog((prev) => [...prev.slice(-9), { puzzle: state.puzzle, solved: cleanSolve }])
    playChessSound(sound, cleanSolve ? 'brilliant' : solved ? 'correct' : 'wrong')
    void onComplete(state.puzzle, cleanSolve, state.isDaily).then(({ delta }) => {
      setState((current) => current.puzzle.id === state.puzzle.id ? { ...current, ratingDelta: delta } : current)
    }).catch(() => {})
  }

  function play(input: MoveInput) {
    if (state.status !== 'playing' || !expectedMove) return
    const chess = openPosition(boardState.node.fen)
    const move = chess.move(input)
    const isMate = chess.isCheckmate()

    if (move.lan === expectedMove || (isMate && state.step === state.puzzle.moves.length - 1)) {
      moveSound(sound, { san: move.san })
      const afterPlayer = state.step + 1
      if (afterPlayer >= state.puzzle.moves.length) {
        finish(true, afterPlayer)
        return
      }
      setState((current) => ({ ...current, step: afterPlayer, status: 'replying', wrongSan: undefined, hintLevel: 0 }))
      replyTimer.current = window.setTimeout(() => {
        const replyUci = state.puzzle.moves[afterPlayer]
        try {
          const afterPos = addMoves(boardState.study, boardState.node.id, [move.lan, replyUci])
          const replySan = afterPos.study.nodes[afterPos.cursor]?.san
          if (replySan) moveSound(sound, { san: replySan })
        } catch { /* ignore */ }
        setState((current) => current.puzzle.id === state.puzzle.id ? { ...current, step: afterPlayer + 1, status: 'playing' } : current)
      }, 380)
    } else {
      playChessSound(sound, 'wrong')
      const alreadyMissed = state.missed
      setState((current) => ({ ...current, missed: true, wrongSan: move.san }))
      if (!alreadyMissed) {
        void onComplete(state.puzzle, false, state.isDaily).then(({ delta }) => {
          setState((current) => current.puzzle.id === state.puzzle.id ? { ...current, ratingDelta: delta } : current)
        }).catch(() => {})
      }
    }
  }

  function revealSolution() {
    if (replyTimer.current) window.clearTimeout(replyTimer.current)
    finish(false, state.puzzle.moves.length, true)
  }

  const accuracy = profile.solved + profile.failed > 0
    ? Math.round((100 * profile.solved) / (profile.solved + profile.failed))
    : null
  const milestoneBase = Math.floor(profile.rating / 200) * 200
  const milestoneNext = milestoneBase + 200
  const milestonePct = Math.min(100, Math.round(((profile.rating - milestoneBase) / 200) * 100))

  return (
    <div className="rated-puzzles-shell">
      <div className="workspace-grid practice-grid">
        <section className="board-workbench rated-board-stage" aria-label="Rated puzzle board">
          {state.status === 'solved' && !state.missed && <CelebrationBurst triggerKey={`${state.puzzle.id}-solved`} label="SOLVED!" />}
          <div className="board-topline">
            <div className="turn-status">
              <span className={`side-dot ${solverColor}`} />
              <strong>{solverColor === 'w' ? 'White' : 'Black'} to move</strong>
              {totalPlayerMoves > 1 && <span className="rated-step-pill">Move {Math.min(totalPlayerMoves, completedPlayerMoves + 1)} of {totalPlayerMoves}</span>}
            </div>
            <span className="studio-badge">{state.isDaily ? 'Daily puzzle' : `Rated ${state.puzzle.rating}`}</span>
          </div>
          <StudyBoard
            id="rated-puzzle"
            label="Rated puzzle chessboard"
            node={boardState.node}
            flipped={solverColor === 'b'}
            interactive={state.status === 'playing' && !settingUp}
            bestMove={state.hintLevel >= 2 && state.status === 'playing' ? expectedMove : undefined}
            play={play}
          />
        </section>

        <aside className="analysis-sidebar rated-rich-sidebar">
          {/* 1. Elo Rating & Milestone Progress Card */}
          <section className="panel rated-elo-card" aria-label="Puzzle rating">
            <div className="rated-elo-top">
              <div>
                <small>Puzzle rating · {ratingTier(profile.rating)}</small>
                <div className="rated-elo-number">
                  <strong>{profile.rating}</strong>
                  {state.ratingDelta !== undefined && (
                    <span className="rated-delta" data-sign={state.ratingDelta >= 0 ? 'pos' : 'neg'}>
                      {state.ratingDelta >= 0 ? `+${state.ratingDelta}` : state.ratingDelta}
                    </span>
                  )}
                </div>
              </div>
              <div className="rated-elo-mini-stats">
                <span><Flame size={14} /> {profile.streak} streak</span>
                <span><Crosshair size={14} /> {profile.solved}{accuracy !== null ? ` (${accuracy}%)` : ''}</span>
              </div>
            </div>
            <div className="rated-milestone-bar" aria-hidden="true">
              <span style={{ width: `${milestonePct}%` }} />
            </div>
            <div className="rated-milestone-labels">
              <span>{milestoneBase}</span>
              <span>Next tier: {milestoneNext}</span>
            </div>
          </section>

          {/* 2. Illustrated Coach Prompt & Controls Card */}
          <section className="panel training-panel" aria-labelledby="rated-puzzle-title">
            <div className="panel-heading">
              <div className="panel-title">
                <span className="panel-icon"><Sparkles size={17} /></span>
                <div>
                  <h2 id="rated-puzzle-title">{state.puzzle.title}</h2>
                  <div className="rated-theme-tags">
                    {state.puzzle.themes.map((t) => <span key={t} className="rated-theme-tag">{t}</span>)}
                    {state.puzzle.opening && <span className="rated-theme-tag rated-opening-tag"><BookOpen size={11} /> {state.puzzle.opening}</span>}
                  </div>
                </div>
              </div>
              <button type="button" className="button secondary rated-daily-btn" onClick={loadDaily}>
                <Calendar size={14} /> {dailyDone ? 'Daily ✓' : 'Daily'}
              </button>
            </div>

            <div className="training-body">
              <div className="rated-coach-row">
                <BotAvatar name="Coach" size={42} />
                <div className="review-coach-bubble">
                  <strong>Puzzle Coach</strong>
                  {state.status === 'solved' ? (
                    <p className="coach-good" role="status"><Check size={15} /> {state.missed ? 'Solved! Try the next tactic to rebuild your streak.' : 'Brilliant solve! You found every forcing move.'}</p>
                  ) : state.status === 'revealed' ? (
                    <p role="status">Solution played on the board. Study the motif and keep rolling!</p>
                  ) : state.wrongSan ? (
                    <p className="coach-warn" role="status"><X size={15} /> {state.wrongSan} isn’t the strongest move — look for checks, captures, and threats!</p>
                  ) : state.status === 'replying' ? (
                    <p className="coach-good" role="status"><Check size={15} /> Sharp move! Keep calculating…</p>
                  ) : (
                    <p>Find the winning continuation for {solverColor === 'w' ? 'White' : 'Black'}.</p>
                  )}
                </div>
              </div>

              {playedSan.length > 0 && (
                <div className="rated-move-strip" aria-label="Tactic continuation">
                  {playedSan.map((m, idx) => (
                    <span key={idx} className="rated-move-chip">
                      {m.color === 'w' ? `${m.number}. ` : idx === 0 ? `${m.number}… ` : ''}{m.san}
                    </span>
                  ))}
                </div>
              )}

              {state.hintLevel >= 1 && state.status === 'playing' && (
                <p className="rated-hint-box" role="status">
                  <Lightbulb size={15} /> {state.puzzle.hint}
                  {state.hintLevel >= 2 && expectedMove && <strong> — Try moving from {expectedMove.slice(0, 2)}.</strong>}
                </p>
              )}

              <div className="analysis-game-actions">
                {state.status === 'playing' ? (
                  <>
                    <button type="button" className="button secondary" onClick={() => setState((c) => ({ ...c, hintLevel: c.hintLevel < 2 ? (c.hintLevel + 1) as 1 | 2 : 2 }))}>
                      <Lightbulb size={15} /> {state.hintLevel === 0 ? 'Hint' : 'Show arrow'}
                    </button>
                    <button type="button" className="button quiet" onClick={revealSolution}>Show solution</button>
                  </>
                ) : state.status !== 'replying' ? (
                  <>
                    <button type="button" className="button primary" onClick={() => loadNext()}>
                      Next puzzle <ArrowRight size={16} />
                    </button>
                    <button type="button" className="button secondary" onClick={() => onOpenAnalysis(boardState.study, boardState.node.id)}>
                      Analyze
                    </button>
                  </>
                ) : null}
              </div>
            </div>
          </section>

          {/* 3. Session History + Quick Theme Drills */}
          <section className="panel rated-themes-card" aria-label="Puzzle themes and session history">
            {sessionLog.length > 0 && (
              <div className="rated-session-history">
                <small><TrendingUp size={13} /> This session</small>
                <div className="rush-strip">
                  {sessionLog.map((entry, idx) => (
                    <button key={`${entry.puzzle.id}-${idx}`} type="button" className="rush-chip" data-correct={entry.solved}
                      title={`${entry.puzzle.title} — Open in analysis`}
                      onClick={() => onOpenAnalysis(createStudy(entry.puzzle.fen))}>
                      {entry.solved ? <Check size={12} /> : <X size={12} />} {entry.puzzle.rating}
                    </button>
                  ))}
                </div>
              </div>
            )}
            {openings.length > 0 && (
              <div className="rated-theme-chips-wrap">
                <small><BookOpen size={13} /> Filter by opening</small>
                <label className="rated-theme-filter">
                  <span className="sr-only">Opening family</span>
                  <select
                    aria-label="Opening family"
                    value={opening}
                    onChange={(event) => {
                      const nextOpening = event.target.value
                      setOpening(nextOpening)
                      loadNext(theme, nextOpening)
                    }}
                  >
                    <option value="all">All openings ({openings.length} families)</option>
                    {openings.map((name) => <option key={name} value={name}>{name}</option>)}
                  </select>
                </label>
              </div>
            )}
            <div className="rated-theme-chips-wrap">
              <small>Drill by motif {loaded ? `· ${puzzles.length.toLocaleString()} real puzzles` : ''}</small>
              <div className="rated-theme-chips">
                <button type="button" className="rated-theme-chip" aria-pressed={theme === 'all'} onClick={() => { setTheme('all'); loadNext('all', opening) }}>
                  All ({puzzles.length})
                </button>
                {PUZZLE_THEMES.map((item) => (
                  <button key={item} type="button" className="rated-theme-chip" aria-pressed={theme === item} onClick={() => { setTheme(item); loadNext(item, opening) }}>
                    {item}
                  </button>
                ))}
              </div>
            </div>
          </section>
        </aside>
      </div>
    </div>
  )
}
