import { createContext, useContext, useEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import type { Color, PieceSymbol, Square } from 'chess.js'
import { Chessboard, defaultArrowOptions, type ChessboardOptions } from 'react-chessboard'
import { markColors, type BoardMarks } from '../lib/analysisStudy'
import { files, pieceNames } from '../lib/position'
import { defaultBoardDisplay } from '../lib/preferences'
import { openPosition, type PositionMove } from '../lib/chess960'
import type { MoveInput, StudyNode } from '../lib/study'
import { Dialog } from './Dialog'
import { getPieceSet } from './pieceSets'

const directions: Record<string, [number, number]> = {
  ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1],
}

export const BoardDisplayContext = createContext(defaultBoardDisplay)
const animationDurations = { off: 0, fast: 80, smooth: 125, slow: 240 }

export type StudyBoardMarks = BoardMarks & {
  positionKey: string
  mode?: 'arrow' | 'square'
  onMark: (from: Square, to: Square) => void
}

export function studyBoardArrows(
  bestMove?: string,
  threatMove?: string,
  marks?: StudyBoardMarks,
  extraArrows?: NonNullable<ChessboardOptions['arrows']>,
) {
  const arrows: NonNullable<ChessboardOptions['arrows']> = marks?.arrows.map(({ from, to, color }) => (
    { startSquare: from, endSquare: to, color: markColors[color].value }
  )) ?? []
  if (extraArrows?.length) arrows.push(...extraArrows)
  if (bestMove) arrows.push({ startSquare: bestMove.slice(0, 2), endSquare: bestMove.slice(2, 4), color: '#efb767' })
  if (threatMove) arrows.push({ startSquare: threatMove.slice(0, 2), endSquare: threatMove.slice(2, 4), color: '#ef707b' })
  return arrows
}

function squareAt(target: EventTarget | null) {
  return target instanceof Element ? target.closest<HTMLElement>('[data-square]')?.dataset.square as Square | undefined : undefined
}

