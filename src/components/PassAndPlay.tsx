import { useEffect, useMemo, useState } from 'react'
import type { Color, PieceSymbol } from 'chess.js'
import { ArrowDownUp, BookmarkPlus, ChartNoAxesColumnIncreasing, Flag, Handshake, RotateCcw, Users } from 'lucide-react'
import { openPosition } from '../lib/chess960'
import { playChessSound } from '../lib/audio'
import { collectPlayedMaterial, playClockLabel } from '../lib/playTools'
import { moveSound } from '../lib/preferences'
import { addMoves, createStudy, pathTo, type MoveInput, type Study } from '../lib/study'
import { PieceArt, StudyBoard } from './Board'
import { MoveList } from './MoveList'
import './passAndPlay.css'

type PaceKey = 'untimed' | '1+0' | '3+2' | '5+0' | '10+0'
const PACES: Record<PaceKey, { label: string; initialMs: number; incrementMs: number }> = {
  untimed: { label: 'Untimed', initialMs: 0, incrementMs: 0 },
  '1+0': { label: '1+0 Bullet', initialMs: 60_000, incrementMs: 0 },
  '3+2': { label: '3+2 Blitz', initialMs: 180_000, incrementMs: 2_000 },
  '5+0': { label: '5+0 Blitz', initialMs: 300_000, incrementMs: 0 },
  '10+0': { label: '10+0 Rapid', initialMs: 600_000, incrementMs: 0 },
}

function PlayerRow({
  color,
  name,
  active,
  clockMs,
  timed,
  captures,
  lead,
}: {
  color: Color
  name: string
  active: boolean
  clockMs: number
  timed: boolean
  captures: PieceSymbol[]
  lead: number
}) {
  const capturedColor: Color = color === 'w' ? 'b' : 'w'
  return (
    <div className="pnp-player-row" data-active={active}>
      <div className="pnp-player-id">
        <span className={`play-player-dot ${color}`} aria-hidden="true" />
        <div>
          <strong>{name}</strong>
          {(captures.length > 0 || lead > 0) && (
            <span className="board-material-strip">
              {captures.map((piece, idx) => <PieceArt key={`${piece}-${idx}`} piece={piece} color={capturedColor} />)}
              {lead > 0 && <b className="board-material-lead">+{lead}</b>}
            </span>
          )}
        </div>
      </div>
      {timed && (
        <span className="play-clock" data-running={active} data-low={clockMs <= 15_000}>
          {playClockLabel(clockMs)}
        </span>
      )}
    </div>
  )
}

