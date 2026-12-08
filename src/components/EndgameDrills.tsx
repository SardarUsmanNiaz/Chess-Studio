import { useEffect, useMemo, useRef, useState } from 'react'
import { Check, CheckCircle2, GraduationCap, Lightbulb, RotateCcw, Trophy } from 'lucide-react'
import { DRILL_CATEGORIES, ENDGAME_DRILLS, type DrillCategory, type EndgameDrill } from '../data/drills'
import type { DrillProgress } from '../db/local'
import { analyzePosition, engineMove } from '../engine/runtime'
import { defaultSettings } from '../engine/service'
import { playChessSound } from '../lib/audio'
import { openPosition } from '../lib/chess960'
import { moveSound } from '../lib/preferences'
import { addMoves, createStudy, type MoveInput, type Study } from '../lib/study'
import { StudyBoard } from './Board'
import { MiniBoard } from './MiniBoard'

type DrillSession = {
  drill: EndgameDrill
  study: Study
  cursor: string
  moves: string[]
  playerMoves: number
  thinking: boolean
  hintMove?: string
  status: 'playing' | 'won' | 'failed'
  message: string
}

function createSession(drill: EndgameDrill): DrillSession {
  return {
    drill,
    study: createStudy(drill.fen, { Event: drill.title }),
    cursor: 'root',
    moves: [],
    playerMoves: 0,
    thinking: false,
    status: 'playing',
    message: drill.goal === 'win' ? 'Deliver checkmate against Stockfish.' : 'Hold the draw against Stockfish (survive 10 moves or reach a drawn position).',
  }
}

