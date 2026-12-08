import { useState } from 'react'
import { DEFAULT_POSITION, type Color, type Piece, type PieceSymbol, type Square } from 'chess.js'
import { Eraser } from 'lucide-react'
import { type Castling, canCastle, editorBoard, editorFromFen, editorToFen, pieceNames, type EditorPosition } from '../lib/position'
import { Dialog } from './Dialog'
import { BoardSurface, PieceArt } from './Board'

const pieces: PieceSymbol[] = ['k', 'q', 'r', 'b', 'n', 'p']
const colors: Color[] = ['w', 'b']
const rights = ['K', 'Q', 'k', 'q'] as const
const empty = { pieces: {}, turn: 'w', castling: '', enPassant: '-', halfmove: 0, fullmove: 1 } satisfies EditorPosition

export function PositionEditor({ fen, flipped, onClose, onApply }: {
  fen: string; flipped: boolean; onClose: () => void; onApply: (fen: string) => void
}) {
  const [draft, setDraft] = useState(() => editorFromFen(fen))
  const [tool, setTool] = useState<Piece | 'erase'>()
  const [source, setSource] = useState<Square>()
  const [error, setError] = useState('')
  const update = (next: EditorPosition) => { setDraft(next); setError('') }

  function updatePieces(next: EditorPosition['pieces']) {
    const castling = rights.filter((right) => draft.castling.includes(right) && canCastle(next, right)).join('')
    update({ ...draft, pieces: next, castling, enPassant: '-' })
  }

  function move(from: Square, to: Square | null) {
    const piece = draft.pieces[from]
    if (!piece || from === to) return false
    const next = { ...draft.pieces }
    delete next[from]
    if (to) next[to] = piece
    updatePieces(next)
    setSource(undefined)
    return true
  }

  function click(square: Square) {
    if (tool === 'erase') {
      const next = { ...draft.pieces }
      delete next[square]
      updatePieces(next)
    } else if (tool) updatePieces({ ...draft.pieces, [square]: tool })
    else if (!source) setSource(draft.pieces[square] ? square : undefined)
    else if (source === square) setSource(undefined)
    else move(source, square)
  }

  function reset(position: EditorPosition) {
    update(position)
    setTool(undefined)
    setSource(undefined)
  }

  return (
    <Dialog title="Set up position" subtitle="Choose a piece and click a square, or drag pieces already on the board." onClose={onClose} className="editor-dialog">
      <form onSubmit={(event) => {
        event.preventDefault()
        try { onApply(editorToFen(draft)) } catch (cause) { setError(cause instanceof Error ? cause.message : 'Check the position.') }
      }}>
        <div className="editor-layout">
          <BoardSurface label="Position editor board" selected={source} options={{
            id: 'editor', position: editorBoard(draft), boardOrientation: flipped ? 'black' : 'white', showAnimations: false,
            allowDragOffBoard: true,
            onSquareClick: ({ square }) => click(square as Square),
            onSquareRightClick: ({ square }) => move(square as Square, null),
            onPieceDrop: ({ sourceSquare, targetSquare }) => move(sourceSquare as Square, targetSquare as Square | null),
          }} />
          <div className="editor-options">
            <div className="palette" role="group" aria-label="Piece palette">
              {colors.flatMap((color) => pieces.map((piece) => (
                <button key={`${color}${piece}`} className="palette-piece" type="button"
                  title={`${color === 'w' ? 'White' : 'Black'} ${pieceNames[piece]}`}
                  aria-label={`${color === 'w' ? 'White' : 'Black'} ${pieceNames[piece]}`}
                  aria-pressed={tool !== 'erase' && tool?.type === piece && tool.color === color}
                  onClick={() => { setTool(tool !== 'erase' && tool?.type === piece && tool.color === color ? undefined : { color, type: piece }); setSource(undefined) }}>
                  <PieceArt color={color} piece={piece} />
                </button>
              )))}
            </div>
            <div className="editor-tools">
              <button className="button secondary" type="button" aria-pressed={tool === 'erase'} onClick={() => { setTool(tool === 'erase' ? undefined : 'erase'); setSource(undefined) }}><Eraser size={16} /> Eraser</button>
              <button className="button secondary" type="button" onClick={() => reset(empty)}>Clear</button>
              <button className="button secondary" type="button" onClick={() => reset(editorFromFen(DEFAULT_POSITION))}>Reset</button>
            </div>
            <label className="field"><span>Side to move</span><select value={draft.turn} onChange={(event) => update({ ...draft, turn: event.target.value as Color, enPassant: '-' })}><option value="w">White</option><option value="b">Black</option></select></label>
            <fieldset className="castling-options">
              <legend>Castling rights</legend>
              {rights.map((right, index) => (
                <label key={right} className="checkbox-label"><input type="checkbox" checked={draft.castling.includes(right)} disabled={!canCastle(draft.pieces, right)} onChange={(event) => {
                  update({ ...draft, castling: event.target.checked ? draft.castling + right : draft.castling.replace(right, '') })
                }} />{index < 2 ? 'White' : 'Black'} {index % 2 === 0 ? 'O-O' : 'O-O-O'}</label>
              ))}
            </fieldset>
            <details className="editor-details">
              <summary>Position counters</summary>
              <div className="settings-grid">
                <label className="field"><span>En passant</span><input value={draft.enPassant} placeholder="e.g. e3" maxLength={2} onChange={(event) => update({ ...draft, enPassant: event.target.value.trim().toLowerCase() })} /></label>
                <label className="field"><span>Halfmove clock</span><input type="number" min="0" value={draft.halfmove} onChange={(event) => update({ ...draft, halfmove: Number(event.target.value) })} /></label>
                <label className="field"><span>Fullmove</span><input type="number" min="1" value={draft.fullmove} onChange={(event) => update({ ...draft, fullmove: Number(event.target.value) })} /></label>
              </div>
            </details>
          </div>
        </div>
        {error && <p className="form-error" role="alert">{error}</p>}
        <div className="dialog-actions"><button className="button secondary" type="button" onClick={onClose}>Cancel</button><button className="button primary" type="submit">Apply position</button></div>
      </form>
    </Dialog>
  )
}
