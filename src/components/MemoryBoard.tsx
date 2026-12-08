import { useEffect, useMemo, useState } from 'react'
import type { Color, PieceSymbol, Square } from 'chess.js'
import { ArrowRight, Check, Eye, EyeOff, RotateCcw, Sparkles, Timer, Trash2 } from 'lucide-react'
import { Chessboard } from 'react-chessboard'
import { CURATED_PUZZLES } from '../data/puzzles'
import { playChessSound } from '../lib/audio'
import { openPosition } from '../lib/chess960'
import { PieceArt } from './Board'
import './trainingModes.css'

type PalettePiece = `${Color}${PieceSymbol}`

const PALETTE: readonly PalettePiece[] = [
  'wk', 'wq', 'wr', 'wb', 'wn', 'wp',
  'bk', 'bq', 'br', 'bb', 'bn', 'bp',
]

const STUDY_SECONDS = [5, 8, 12] as const

function extractPieceMap(fen: string): Map<Square, PalettePiece> {
  const map = new Map<Square, PalettePiece>()
  const board = openPosition(fen)
  for (const row of board.board()) {
    for (const cell of row) {
      if (cell) map.set(cell.square, `${cell.color}${cell.type}` as PalettePiece)
    }
  }
  return map
}

function mapToBoardObject(pieces: Map<Square, PalettePiece>): Record<string, { pieceType: string }> {
  const obj: Record<string, { pieceType: string }> = {}
  for (const [sq, p] of pieces.entries()) {
    obj[sq] = { pieceType: `${p[0]}${p[1].toUpperCase()}` }
  }
  return obj
}

