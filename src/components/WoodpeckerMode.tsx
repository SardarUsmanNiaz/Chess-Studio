import { useEffect, useMemo, useRef, useState } from 'react'
import { ArrowRight, Check, Flame, Layers, Play, Plus, RotateCcw, Timer, Trash2, TrendingUp, X } from 'lucide-react'
import { PUZZLE_THEMES, usePuzzleLibrary, type CuratedPuzzle, type PuzzleTheme } from '../data/puzzles'
import { playChessSound } from '../lib/audio'
import { openPosition } from '../lib/chess960'
import { moveSound } from '../lib/preferences'
import { addMoves, createStudy, type MoveInput, type Study } from '../lib/study'
import {
  createWoodpeckerSet,
  recordWoodpeckerAnswer,
  woodpeckerSpeedup,
  type WoodpeckerSet,
} from '../lib/woodpecker'
import { StudyBoard } from './Board'
import './woodpeckerMode.css'

const ELO_BANDS = [
  { label: 'All ratings (500–2550)', min: 500, max: 2550 },
  { label: 'Starter (600–1200)', min: 600, max: 1200 },
  { label: 'Club (1100–1600)', min: 1100, max: 1600 },
  { label: 'Tournament (1500–2000)', min: 1500, max: 2000 },
  { label: 'Master (1900–2550)', min: 1900, max: 2550 },
] as const

const SET_SIZES = [20, 50, 100, 200] as const

function formatDuration(ms: number) {
  const secs = Math.max(1, Math.round(ms / 1000))
  const m = Math.floor(secs / 60)
  const s = secs % 60
  return m >= 60 ? `${Math.floor(m / 60)}h ${m % 60}m` : `${m}:${String(s).padStart(2, '0')}`
}

