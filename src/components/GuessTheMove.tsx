import { useEffect, useMemo, useRef, useState } from 'react'
import { ArrowRight, Award, Check, Crown, Lightbulb, RotateCcw, Sparkles, Trophy, X } from 'lucide-react'
import { GM_MASTERPIECES, type GmMasterpiece } from '../data/gmGames'
import { playChessSound } from '../lib/audio'
import { openPosition } from '../lib/chess960'
import { moveSound } from '../lib/preferences'
import { addMoves, createStudy, type MoveInput, type Study } from '../lib/study'
import { StudyBoard } from './Board'
import './trainingModes.css'

type GuessRecord = {
  moveNumber: number
  expectedSan: string
  playedSan: string
  exact: boolean
  points: number
}

export function GuessTheMove({
  sound,
  onOpenAnalysis,
}: {
  sound: boolean
  onOpenAnalysis: (study: Study, cursor?: string) => void
}) {
  const [selected, setSelected] = useState<GmMasterpiece | undefined>()
  const [ply, setPly] = useState(0)
  const [score, setScore] = useState(0)
  const [streak, setStreak] = useState(0)
  const [attempts, setAttempts] = useState(0)
  const [showHint, setShowHint] = useState(false)
  const [feedback, setFeedback] = useState<{ tone: 'good' | 'try' | 'info'; text: string }>()
  const [log, setLog] = useState<GuessRecord[]>([])
  const timerRef = useRef<number | undefined>(undefined)

  useEffect(() => () => { if (timerRef.current) window.clearTimeout(timerRef.current) }, [])

  const fullTimeline = useMemo(() => {
    if (!selected) return undefined
    const study = createStudy()
    const added = addMoves(study, 'root', [...selected.moves])
    const frames = [added.study.nodes.root]
    let cur = added.study.nodes.root
    while (cur.children.length) {
      cur = added.study.nodes[cur.children[0]]
      frames.push(cur)
    }
    return { study: added.study, frames }
  }, [selected])

  const finished = Boolean(selected && ply >= selected.moves.length)
  const currentNode = fullTimeline?.frames[Math.min(ply, (fullTimeline.frames.length || 1) - 1)]
  const expectedSan = selected && !finished ? selected.moves[ply] : undefined
  const turnColor = currentNode?.fen.split(' ')[1] === 'b' ? 'b' : 'w'
  const isGmTurn = Boolean(selected && !finished && turnColor === selected.side)

  // Automatically play opponent's moves so the player only guesses the GM's moves
  useEffect(() => {
    if (!selected || finished || isGmTurn) return
    timerRef.current = window.setTimeout(() => {
      const oppSan = selected.moves[ply]
      if (oppSan) moveSound(sound, { san: oppSan })
      setPly((p) => p + 1)
    }, 420)
    return () => { if (timerRef.current) window.clearTimeout(timerRef.current) }
  }, [selected, ply, finished, isGmTurn, sound])

  function startGame(game: GmMasterpiece) {
    if (timerRef.current) window.clearTimeout(timerRef.current)
    // Align startPly so it lands on the GM's turn
    let start = Math.min(game.startPly, Math.max(0, game.moves.length - 2))
    const startColor = start % 2 === 0 ? 'w' : 'b'
    if (startColor !== game.side && start > 0) start--
    setSelected(game)
    setPly(start)
    setScore(0)
    setStreak(0)
    setAttempts(0)
    setShowHint(false)
    setFeedback(undefined)
    setLog([])
    playChessSound(sound, 'gameStart')
  }

  function advanceWith(playedSan: string, exact: boolean, pts: number) {
    if (!selected || !expectedSan) return
    const moveNumber = Math.floor(ply / 2) + 1
    setLog((prev) => [...prev, { moveNumber, expectedSan, playedSan, exact, points: pts }])
    setScore((s) => s + pts)
    setStreak((st) => exact ? st + 1 : 0)
    setAttempts(0)
    setShowHint(false)
    setPly((p) => p + 1)
  }

  function play(input: MoveInput) {
    if (!selected || !currentNode || !expectedSan || !isGmTurn) return
    const chess = openPosition(currentNode.fen)
    const played = chess.move(input)

    if (played.san === expectedSan) {
      moveSound(sound, { san: played.san })
      const pts = Math.max(50, 100 - attempts * 25) + Math.min(40, streak * 10)
      playChessSound(sound, attempts === 0 ? 'brilliant' : 'correct')
      setFeedback({ tone: 'good', text: `Exact GM move! ${selected.gm} played ${expectedSan} (+${pts} pts).` })
      advanceWith(played.san, attempts === 0, pts)
    } else {
      playChessSound(sound, 'wrong')
      const nextAttempts = attempts + 1
      setAttempts(nextAttempts)
      setStreak(0)
      setFeedback({
        tone: 'try',
        text: `${played.san} wasn’t ${selected.gm}’s choice. Try again (${nextAttempts}/2) or reveal the GM move.`,
      })
    }
  }

  function revealMove() {
    if (!selected || !expectedSan) return
    moveSound(sound, { san: expectedSan })
    setFeedback({ tone: 'info', text: `${selected.gm} played ${expectedSan} here.` })
    advanceWith('Revealed', false, 0)
  }

  const hintMoveUci = useMemo(() => {
    if (!showHint || !currentNode || !expectedSan) return undefined
    try {
      return openPosition(currentNode.fen).move(expectedSan).lan
    } catch {
      return undefined
    }
  }, [showHint, currentNode, expectedSan])

  if (!selected || !currentNode || !fullTimeline) {
    return (
      <section className="panel training-mode-shell" aria-labelledby="gm-mode-heading">
        <div className="training-mode-head">
          <span className="large-panel-icon"><Crown size={26} /></span>
          <div>
            <h2 id="gm-mode-heading">Guess the Grandmaster Move</h2>
            <p>Step into the shoes of Morphy, Fischer, Kasparov, Tal, Carlsen, and Alekhine across 12 iconic masterpieces.</p>
          </div>
        </div>
        <div className="gm-cards-grid">
          {GM_MASTERPIECES.map((game) => (
            <button key={game.id} type="button" className="gm-game-card" onClick={() => startGame(game)}>
              <div className="gm-game-card-top">
                <span className="studio-badge">{game.year}</span>
                <small>Play as {game.side === 'w' ? 'White' : 'Black'}</small>
              </div>
              <strong>{game.title}</strong>
              <span className="gm-game-players">{game.gm} vs {game.opponent}</span>
              <p>{game.tagline}</p>
            </button>
          ))}
        </div>
      </section>
    )
  }

  const exactCount = log.filter((item) => item.exact).length
  const matchPct = log.length ? Math.round((100 * exactCount) / log.length) : 0

  return (
    <div className="workspace-grid practice-grid">
      <section className="board-workbench" aria-label="Guess the GM Move board">
        <div className="board-topline">
          <div className="turn-status">
            <span className={`side-dot ${selected.side}`} />
            <strong>{selected.gm} ({selected.side === 'w' ? 'White' : 'Black'}) · {selected.year}</strong>
            <span className="rated-step-pill">Move {Math.floor(ply / 2) + 1}</span>
          </div>
          <span className="studio-badge"><Trophy size={14} /> {score} pts</span>
        </div>
        <StudyBoard
          id="guess-gm-board"
          label="Guess the GM Move chessboard"
          node={currentNode}
          flipped={selected.side === 'b'}
          interactive={isGmTurn && !finished}
          bestMove={hintMoveUci}
          play={play}
        />
      </section>

      <aside className="analysis-sidebar">
        <section className="panel training-panel" aria-labelledby="gm-live-title">
          <div className="panel-heading">
            <div className="panel-title">
              <span className="panel-icon"><Crown size={17} /></span>
              <div>
                <h2 id="gm-live-title">{selected.title}</h2>
                <p>{selected.gm} vs {selected.opponent} ({selected.event})</p>
              </div>
            </div>
            <button type="button" className="button quiet" onClick={() => setSelected(undefined)}>All games</button>
          </div>

          <div className="training-body">
            {finished ? (
              <div className="gm-summary-box">
                <Award size={26} />
                <h3>Masterpiece Complete!</h3>
                <p>You matched {selected.gm} on <strong>{exactCount}/{log.length}</strong> moves ({matchPct}% GM Match) · <strong>{score} pts</strong></p>
                <div className="analysis-game-actions">
                  <button type="button" className="button primary" onClick={() => startGame(selected)}><RotateCcw size={15} /> Replay</button>
                  <button type="button" className="button secondary" onClick={() => onOpenAnalysis(fullTimeline.study, fullTimeline.frames.at(-1)?.id)}>
                    Analyze full game <ArrowRight size={15} />
                  </button>
                </div>
              </div>
            ) : (
              <>
                <div className="woodpecker-live-metrics">
                  <div><small>Score</small><strong>{score}</strong></div>
                  <div><small>GM Match</small><strong>{log.length ? `${matchPct}%` : '—'}</strong></div>
                  <div><small>Streak</small><strong>{streak}🔥</strong></div>
                </div>
                {feedback ? (
                  <p className={`training-feedback ${feedback.tone === 'good' ? 'good' : feedback.tone === 'try' ? 'try' : ''}`} role="status">
                    {feedback.tone === 'good' ? <Check size={16} /> : feedback.tone === 'try' ? <X size={16} /> : <Sparkles size={16} />} {feedback.text}
                  </p>
                ) : (
                  <p className="training-feedback">Find what {selected.gm} played in this position!</p>
                )}
                <div className="analysis-game-actions">
                  <button type="button" className="button secondary" disabled={!isGmTurn} onClick={() => setShowHint(true)}>
                    <Lightbulb size={15} /> Hint arrow
                  </button>
                  <button type="button" className="button quiet" disabled={!isGmTurn} onClick={revealMove}>
                    Reveal GM move
                  </button>
                </div>
              </>
            )}

            {log.length > 0 && (
              <div className="rush-strip" aria-label="Guessed moves log">
                {log.slice(-14).map((item, idx) => (
                  <span key={idx} className="rush-chip" data-correct={item.exact}>
                    {item.exact ? <Check size={11} /> : <X size={11} />} {item.moveNumber}. {item.expectedSan}
                  </span>
                ))}
              </div>
            )}
          </div>
        </section>
      </aside>
    </div>
  )
}