export function MemoryBoard({ sound }: { sound: boolean }) {
  const [studySec, setStudySec] = useState<(typeof STUDY_SECONDS)[number]>(8)
  const [puzzleIdx, setPuzzleIdx] = useState(0)
  const [phase, setPhase] = useState<'memorize' | 'reconstruct' | 'graded'>('memorize')
  const [timeLeft, setTimeLeft] = useState<number>(studySec)
  const [brush, setBrush] = useState<PalettePiece | 'erase'>('wk')
  const [placed, setPlaced] = useState<Map<Square, PalettePiece>>(() => new Map())

  const puzzle = CURATED_PUZZLES[puzzleIdx % CURATED_PUZZLES.length]
  const targetMap = useMemo(() => extractPieceMap(puzzle.fen), [puzzle.fen])

  useEffect(() => {
    if (phase !== 'memorize') return
    setTimeLeft(studySec)
    const interval = window.setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 1) {
          window.clearInterval(interval)
          setPhase('reconstruct')
          return 0
        }
        return prev - 1
      })
    }, 1000)
    return () => window.clearInterval(interval)
  }, [phase, puzzleIdx, studySec])

  function startPuzzle(nextIndex: number) {
    setPuzzleIdx(nextIndex)
    setPlaced(new Map())
    setPhase('memorize')
  }

  function handleSquareClick(square: string) {
    if (phase !== 'reconstruct') return
    const sq = square as Square
    setPlaced((prev) => {
      const next = new Map(prev)
      if (brush === 'erase' || next.get(sq) === brush) {
        next.delete(sq)
      } else {
        next.set(sq, brush)
      }
      return next
    })
  }

  const grade = useMemo(() => {
    if (phase !== 'graded') return undefined
    let exact = 0
    for (const [sq, expected] of targetMap.entries()) {
      if (placed.get(sq) === expected) exact++
    }
    let extraWrong = 0
    for (const [sq, actual] of placed.entries()) {
      if (targetMap.get(sq) !== actual) extraWrong++
    }
    const total = targetMap.size
    const scorePct = Math.max(0, Math.round((100 * (exact - extraWrong * 0.25)) / Math.max(1, total)))
    return { exact, total, extraWrong, scorePct }
  }, [phase, targetMap, placed])

  function submitReconstruction() {
    setPhase('graded')
    let exact = 0
    for (const [sq, expected] of targetMap.entries()) {
      if (placed.get(sq) === expected) exact++
    }
    playChessSound(sound, exact >= targetMap.size - 1 ? 'brilliant' : 'correct')
  }

  const squareStyles = useMemo(() => {
    if (phase !== 'graded') return undefined
    const styles: Record<string, React.CSSProperties> = {}
    for (const [sq, expected] of targetMap.entries()) {
      const got = placed.get(sq)
      styles[sq] = got === expected
        ? { boxShadow: 'inset 0 0 0 3px #16a34a' }
        : { boxShadow: 'inset 0 0 0 3px #dc2626' }
    }
    return styles
  }, [phase, targetMap, placed])

  const boardPosition = phase === 'memorize'
    ? puzzle.fen
    : mapToBoardObject(placed)

  return (
    <div className="workspace-grid practice-grid">
      <section className="board-workbench" aria-label="Memory Board visualization">
        <div className="board-topline">
          <div className="turn-status">
            {phase === 'memorize' ? <Eye size={16} /> : <EyeOff size={16} />}
            <strong>
              {phase === 'memorize'
                ? `Memorize all ${targetMap.size} pieces!`
                : phase === 'reconstruct'
                  ? `Reconstruct (${placed.size}/${targetMap.size} placed)`
                  : `Result: ${grade?.exact}/${grade?.total} exact (${grade?.scorePct}%)`}
            </strong>
          </div>
          {phase === 'memorize' && (
            <span className="sprint-timer" data-low={timeLeft <= 3}>
              <Timer size={15} /> {timeLeft}s
            </span>
          )}
        </div>
        <div className="board-surface">
          <Chessboard
            options={{
              id: 'memory-board',
              position: boardPosition,
              allowDragging: false,
              allowDrawingArrows: false,
              lightSquareStyle: { backgroundColor: 'var(--board-light)' },
              darkSquareStyle: { backgroundColor: 'var(--board-dark)' },
              squareStyles,
              onSquareClick: ({ square }) => handleSquareClick(square),
            }}
          />
        </div>
      </section>

      <aside className="analysis-sidebar">
        <section className="panel training-panel" aria-labelledby="memory-board-heading">
          <div className="panel-heading">
            <div className="panel-title">
              <span className="panel-icon"><Sparkles size={17} /></span>
              <div>
                <h2 id="memory-board-heading">Memory Board Lab</h2>
                <p>Train chunking and board visualization like titled players</p>
              </div>
            </div>
          </div>

          <div className="training-body">
            <div className="memory-duration-row">
              <small>Study time</small>
              <div className="segmented" role="group" aria-label="Study duration">
                {STUDY_SECONDS.map((s) => (
                  <button key={s} type="button" aria-pressed={studySec === s} onClick={() => setStudySec(s)}>
                    {s}s
                  </button>
                ))}
              </div>
            </div>

            {phase === 'memorize' && (
              <>
                <p className="training-feedback">
                  Look at the pawn structure, king positions, and piece relationships. Click “Ready now” to hide early!
                </p>
                <button type="button" className="button primary" onClick={() => setPhase('reconstruct')}>
                  Hide pieces &amp; reconstruct
                </button>
              </>
            )}

            {phase === 'reconstruct' && (
              <>
                <div className="memory-palette" role="group" aria-label="Piece placement palette">
                  {PALETTE.map((code) => (
                    <button
                      key={code}
                      type="button"
                      className="memory-palette-btn"
                      aria-pressed={brush === code}
                      aria-label={`Place ${code[0] === 'w' ? 'White' : 'Black'} ${code[1]}`}
                      onClick={() => setBrush(code)}
                    >
                      <PieceArt color={code[0] as Color} piece={code[1] as PieceSymbol} />
                    </button>
                  ))}
                  <button
                    type="button"
                    className="memory-palette-btn"
                    aria-pressed={brush === 'erase'}
                    aria-label="Erase square"
                    onClick={() => setBrush('erase')}
                  >
                    <Trash2 size={16} />
                  </button>
                </div>
                <div className="analysis-game-actions">
                  <button type="button" className="button primary" onClick={submitReconstruction}>
                    <Check size={15} /> Check reconstruction
                  </button>
                  <button type="button" className="button quiet" onClick={() => setPlaced(new Map())}>
                    Clear board
                  </button>
                </div>
              </>
            )}

            {phase === 'graded' && grade && (
              <div className="gm-summary-box">
                <h3>{grade.scorePct}% Board Memory</h3>
                <p>{grade.exact} of {grade.total} pieces placed on their exact square{grade.extraWrong > 0 ? ` (${grade.extraWrong} misplaced)` : ''}.</p>
                <div className="analysis-game-actions">
                  <button type="button" className="button primary" onClick={() => startPuzzle(puzzleIdx + 1)}>
                    Next position <ArrowRight size={15} />
                  </button>
                  <button type="button" className="button secondary" onClick={() => startPuzzle(puzzleIdx)}>
                    <RotateCcw size={15} /> Retry same
                  </button>
                </div>
              </div>
            )}
          </div>
        </section>
      </aside>
    </div>
  )
}