export function BoardSurface({ options, selected, targets, last, check, label, annotation, marks, blindfold = false, onRightClick }: {
  options: ChessboardOptions
  selected?: Square
  targets?: Set<Square>
  last?: [Square, Square]
  check?: Square
  label: string
  annotation?: { square: Square; label: string; marker: ReactNode }
  marks?: StudyBoardMarks
  blindfold?: boolean
  onRightClick?: () => void
}) {
  const [focus, setFocus] = useState<string>('e2')
  const [markStart, setMarkStart] = useState<{ square: Square; positionKey: string }>()
  const surface = useRef<HTMLDivElement>(null)
  const rightStart = useRef<Square | undefined>(undefined)
  const orientation = options.boardOrientation === 'black' ? -1 : 1
  const display = useContext(BoardDisplayContext)
  const coordinates = options.showNotation === undefined ? display.coordinates : options.showNotation ? 'inside' : 'hidden'
  const duration = animationDurations[display.animation]
  const rankLabels = orientation === 1 ? '87654321' : '12345678'
  const fileLabels = orientation === 1 ? files : [...files].reverse()
  const origin = marks?.mode === 'arrow' && markStart?.positionKey === marks.positionKey ? markStart?.square : undefined

  useEffect(() => {
    const board = surface.current!
    function mutePieceTabStops() {
      // The square owns keyboard navigation. The library's piece remains a pointer drag target.
      for (const piece of board.querySelectorAll<HTMLElement>('[aria-roledescription="draggable"]:not([tabindex="-1"])')) {
        piece.tabIndex = -1
        piece.setAttribute('aria-hidden', 'true')
      }
    }
    mutePieceTabStops()
    const observer = new MutationObserver(mutePieceTabStops)
    observer.observe(board, { childList: true, subtree: true })
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    setMarkStart(undefined)
    rightStart.current = undefined
  }, [marks?.mode, marks?.positionKey])

  function selectMark(square: Square) {
    if (marks?.mode === 'square') marks.onMark(square, square)
    if (marks?.mode === 'arrow') {
      if (origin) {
        setMarkStart(undefined)
        if (origin !== square) marks.onMark(origin, square)
      } else setMarkStart({ square, positionKey: marks.positionKey })
    }
  }

  function handleKey(event: KeyboardEvent<HTMLElement>, square: string, piece: { pieceType: string } | null) {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault()
      if (marks?.mode) selectMark(square as Square)
      else options.onSquareClick?.({ square, piece })
      return
    }
    const direction = directions[event.key]
    if (!direction || !event.currentTarget.matches(':focus-visible')) return
    const file = files.indexOf(square[0]) + direction[0] * orientation
    const rank = Number(square[1]) + direction[1] * orientation
    event.preventDefault()
    if (file < 0 || file > 7 || rank < 1 || rank > 8) return
    document.getElementById(`${options.id}-key-${files[file]}${rank}`)?.focus()
  }

  return (
    <div ref={surface} className="board-surface" role="group" aria-label={label} data-mark-mode={marks?.mode} data-coordinate-layout={coordinates} data-blindfold={blindfold || undefined}
      onPointerDownCapture={marks && ((event) => { if (event.button === 2) rightStart.current = squareAt(event.target) })}
      onPointerUpCapture={marks && ((event) => {
        if (event.button !== 2) return
        const from = rightStart.current
        const to = squareAt(event.target)
        rightStart.current = undefined
        if (from && to) marks.onMark(from, to)
      })}
      onPointerLeave={marks && (() => { rightStart.current = undefined })}
      onContextMenu={marks ? (event) => event.preventDefault() : onRightClick ? (event) => { event.preventDefault(); onRightClick() } : undefined}>
      <Chessboard options={{
        darkSquareStyle: { backgroundColor: 'var(--board-dark)' },
        lightSquareStyle: { backgroundColor: 'var(--board-light)' },
        darkSquareNotationStyle: { color: 'var(--board-dark-notation, #15191e)' },
        lightSquareNotationStyle: { color: '#3e4148' },
        alphaNotationStyle: { fontWeight: 750, fontSize: 'clamp(.54rem, 1.1vw, .75rem)', right: '6px', bottom: '3px' },
        numericNotationStyle: { fontWeight: 750, fontSize: 'clamp(.54rem, 1.1vw, .75rem)', left: '5px', top: '3px' },
        dropSquareStyle: { boxShadow: 'inset 0 0 0 3px #fff8' },
        allowDrawingArrows: false,
        pieces: getPieceSet(display.pieces),
        ...options,
        showNotation: coordinates === 'inside',
        animationDurationInMs: options.animationDurationInMs ?? duration,
        showAnimations: options.showAnimations !== false && duration > 0 && !window.matchMedia('(prefers-reduced-motion: reduce)').matches,
        onSquareClick: marks?.mode ? ({ square }) => selectMark(square as Square) : options.onSquareClick,
        squareRenderer: ({ piece, square, children }) => {
          const classes = ['board-square', square === selected && 'is-selected', display.highlightLastMove && last?.includes(square as Square) && 'was-played', square === check && 'in-check'].filter(Boolean).join(' ')
          const squareAnnotation = annotation?.square === square ? annotation : undefined
          const marked = marks?.squares.find((entry) => entry.square === square)
          const markColor = marked ? markColors[marked.color].value : origin === square ? '#ffffff' : undefined
          return (
            <div
              className={classes}
              id={`${options.id}-key-${square}`}
              role="button"
              tabIndex={focus === square ? 0 : -1}
              aria-label={`${square}${piece ? `, ${piece.pieceType[0] === 'w' ? 'White' : 'Black'} ${pieceNames[piece.pieceType[1].toLowerCase() as PieceSymbol]}` : ', empty'}${squareAnnotation ? `, ${squareAnnotation.label}` : ''}${marked ? ', marked' : ''}`}
              aria-pressed={selected === square || origin === square ? true : undefined}
              data-marked={marked ? 'true' : undefined}
              style={markColor ? { boxShadow: `inset 0 0 0 4px ${markColor}` } : undefined}
              onFocus={() => setFocus(square)}
              onKeyDown={(event) => handleKey(event, square, piece)}
            >
              {children}
              {squareAnnotation?.marker}
              {targets?.has(square as Square) && <span aria-hidden="true" className={piece ? 'capture-target' : 'legal-target'} />}
            </div>
          )
        },
      }} />
      {coordinates === 'edge' && <>
        <span className="board-coordinate-ranks" aria-hidden="true">{[...rankLabels].map((rank) => <span key={rank}>{rank}</span>)}</span>
        <span className="board-coordinate-files" aria-hidden="true">{[...fileLabels].map((file) => <span key={file}>{file}</span>)}</span>
      </>}
    </div>
  )
}

export function PieceArt({ color, piece }: { color: Color; piece: PieceSymbol }) {
  const { pieces } = useContext(BoardDisplayContext)
  const Art = getPieceSet(pieces)[`${color}${piece.toUpperCase()}`]
  return <span className="piece-art" aria-hidden="true"><Art /></span>
}

const moveTarget = (move: PositionMove) => move.lan.slice(2, 4) as Square