export function WoodpeckerMode({
  sets,
  sound,
  onSaveSet,
  onDeleteSet,
  onOpenAnalysis,
}: {
  sets: readonly WoodpeckerSet[]
  sound: boolean
  onSaveSet: (set: WoodpeckerSet) => Promise<void>
  onDeleteSet: (id: string) => Promise<void>
  onOpenAnalysis: (study: Study, cursor?: string) => void
}) {
  const { puzzles, loaded } = usePuzzleLibrary()
  const [activeId, setActiveId] = useState<string | undefined>()
  const [bandIdx, setBandIdx] = useState(1)
  const [size, setSize] = useState<(typeof SET_SIZES)[number]>(50)
  const [theme, setTheme] = useState<PuzzleTheme | 'all'>('all')
  const [name, setName] = useState('')
  const [step, setStep] = useState(0)
  const [replying, setReplying] = useState(false)
  const [settingUp, setSettingUp] = useState(false)
  const [missed, setMissed] = useState(false)
  const [wrongSan, setWrongSan] = useState<string>()
  const [elapsedTick, setElapsedTick] = useState(0)
  const replyTimer = useRef<number | undefined>(undefined)
  const setupTimer = useRef<number | undefined>(undefined)

  useEffect(() => () => {
    if (replyTimer.current) window.clearTimeout(replyTimer.current)
    if (setupTimer.current) window.clearTimeout(setupTimer.current)
  }, [])

  const puzzleById = useMemo(() => new Map<string, CuratedPuzzle>(puzzles.map((p) => [p.id, p])), [puzzles])
  const activeSet = useMemo(() => sets.find((s) => s.id === activeId), [sets, activeId])
  const currentPuzzleId = activeSet?.puzzleIds[activeSet.currentIndex]
  const currentPuzzle = currentPuzzleId ? puzzleById.get(currentPuzzleId) : undefined

  // Live timer while solving
  useEffect(() => {
    if (!activeSet) return
    const timer = window.setInterval(() => setElapsedTick((t) => t + 1), 1000)
    return () => window.clearInterval(timer)
  }, [activeSet?.id])

  // Animate opponent's setup blunder on each puzzle change
  useEffect(() => {
    if (setupTimer.current) window.clearTimeout(setupTimer.current)
    if (!currentPuzzle?.preFen || !currentPuzzle.setupMove || step > 0) {
      setSettingUp(false)
      return
    }
    setSettingUp(true)
    setupTimer.current = window.setTimeout(() => {
      setSettingUp(false)
      try {
        const move = openPosition(currentPuzzle.preFen!).move(currentPuzzle.setupMove!)
        if (move?.san) moveSound(sound, { san: move.san })
      } catch { /* ignore */ }
    }, 200)
    return () => { if (setupTimer.current) window.clearTimeout(setupTimer.current) }
  }, [currentPuzzle?.id, activeSet?.currentCycle])

  const boardState = useMemo(() => {
    if (!currentPuzzle) return undefined
    if (currentPuzzle.preFen && currentPuzzle.setupMove) {
      const pre = createStudy(currentPuzzle.preFen)
      if (settingUp && step === 0) return { study: pre, node: pre.nodes.root }
      try {
        const next = addMoves(pre, 'root', [currentPuzzle.setupMove, ...currentPuzzle.moves.slice(0, step)])
        return { study: next.study, node: next.study.nodes[next.cursor] }
      } catch { /* fall through */ }
    }
    const base = createStudy(currentPuzzle.fen)
    const played = currentPuzzle.moves.slice(0, step)
    if (!played.length) return { study: base, node: base.nodes.root }
    const next = addMoves(base, 'root', [...played])
    return { study: next.study, node: next.study.nodes[next.cursor] }
  }, [currentPuzzle, step, settingUp])

  async function createNewSet() {
    const band = ELO_BANDS[bandIdx]
    const label = name.trim() || `${theme === 'all' ? 'Mixed' : theme} · ${band.min}–${band.max}`
    const created = createWoodpeckerSet(puzzles, {
      name: label,
      minRating: band.min,
      maxRating: band.max,
      size,
      theme,
    })
    await onSaveSet(created)
    setName('')
    setStep(0)
    setMissed(false)
    setWrongSan(undefined)
    setActiveId(created.id)
    playChessSound(sound, 'gameStart')
  }

  function advancePuzzle(solvedCleanly: boolean) {
    if (!activeSet || !currentPuzzle) return
    const { next, cycleCompleted } = recordWoodpeckerAnswer(activeSet, currentPuzzle.id, solvedCleanly)
    setStep(0)
    setReplying(false)
    setMissed(false)
    setWrongSan(undefined)
    if (cycleCompleted) playChessSound(sound, 'brilliant')
    void onSaveSet(next).catch(() => {})
  }

  function play(input: MoveInput) {
    if (!activeSet || !currentPuzzle || !boardState || replying || settingUp) return
    const expected = currentPuzzle.moves[step]
    if (!expected) return
    const chess = openPosition(boardState.node.fen)
    const move = chess.move(input)
    const isMate = chess.isCheckmate()

    if (move.lan === expected || (isMate && step === currentPuzzle.moves.length - 1)) {
      moveSound(sound, { san: move.san })
      setWrongSan(undefined)
      const after = step + 1
      if (after >= currentPuzzle.moves.length) {
        playChessSound(sound, missed ? 'correct' : 'brilliant')
        advancePuzzle(!missed)
        return
      }
      setStep(after)
      setReplying(true)
      replyTimer.current = window.setTimeout(() => {
        setStep(after + 1)
        setReplying(false)
      }, 280)
    } else {
      playChessSound(sound, 'wrong')
      setMissed(true)
      setWrongSan(move.san)
    }
  }

  if (activeSet && currentPuzzle && boardState) {
    const solverColor = currentPuzzle.fen.split(' ')[1] === 'b' ? 'b' : 'w'
    const speedup = woodpeckerSpeedup(activeSet.history)
    const progressPct = Math.round((activeSet.currentIndex / Math.max(1, activeSet.puzzleIds.length)) * 100)
    const cycleElapsed = Date.now() - activeSet.cycleStartedAt + elapsedTick * 0

    return (
      <div className="workspace-grid practice-grid woodpecker-active">
        <section className="board-workbench" aria-label="Woodpecker cycle board">
          <div className="board-topline">
            <div className="turn-status">
              <span className={`side-dot ${solverColor}`} />
              <strong>{solverColor === 'w' ? 'White' : 'Black'} to move</strong>
              <span className="rated-step-pill">Cycle {activeSet.currentCycle} · #{activeSet.currentIndex + 1}/{activeSet.puzzleIds.length}</span>
            </div>
            <span className="sprint-timer">
              <Timer size={15} aria-hidden="true" /> {formatDuration(cycleElapsed)}
            </span>
          </div>
          <StudyBoard
            id="woodpecker-board"
            label="Woodpecker puzzle chessboard"
            node={boardState.node}
            flipped={solverColor === 'b'}
            interactive={!replying && !settingUp}
            play={play}
          />
        </section>

        <aside className="analysis-sidebar">
          <section className="panel training-panel" aria-labelledby="woodpecker-active-title">
            <div className="panel-heading">
              <div className="panel-title">
                <span className="panel-icon"><Layers size={17} /></span>
                <div>
                  <h2 id="woodpecker-active-title">{activeSet.name}</h2>
                  <p>Rated {currentPuzzle.rating} · {currentPuzzle.themes.slice(0, 2).join(' · ')}</p>
                </div>
              </div>
              <button type="button" className="button quiet" onClick={() => setActiveId(undefined)}>All sets</button>
            </div>

            <div className="training-body">
              <div className="woodpecker-progress-wrap">
                <div className="woodpecker-progress-meta">
                  <span>Cycle {activeSet.currentCycle} progress</span>
                  <strong>{activeSet.currentIndex}/{activeSet.puzzleIds.length} ({progressPct}%)</strong>
                </div>
                <div className="rated-milestone-bar"><span style={{ width: `${progressPct}%` }} /></div>
              </div>

              <div className="woodpecker-live-metrics">
                <div><small>Clean solves</small><strong>{activeSet.cycleSolved}</strong></div>
                <div><small>Accuracy</small><strong>{activeSet.currentIndex > 0 ? `${Math.round((100 * activeSet.cycleSolved) / activeSet.currentIndex)}%` : '—'}</strong></div>
                <div><small>Speedup</small><strong>{speedup ? `${speedup}×` : 'Cycle 1'}</strong></div>
              </div>

              {wrongSan ? (
                <p className="training-feedback try" role="status"><X size={15} /> {wrongSan} misses the tactic — find the forcing line or skip ahead.</p>
              ) : (
                <p className="training-feedback"><Flame size={15} /> Solve the exact same set faster each cycle to burn patterns into intuition.</p>
              )}

              <div className="analysis-game-actions">
                <button type="button" className="button secondary" onClick={() => advancePuzzle(false)}>
                  Skip puzzle <ArrowRight size={15} />
                </button>
                <button type="button" className="button quiet" onClick={() => onOpenAnalysis(boardState.study, boardState.node.id)}>
                  Analyze
                </button>
              </div>
            </div>
          </section>

          {activeSet.history.length > 0 && (
            <section className="panel training-panel" aria-label="Completed Woodpecker cycles">
              <div className="training-body">
                <h3 className="small-panel-title"><TrendingUp size={14} /> Cycle progression</h3>
                <div className="woodpecker-history-list">
                  {activeSet.history.map((item) => (
                    <div key={item.cycle} className="woodpecker-history-row">
                      <span>Cycle {item.cycle}</span>
                      <strong>{Math.round((100 * item.solved) / Math.max(1, item.total))}% ({item.solved}/{item.total})</strong>
                      <small>{formatDuration(item.elapsedMs)}</small>
                    </div>
                  ))}
                </div>
              </div>
            </section>
          )}
        </aside>
      </div>
    )
  }

  return (
    <div className="woodpecker-shell">
      <section className="panel woodpecker-hero" aria-labelledby="woodpecker-heading">
        <div className="woodpecker-hero-head">
          <span className="large-panel-icon"><Layers size={26} /></span>
          <div>
            <h2 id="woodpecker-heading">Woodpecker Method Cycles</h2>
            <p>
              GM Axel Smith’s proven tactical training method: build a fixed set of {loaded ? `${puzzles.length.toLocaleString()} real human-game` : 'curated'} puzzles and solve the exact same set across faster cycles until recognition becomes automatic.
            </p>
          </div>
        </div>

        <div className="woodpecker-builder">
          <label className="woodpecker-field">
            <span>Set name (optional)</span>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Club Forks & Sacrifices"
            />
          </label>
          <label className="woodpecker-field">
            <span>Rating band</span>
            <select value={bandIdx} onChange={(e) => setBandIdx(Number(e.target.value))}>
              {ELO_BANDS.map((band, idx) => (
                <option key={band.label} value={idx}>{band.label}</option>
              ))}
            </select>
          </label>
          <label className="woodpecker-field">
            <span>Tactical motif</span>
            <select value={theme} onChange={(e) => setTheme(e.target.value as PuzzleTheme | 'all')}>
              <option value="all">All motifs (Mixed)</option>
              {PUZZLE_THEMES.map((item) => <option key={item} value={item}>{item}</option>)}
            </select>
          </label>
          <div className="woodpecker-field">
            <span>Set size</span>
            <div className="woodpecker-size-pills" role="group" aria-label="Woodpecker set size">
              {SET_SIZES.map((count) => (
                <button
                  key={count}
                  type="button"
                  className="rated-theme-chip"
                  aria-label={`${count} puzzles`}
                  aria-pressed={size === count}
                  onClick={() => setSize(count)}
                >
                  {count}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="analysis-game-actions">
          <button type="button" className="button primary" onClick={() => void createNewSet()}>
            <Plus size={16} /> Create &amp; start Cycle 1
          </button>
        </div>
      </section>

      {sets.length === 0 && (
        <section className="woodpecker-guide" aria-label="How Woodpecker cycles work">
          <article className="panel woodpecker-guide-step">
            <span className="studio-badge">Step 1</span>
            <h3>Build a fixed tactical pack</h3>
            <p>Lock in 20 to 200 real human-game puzzles matched to your rating band or weakest motif.</p>
          </article>
          <article className="panel woodpecker-guide-step">
            <span className="studio-badge">Step 2</span>
            <h3>Set your Cycle 1 baseline</h3>
            <p>Solve every puzzle carefully to establish your starting accuracy and total completion time.</p>
          </article>
          <article className="panel woodpecker-guide-step">
            <span className="studio-badge">Step 3</span>
            <h3>Halve your time each cycle</h3>
            <p>Repeat the exact same set across Cycles 2, 3, and 4 — watch your speedup climb 2×–4× as motifs become automatic.</p>
          </article>
        </section>
      )}

      {sets.length > 0 && (
        <section className="woodpecker-sets-grid" aria-label="Your Woodpecker sets">
          {sets.map((set) => {
            const speedup = woodpeckerSpeedup(set.history)
            const last = set.history.at(-1)
            const pct = Math.round((set.currentIndex / Math.max(1, set.puzzleIds.length)) * 100)
            return (
              <article key={set.id} className="panel woodpecker-set-card">
                <div className="woodpecker-set-top">
                  <div>
                    <h3>{set.name}</h3>
                    <small>{set.puzzleIds.length} puzzles · Cycle {set.currentCycle} ({pct}%)</small>
                  </div>
                  {speedup && <span className="studio-badge">{speedup}× faster</span>}
                </div>
                <div className="rated-milestone-bar"><span style={{ width: `${pct}%` }} /></div>
                {last ? (
                  <p className="woodpecker-set-meta">
                    <Check size={14} /> Last cycle: {Math.round((100 * last.solved) / Math.max(1, last.total))}% in {formatDuration(last.elapsedMs)}
                  </p>
                ) : (
                  <p className="woodpecker-set-meta"><RotateCcw size={14} /> Complete Cycle 1 to set your baseline speed.</p>
                )}
                <div className="analysis-game-actions">
                  <button
                    type="button"
                    className="button primary"
                    onClick={() => { setStep(0); setMissed(false); setWrongSan(undefined); setActiveId(set.id) }}
                  >
                    <Play size={15} /> {set.currentIndex > 0 ? 'Resume cycle' : `Start Cycle ${set.currentCycle}`}
                  </button>
                  <button
                    type="button"
                    className="button quiet"
                    aria-label={`Delete ${set.name}`}
                    onClick={() => void onDeleteSet(set.id)}
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
              </article>
            )
          })}
        </section>
      )}
    </div>
  )
}
