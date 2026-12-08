import { useRef, useState, type FormEvent } from 'react'
import { Check, Clipboard, Download, FileUp } from 'lucide-react'
import { Dialog } from './Dialog'
import { exportPgn, importPgn } from '../lib/pgn'
import { createStudy, type Study } from '../lib/study'

type Format = 'PGN' | 'FEN'
const formats: Format[] = ['PGN', 'FEN']

function FormatPicker({ format, setFormat }: { format: Format; setFormat: (format: Format) => void }) {
  return (
    <div className="segmented" role="group" aria-label="Notation format">
      {formats.map((value) => <button key={value} type="button" aria-pressed={format === value} onClick={() => setFormat(value)}>{value}</button>)}
    </div>
  )
}

export function ImportDialog({ onClose, onLoad }: { onClose: () => void; onLoad: (study: Study) => void }) {
  const [format, setFormat] = useState<Format>('PGN')
  const [input, setInput] = useState('')
  const [error, setError] = useState('')
  const [fileName, setFileName] = useState('')
  const [games, setGames] = useState<Study[]>()
  const [gameIndex, setGameIndex] = useState(0)
  const upload = useRef<HTMLInputElement>(null)

  function reset(nextFormat: Format, value = '') {
    setFormat(nextFormat)
    setInput(value)
    setFileName('')
    setGames(undefined)
    setError('')
  }

  async function read(file?: File) {
    if (!file) return
    try {
      reset(file.name.toLowerCase().endsWith('.fen') ? 'FEN' : 'PGN', await file.text())
      setFileName(file.name)
    } catch {
      setError('The file could not be read. Try pasting the notation instead.')
    }
  }

  function submit(event: FormEvent) {
    event.preventDefault()
    setError('')
    try {
      if (format === 'FEN') {
        if (!input.trim()) throw new Error('Paste the FEN for the position you want to load.')
        onLoad(createStudy(input))
        return
      }
      if (games) {
        onLoad(games[gameIndex])
        return
      }
      const parsed = importPgn(input)
      if (parsed.length === 1) onLoad(parsed[0])
      else {
        setGameIndex(0)
        setGames(parsed)
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Check the notation and try again.')
    }
  }

  return (
    <Dialog title="Import game or position" subtitle="Use PGN for a game or FEN for a single position." onClose={onClose}>
      <form onSubmit={submit}>
        <FormatPicker format={format} setFormat={(next) => next !== format && reset(next)} />
        <label className="field notation-field">
          <span>{format} notation</span>
          <textarea spellCheck={false} value={input} onChange={(event) => { setInput(event.target.value); setGames(undefined); setError(''); setFileName('') }} rows={format === 'PGN' ? 7 : 4} placeholder={format === 'PGN' ? '1. e4 e5 2. Nf3 Nc6 *' : 'Paste a FEN string'} />
        </label>
        <div className="upload-row">
          <input ref={upload} type="file" accept=".pgn,.fen,.txt,text/plain,application/x-chess-pgn" hidden onChange={(event) => {
            void read(event.target.files?.[0])
            event.target.value = ''
          }} />
          <button type="button" className="button secondary" onClick={() => upload.current?.click()}><FileUp size={16} /> Choose file</button>
          {fileName && <span className="file-name">{fileName}</span>}
        </div>
        {games && (
          <label className="field game-choice">
            <span>Choose one of {games.length} games</span>
            <select value={gameIndex} onChange={(event) => setGameIndex(Number(event.target.value))}>
              {games.map((game, index) => <option key={index} value={index}>{index + 1}. {game.headers.White && game.headers.Black ? `${game.headers.White} vs ${game.headers.Black}` : game.headers.Event || 'Untitled game'}</option>)}
            </select>
          </label>
        )}
        {error && <p className="form-error" role="alert">{error}</p>}
        <div className="dialog-actions">
          <button type="button" className="button secondary" onClick={onClose}>Cancel</button>
          <button type="submit" className="button primary">{format === 'FEN' ? 'Load position' : games ? 'Load selected game' : 'Load game'}</button>
        </div>
      </form>
    </Dialog>
  )
}

export function ExportDialog({ study, fen, onClose }: { study: Study; fen: string; onClose: () => void }) {
  const [format, setFormat] = useState<Format>('PGN')
  const [copyStatus, setCopyStatus] = useState<'ready' | 'copied' | 'selected'>('ready')
  const field = useRef<HTMLTextAreaElement>(null)
  const data = format === 'PGN' ? exportPgn(study) : fen

  async function copy() {
    try {
      await navigator.clipboard.writeText(data)
      setCopyStatus('copied')
    } catch {
      field.current?.focus()
      field.current?.select()
      setCopyStatus('selected')
    }
  }

  function download() {
    const url = URL.createObjectURL(new Blob([`${data}\n`], { type: 'text/plain;charset=utf-8' }))
    const link = document.createElement('a')
    link.href = url
    link.download = `chess-studio.${format.toLowerCase()}`
    link.click()
    window.setTimeout(() => URL.revokeObjectURL(url), 1000)
  }

  return (
    <Dialog title="Export notation" subtitle={format === 'PGN' ? 'PGN includes the entire game and its variations.' : 'FEN captures the position currently on the board.'} onClose={onClose}>
      <FormatPicker format={format} setFormat={(next) => { setFormat(next); setCopyStatus('ready') }} />
      <label className="field notation-field">
        <span>{format} notation</span>
        <textarea ref={field} value={data} readOnly rows={format === 'PGN' ? 7 : 4} />
      </label>
      {copyStatus === 'selected' && <p className="field-hint" role="status">Notation selected. Use your device’s copy shortcut.</p>}
      <div className="dialog-actions">
        <button type="button" className="button secondary" onClick={download}><Download size={16} /> Download {format}</button>
        <button type="button" className="button primary" onClick={() => void copy()}>{copyStatus === 'copied' ? <Check size={16} /> : <Clipboard size={16} />}{copyStatus === 'copied' ? 'Copied' : `Copy ${format}`}</button>
      </div>
    </Dialog>
  )
}