export function EndgameDrills({ progress, sound, onComplete, onOpenAnalysis }: {
  progress: readonly DrillProgress[]
  sound: boolean
  onComplete: (id: string, moves: number) => Promise<void>
  onOpenAnalysis: (study: Study, cursor?: string) => void
}) {
  const [category, setCategory] = useState<DrillCategory>('Checkmates')
  const [session, setSession] = useState<DrillSession>()
  const [hintLoading, setHintLoading] = useState(false)
  const controllerRef = useRef<AbortController | undefined>(undefined)

  useEffect(() => () => controllerRef.current?.abort(), [])

  const progressMap = useMemo(() => new Map(progress.map((p) => [p.id, p])), [progress])
  const completedCount = progress.filter((p) => p.completed).length

  function startDrill(drill: EndgameDrill) {
    controllerRef.current?.abort()
    setSession(createSession(drill))
    playChessSound(sound, 'gameStart')
  }

  function evaluateTerminal(next: DrillSession): DrillSession {
    const node = next.study.nodes[next.cursor]
    const chess = openPosition(node.fen)
    const { drill } = next
    if (chess.isCheckmate()) {
      const winner = chess.turn() === 'w' ? 'b' : 'w'
      if (winner === drill.side && drill.goal === 'win') {
        playChessSound(sound, 'brilliant')
        void onComplete(drill.id, next.playerMoves).catch(() => {})
        return { ...next, thinking: false, status: 'won', message: `Checkmate in ${next.playerMoves} ${next.playerMoves === 1 ? 'move' : 'moves'}! Drill mastered.` }
      }
      playChessSound(sound, 'wrong')
      return { ...next, thinking: false, status: 'failed', message: 'Stockfish delivered checkmate. Reset and try again!' }
    }
    if (chess.isStalemate() || chess.isInsufficientMaterial() || chess.isThreefoldRepetition() || chess.isDrawByFiftyMoves()) {
      if (drill.goal === 'draw') {
        playChessSound(sound, 'brilliant')
        void onComplete(drill.id, next.playerMoves).catch(() => {})
        return { ...next, thinking: false, status: 'won', message: 'Draw held cleanly! Drill mastered.' }
      }
      playChessSound(sound, 'wrong')
      return { ...next, thinking: false, status: 'failed', message: 'The game ended in a draw — reset and go for checkmate!' }
    }
    if (drill.goal === 'draw' && next.playerMoves >= drill.parMoves) {
      playChessSound(sound, 'brilliant')
      void onComplete(drill.id, next.playerMoves).catch(() => {})
      return { ...next, thinking: false, status: 'won', message: `You held firm for ${next.playerMoves} moves! Drill mastered.` }
    }
    return next
  }

  useEffect(() => {
    if (!session || session.status !== 'playing') return
    const node = session.study.nodes[session.cursor]
    const turn = node.fen.split(' ')[1] as 'w' | 'b'
    if (turn === session.drill.side) return

    const controller = new AbortController()
    controllerRef.current = controller
    setSession((c) => c ? { ...c, thinking: true } : c)

    void engineMove(node.fen, { mode: 'rated', elo: 2000 }, controller.signal, { fen: session.drill.fen, moves: session.moves })
      .then((replyUci) => {
        if (controller.signal.aborted) return
        setSession((current) => {
          if (!current || current.cursor !== session.cursor || current.status !== 'playing') return current
          const updated = addMoves(current.study, current.cursor, [replyUci])
          const replyNode = updated.study.nodes[updated.cursor]
          if (replyNode?.san) moveSound(sound, { san: replyNode.san })
          return evaluateTerminal({
            ...current,
            study: updated.study,
            cursor: updated.cursor,
            moves: [...current.moves, replyUci],
            thinking: false,
          })
        })
      })
      .catch(() => {
        if (!controller.signal.aborted) setSession((c) => c ? { ...c, thinking: false } : c)
      })
    return () => controller.abort()
  }, [session?.cursor, session?.status, sound])

  function play(input: MoveInput) {
    if (!session || session.status !== 'playing' || session.thinking) return
    const node = session.study.nodes[session.cursor]
    const turn = node.fen.split(' ')[1] as 'w' | 'b'
    if (turn !== session.drill.side) return
    try {
      const updated = addMoves(session.study, session.cursor, [input])
      const nextNode = updated.study.nodes[updated.cursor]
      const uci = updated.cursor.split('/').at(-1)!
      if (nextNode?.san) moveSound(sound, { san: nextNode.san })
      setSession(evaluateTerminal({
        ...session,
        study: updated.study,
        cursor: updated.cursor,
        moves: [...session.moves, uci],
        playerMoves: session.playerMoves + 1,
        hintMove: undefined,
      }))
    } catch { /* illegal */ }
  }

  async function requestHint() {
    if (!session || session.status !== 'playing' || session.thinking) return
    setHintLoading(true)
    try {
      const fen = session.study.nodes[session.cursor].fen
      const lines = await analyzePosition(fen, { ...defaultSettings, depth: 12, lines: 1 }, { lane: 'review' })
      const best = lines[0]?.moves[0]
      if (best) setSession((c) => c ? { ...c, hintMove: best } : c)
    } finally {
      setHintLoading(false)
    }
  }

  if (session) {
    const node = session.study.nodes[session.cursor]
    const turn = node.fen.split(' ')[1] as 'w' | 'b'
    const interactive = session.status === 'playing' && !session.thinking && turn === session.drill.side
    return (
      <div className="workspace-grid practice-grid">
        <section className="board-workbench" aria-label="Endgame drill board">
          <div className="board-topline">
            <div className="turn-status">
              <span className={`side-dot ${session.drill.side}`} />
              <strong>{session.drill.title}</strong>
              <span className="rated-step-pill">Moves: {session.playerMoves} · Par {session.drill.parMoves}</span>
            </div>
            <span className="studio-badge">{session.drill.goal === 'win' ? 'Goal: Checkmate' : 'Goal: Hold draw'}</span>
          </div>
          <StudyBoard
            id="endgame-drill"
            label="Endgame drill chessboard"
            node={node}
            flipped={session.drill.side === 'b'}
            interactive={interactive}
            bestMove={session.hintMove}
            play={play}
          />
        </section>

        <aside className="analysis-sidebar">
          <section className="panel training-panel" aria-labelledby="drill-active-title">
            <div className="panel-heading">
              <div className="panel-title">
                <span className="panel-icon"><GraduationCap size={17} /></span>
                <div>
                  <h2 id="drill-active-title">{session.drill.title}</h2>
                  <p>{session.drill.category} · {session.drill.difficulty}</p>
                </div>
              </div>
            </div>
            <div className="training-body">
              <p className={`training-feedback${session.status === 'won' ? ' good' : session.status === 'failed' ? ' try' : ''}`} role="status">
                {session.status === 'won' && <Check size={17} />} {session.thinking ? 'Stockfish is replying…' : session.message}
              </p>
              <p className="rated-hint-box"><Lightbulb size={15} /> {session.drill.tip}</p>
              <div className="analysis-game-actions">
                {session.status === 'playing' && (
                  <button type="button" className="button secondary" disabled={!interactive || hintLoading} onClick={() => void requestHint()}>
                    <Lightbulb size={15} /> {hintLoading ? 'Thinking…' : 'Hint arrow'}
                  </button>
                )}
                <button type="button" className="button secondary" onClick={() => startDrill(session.drill)}>
                  <RotateCcw size={15} /> Reset
                </button>
                <button type="button" className="button quiet" onClick={() => onOpenAnalysis(session.study, session.cursor)}>
                  Analyze
                </button>
                <button type="button" className="button primary" onClick={() => { controllerRef.current?.abort(); setSession(undefined) }}>
                  All drills
                </button>
              </div>
            </div>
          </section>
        </aside>
      </div>
    )
  }

  const drillsInCategory = ENDGAME_DRILLS.filter((d) => d.category === category)

  return (
    <section className="panel drills-browser" aria-labelledby="drills-heading">
      <div className="drills-head">
        <div>
          <h2 id="drills-heading">Endgame & checkmate drills</h2>
          <p>Master essential checkmates and theoretical endgames live against Stockfish.</p>
        </div>
        <span className="studio-badge"><Trophy size={14} /> {completedCount} / {ENDGAME_DRILLS.length} mastered</span>
      </div>

      <div className="segmented" role="group" aria-label="Drill category">
        {DRILL_CATEGORIES.map((cat) => (
          <button key={cat} type="button" aria-pressed={category === cat} onClick={() => setCategory(cat)}>{cat}</button>
        ))}
      </div>

      <div className="drills-grid">
        {drillsInCategory.map((drill) => {
          const done = progressMap.get(drill.id)
          return (
            <button key={drill.id} type="button" className="drill-card drill-card-visual" data-done={!!done?.completed} onClick={() => startDrill(drill)}>
              <MiniBoard fen={drill.fen} flipped={drill.side === 'b'} size={72} />
              <div className="drill-card-body">
                <div className="drill-card-top">
                  <span className="drill-difficulty">{drill.difficulty}</span>
                  {done?.completed && <span className="drill-done-badge"><CheckCircle2 size={14} /> {done.bestMoves} moves</span>}
                </div>
                <strong>{drill.title}</strong>
                <p>{drill.tip}</p>
                <small>{drill.goal === 'win' ? 'Win' : 'Hold draw'} as {drill.side === 'w' ? 'White' : 'Black'} · Par {drill.parMoves}</small>
              </div>
            </button>
          )
        })}
      </div>
    </section>
  )
}