export function PassAndPlay({
  sound,
  onSave,
  onReview,
}: {
  sound: boolean
  onSave: (study: Study, myColor: Color) => Promise<void>
  onReview: (study: Study, myColor: Color) => void
}) {
  const [pace, setPace] = useState<PaceKey>('5+0')
  const [autoFlip, setAutoFlip] = useState(true)
  const [manualFlip, setManualFlip] = useState(false)
  const [study, setStudy] = useState<Study>(() => createStudy(undefined, { Event: 'Pass & Play', White: 'White', Black: 'Black' }))
  const [cursor, setCursor] = useState('root')
  const [clocks, setClocks] = useState<{ w: number; b: number }>({ w: PACES['5+0'].initialMs, b: PACES['5+0'].initialMs })
  const [lastTick, setLastTick] = useState<number>()
  const [result, setResult] = useState<{ code: '1-0' | '0-1' | '1/2-1/2'; reason: string }>()
  const [savedNotice, setSavedNotice] = useState('')

  const route = useMemo(() => pathTo(study, cursor), [study, cursor])
  const node = study.nodes[cursor] ?? study.nodes.root
  const chess = useMemo(() => openPosition(node.fen, node.chess960), [node.fen, node.chess960])
  const turn = chess.turn()
  const timed = PACES[pace].initialMs > 0
  const started = route.length > 1
  const material = useMemo(() => collectPlayedMaterial(route), [route])
  const flipped = autoFlip ? (turn === 'b') !== manualFlip : manualFlip
  const topColor: Color = flipped ? 'w' : 'b'
  const bottomColor: Color = flipped ? 'b' : 'w'

  // Live ticking clock
  useEffect(() => {
    if (!timed || !started || result) return
    setLastTick(performance.now())
    const timer = window.setInterval(() => {
      const now = performance.now()
      setLastTick((prev) => {
        const elapsed = prev ? now - prev : 100
        setClocks((current) => {
          const remaining = Math.max(0, current[turn] - elapsed)
          if (remaining === 0) {
            const winner: '1-0' | '0-1' = turn === 'w' ? '0-1' : '1-0'
            setResult({ code: winner, reason: `${turn === 'w' ? 'White' : 'Black'} flagged on time` })
            playChessSound(sound, 'gameEnd')
          }
          return { ...current, [turn]: remaining }
        })
        return now
      })
    }, 100)
    return () => window.clearInterval(timer)
  }, [timed, started, result, turn, sound])

  function resetGame(nextPace: PaceKey = pace) {
    setPace(nextPace)
    setStudy(createStudy(undefined, { Event: 'Pass & Play', White: 'White', Black: 'Black' }))
    setCursor('root')
    setClocks({ w: PACES[nextPace].initialMs, b: PACES[nextPace].initialMs })
    setLastTick(undefined)
    setResult(undefined)
    setSavedNotice('')
  }

  function handleMove(input: MoveInput) {
    if (result) return
    try {
      const added = addMoves(study, cursor, [input])
      const nextNode = added.study.nodes[added.cursor]
      const nextBoard = openPosition(nextNode.fen, nextNode.chess960)
      const mover = turn

      if (timed && PACES[pace].incrementMs > 0 && started) {
        setClocks((current) => ({ ...current, [mover]: current[mover] + PACES[pace].incrementMs }))
      }
      if (lastTick) setLastTick(performance.now())

      let nextResult: { code: '1-0' | '0-1' | '1/2-1/2'; reason: string } | undefined
      if (nextBoard.isCheckmate()) {
        nextResult = { code: mover === 'w' ? '1-0' : '0-1', reason: `Checkmate — ${mover === 'w' ? 'White' : 'Black'} wins` }
      } else if (nextBoard.isStalemate()) {
        nextResult = { code: '1/2-1/2', reason: 'Draw by stalemate' }
      } else if (nextBoard.isInsufficientMaterial()) {
        nextResult = { code: '1/2-1/2', reason: 'Draw by insufficient material' }
      } else if (nextBoard.isThreefoldRepetition() || nextBoard.isDrawByFiftyMoves()) {
        nextResult = { code: '1/2-1/2', reason: 'Draw' }
      }

      const finalStudy: Study = nextResult
        ? { ...added.study, result: nextResult.code, headers: { ...added.study.headers, Result: nextResult.code } }
        : added.study
      setStudy(finalStudy)
      setCursor(added.cursor)
      if (nextResult) {
        setResult(nextResult)
        playChessSound(sound, 'gameEnd')
      } else if (nextNode.san) {
        moveSound(sound, { san: nextNode.san })
      }
    } catch {
      // Ignore illegal moves
    }
  }

  function takeBack() {
    if (!node.parent || result) return
    setCursor(node.parent)
  }

  function finishWith(code: '1-0' | '0-1' | '1/2-1/2', reason: string) {
    const finalStudy: Study = { ...study, result: code, headers: { ...study.headers, Result: code } }
    setStudy(finalStudy)
    setResult({ code, reason })
    playChessSound(sound, 'gameEnd')
  }

  async function saveGame() {
    await onSave(study, 'w')
    setSavedNotice('Game saved to your library.')
  }

  return (
    <div className="pnp-grid">
      <section className="board-workbench pnp-board-col" aria-label="Pass and play chessboard">
        <PlayerRow
          color={topColor}
          name={topColor === 'w' ? 'White' : 'Black'}
          active={!result && turn === topColor}
          clockMs={clocks[topColor]}
          timed={timed}
          captures={material.captured[topColor]}
          lead={(topColor === 'w' ? 1 : -1) * material.balance}
        />
        <div className="pnp-board-wrap">
          <StudyBoard
            id="pass-and-play"
            label="Two-player pass and play chessboard"
            node={node}
            flipped={flipped}
            interactive={!result}
            play={handleMove}
          />
        </div>
        <PlayerRow
          color={bottomColor}
          name={bottomColor === 'w' ? 'White' : 'Black'}
          active={!result && turn === bottomColor}
          clockMs={clocks[bottomColor]}
          timed={timed}
          captures={material.captured[bottomColor]}
          lead={(bottomColor === 'w' ? 1 : -1) * material.balance}
        />
      </section>

      <aside className="pnp-side-col" aria-label="Pass and play controls">
        <section className="panel pnp-controls-panel">
          <div className="pnp-panel-head">
            <Users size={18} aria-hidden="true" />
            <div>
              <h2>Pass &amp; Play (2 Players)</h2>
              <p>{result ? result.reason : `${turn === 'w' ? 'White' : 'Black'} to move`}</p>
            </div>
          </div>

          <div className="pnp-pace-pills" role="group" aria-label="Time control">
            {(Object.keys(PACES) as PaceKey[]).map((key) => (
              <button
                key={key}
                type="button"
                aria-pressed={pace === key}
                disabled={started && !result}
                onClick={() => resetGame(key)}
              >
                {PACES[key].label}
              </button>
            ))}
          </div>

          <div className="pnp-toggles">
            <label className="checkbox-label">
              <input type="checkbox" checked={autoFlip} onChange={(event) => setAutoFlip(event.target.checked)} />
              <span>Auto-flip board after each move</span>
            </label>
            <button type="button" className="button quiet" onClick={() => setManualFlip((f) => !f)}>
              <ArrowDownUp size={15} /> Flip
            </button>
          </div>

          <div className="pnp-action-row">
            {!result ? (
              <>
                <button type="button" className="button secondary" disabled={!node.parent} onClick={takeBack}>
                  <RotateCcw size={15} /> Take back
                </button>
                <button type="button" className="button secondary" disabled={!started} onClick={() => finishWith('1/2-1/2', 'Draw by mutual agreement')}>
                  <Handshake size={15} /> Agree draw
                </button>
                <button type="button" className="button quiet" disabled={!started} onClick={() => finishWith(turn === 'w' ? '0-1' : '1-0', `${turn === 'w' ? 'White' : 'Black'} resigned`)}>
                  <Flag size={15} /> Resign
                </button>
              </>
            ) : (
              <>
                <button type="button" className="button primary" disabled={!started} onClick={() => onReview(study, 'w')}>
                  <ChartNoAxesColumnIncreasing size={16} /> Game Review
                </button>
                <button type="button" className="button secondary" onClick={() => void saveGame()}>
                  <BookmarkPlus size={15} /> Save game
                </button>
                <button type="button" className="button secondary" onClick={() => resetGame(pace)}>
                  <RotateCcw size={15} /> Rematch
                </button>
              </>
            )}
          </div>
          {savedNotice && <p className="field-hint" role="status">{savedNotice}</p>}
        </section>

        <MoveList study={study} cursor={cursor} onSelect={setCursor} onExample={() => resetGame(pace)} />
      </aside>
    </div>
  )
}