export function StudyBoard({ node, flipped, bestMove, play, id = 'study', interactive = true, label = 'Analysis chessboard',
  autoQueen = false, showLegalMoves = true, blindfold = false, premove, queuedMove, queuedMoves, marks, threatMove, annotation, extraArrows, squareStyles,
}: {
  node: StudyNode
  flipped: boolean
  bestMove?: string
  play: (move: MoveInput) => void
  id?: string
  interactive?: boolean
  label?: string
  autoQueen?: boolean
  showLegalMoves?: boolean
  blindfold?: boolean
  premove?: { color: Color; onQueue: (move: { from: Square; to: Square }) => void; onClear?: () => void }
  queuedMove?: { from: Square; to: Square }
  queuedMoves?: readonly { from: Square; to: Square }[]
  marks?: StudyBoardMarks
  threatMove?: string
  annotation?: { square: Square; label: string; marker: ReactNode }
  extraArrows?: NonNullable<ChessboardOptions['arrows']>
  squareStyles?: ChessboardOptions['squareStyles']
}) {
  const chess = useMemo(() => openPosition(node.fen, node.chess960), [node.fen, node.chess960])
  const [selection, setSelection] = useState<{ node: string; square: Square }>()
  const [promotion, setPromotion] = useState<{ from: Square; to: Square }>()
  const selected = selection?.node === node.id ? selection.square : undefined
  const turn = chess.turn()
  const targets = useMemo(() => selected ? new Set(chess.moves({ square: selected, verbose: true }).map(moveTarget)) : undefined, [chess, selected])

  useEffect(() => {
    setSelection(undefined)
    setPromotion(undefined)
  }, [node])

  function attempt(from: Square, to: Square) {
    if (!interactive) {
      if (premove && from !== to && chess.get(from)?.color === premove.color) {
        setSelection(undefined)
        premove.onQueue({ from, to })
      }
      return false
    }
    const legal = chess.moves({ square: from, verbose: true }).find((move) => moveTarget(move) === to)
    if (!legal) return false
    setSelection(undefined)
    if (legal.promotion) {
      if (autoQueen) {
        play({ from, to, promotion: 'q' })
        return true
      }
      setPromotion({ from, to })
      return false
    }
    play({ from, to })
    return true
  }

  function select(square: Square) {
    if (!interactive && !premove) return
    if (!interactive && premove) {
      const piece = chess.get(square)
      const eligibleRook = square[1] === (premove.color === 'w' ? '1' : '8') &&
        node.fen.split(' ')[2].includes(premove.color === 'w' ? square[0].toUpperCase() : square[0])
      const castle = node.chess960 && selected && chess.get(selected)?.type === 'k' && piece?.type === 'r' && eligibleRook
      if (selected && (castle || piece?.color !== premove.color)) attempt(selected, square)
      else if (piece?.color === premove.color) {
        setSelection(selected === square ? undefined : { node: node.id, square })
      }
      return
    }
    if (selected && targets?.has(square)) {
      attempt(selected, square)
      return
    }
    setSelection(chess.get(square)?.color === turn && selected !== square ? { node: node.id, square } : undefined)
  }

  const check = chess.isCheck() ? chess.findPiece({ type: 'k', color: turn })[0] : undefined
  const arrows = studyBoardArrows(bestMove, threatMove, marks, extraArrows)
  const premoveList = queuedMoves?.length ? queuedMoves : queuedMove ? [queuedMove] : []
  const premoveStyles = premoveList.length
    ? Object.fromEntries(premoveList.flatMap((move, idx) => [
      [move.from, { backgroundColor: idx === 0 ? 'rgba(220, 62, 62, 0.34)' : 'rgba(220, 62, 62, 0.22)', boxShadow: 'inset 0 0 0 2.5px rgba(220, 62, 62, 0.8)' }],
      [move.to, { backgroundColor: idx === 0 ? 'rgba(220, 62, 62, 0.42)' : 'rgba(220, 62, 62, 0.28)', boxShadow: 'inset 0 0 0 2.5px rgba(220, 62, 62, 0.85)' }],
    ]))
    : undefined
  const mergedSquareStyles = squareStyles && premoveStyles
    ? { ...squareStyles, ...premoveStyles }
    : premoveStyles ?? squareStyles

  return (
    <>
      <BoardSurface label={label} marks={marks} annotation={annotation} blindfold={blindfold} onRightClick={premove && premoveList.length ? premove.onClear : undefined} selected={interactive || premove ? selected : undefined} targets={interactive && showLegalMoves ? targets : undefined} check={check} last={node.from && node.to ? [node.from, node.to] : undefined} options={{
        id, position: node.fen, boardOrientation: flipped ? 'black' : 'white', allowDragging: interactive || !!premove,
        arrows,
        arrowOptions: { ...defaultArrowOptions, opacity: 0.82, arrowWidthDenominator: 6.2 },
        squareStyles: mergedSquareStyles,
        canDragPiece: ({ piece }) => piece.pieceType[0] === (premove?.color ?? turn),
        onPieceDrag: ({ square }) => square && setSelection({ node: node.id, square: square as Square }),
        onPieceDragCancel: () => setSelection(undefined),
        onPieceDrop: ({ sourceSquare, targetSquare }) => !!targetSquare && attempt(sourceSquare as Square, targetSquare as Square),
        onSquareClick: ({ square }) => select(square as Square),
      }} />
      {promotion && interactive && (
        <Dialog title="Promote pawn" onClose={() => setPromotion(undefined)} className="compact-dialog">
          <div className="promotion-list">
            {(['q', 'r', 'b', 'n'] as const).map((piece) => (
              <button key={piece} type="button" className="palette-piece" onClick={() => {
                play({ ...promotion, promotion: piece })
                setPromotion(undefined)
              }}>
                <PieceArt color={turn} piece={piece} /><span>{pieceNames[piece]}</span>
              </button>
            ))}
          </div>
        </Dialog>
      )}
    </>
  )
}
