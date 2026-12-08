import { useEffect, useRef, useState, type FormEvent } from 'react'
import { FileUp, LoaderCircle } from 'lucide-react'
import { Dialog } from './Dialog'
import { importPublicGames, importSourceNames, localGamesFromPgn, type ImportSource } from '../lib/importers'
import type { LibraryGame } from '../lib/library'
import type { LibraryImportCounts } from '../db/local'

type Method = ImportSource | 'pgn'
const methods: { id: Method; label: string }[] = [
  { id: 'chesscom', label: importSourceNames.chesscom },
  { id: 'lichess', label: importSourceNames.lichess },
  { id: 'pgn', label: 'PGN file or text' },
]

type Props = {
  autoReview: boolean
  onAutoReview: (enabled: boolean) => void
  onImport: (games: LibraryGame[]) => Promise<LibraryImportCounts>
  onFinished: (message: string) => void
  onClose: () => void
}

export function LibraryImportDialog({ autoReview, onAutoReview, onImport, onFinished, onClose }: Props) {
  const [method, setMethod] = useState<Method>('chesscom')
  const [usernames, setUsernames] = useState<Record<Method, string>>({ chesscom: '', lichess: '', pgn: '' })
  const [limit, setLimit] = useState(25)
  const [pgn, setPgn] = useState('')
  const [fileName, setFileName] = useState('')
  const [busy, setBusy] = useState(false)
  const [feedback, setFeedback] = useState<{ message: string; error: boolean }>()
  const upload = useRef<HTMLInputElement>(null)
  const active = useRef<AbortController | null>(null)

  useEffect(() => () => active.current?.abort(), [])

  async function loadFile(file?: File) {
    if (!file) return
    setFeedback(undefined)
    try {
      setPgn(await file.text())
      setFileName(file.name)
    } catch {
      setFeedback({ error: true, message: 'The PGN file could not be read. You can paste its text instead.' })
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (active.current) return
    setFeedback(undefined)
    setBusy(true)
    const controller = new AbortController()
    active.current = controller
    try {
      const batch = method === 'pgn'
        ? { games: localGamesFromPgn(pgn, usernames.pgn), skipped: 0, warning: undefined }
        : await importPublicGames(method, usernames[method], limit, { signal: controller.signal })
      controller.signal.throwIfAborted()
      const { added, refreshed, duplicates } = batch.games.length ? await onImport(batch.games) : { added: 0, refreshed: 0, duplicates: 0 }
      controller.signal.throwIfAborted()
      const lines = []
      if (added) lines.push(`Imported ${added} ${added === 1 ? 'game' : 'games'}.`)
      if (refreshed) lines.push(`Updated Chess.com accuracy for ${refreshed} ${refreshed === 1 ? 'game' : 'games'}.`)
      if (duplicates) lines.push(`${duplicates} ${duplicates === 1 ? 'game was' : 'games were'} already in your library.`)
      if (batch.skipped) lines.push(`Skipped ${batch.skipped} unsupported or unreadable ${batch.skipped === 1 ? 'game' : 'games'}.`)
      if (batch.warning) lines.push(batch.warning)
      const message = lines.join(' ') || 'No finished standard chess games were found.'
      if (added) onFinished(message)
      else setFeedback({ error: false, message })
    } catch (cause) {
      if (!controller.signal.aborted) setFeedback({ error: true, message: cause instanceof Error ? cause.message : 'Could not import these games.' })
    } finally {
      active.current = null
      if (!controller.signal.aborted) setBusy(false)
    }
  }

  return (
    <Dialog title="Import games" subtitle="Fetch recent public games or add a PGN collection." onClose={() => { active.current?.abort(); onClose() }}>
      <form onSubmit={(event) => void submit(event)}>
        <div className="segmented library-import-method" role="group" aria-label="Game import source">
          {methods.map((option) => (
            <button type="button" key={option.id} aria-pressed={method === option.id} disabled={busy} onClick={() => { setMethod(option.id); setFeedback(undefined) }}>{option.label}</button>
          ))}
        </div>
        <div className="library-form-grid">
          <label className="field">
            <span>{method === 'pgn' ? 'Your username (optional)' : `${importSourceNames[method]} username`}</span>
            <input type="text" value={usernames[method]} autoComplete="off" autoCapitalize="none" spellCheck={false} disabled={busy} required={method !== 'pgn'} onChange={(event) => setUsernames((current) => ({ ...current, [method]: event.target.value }))} />
          </label>
          {method !== 'pgn' && (
            <label className="field">
              <span>Recent games</span>
              <select value={limit} disabled={busy} onChange={(event) => setLimit(Number(event.target.value))}>
                {[10, 25, 50, 100].map((value) => <option key={value} value={value}>{value} games</option>)}
              </select>
            </label>
          )}
        </div>
        {method === 'pgn' && (
          <>
            <label className="field notation-field library-pgn-field">
              <span>PGN notation</span>
              <textarea rows={6} value={pgn} required disabled={busy} onChange={(event) => { setPgn(event.target.value); setFileName('') }} spellCheck={false} placeholder="1. e4 e5 2. Nf3 Nc6 *" />
            </label>
            <div className="upload-row">
              <input ref={upload} type="file" accept=".pgn,.txt,text/plain,application/x-chess-pgn" hidden onChange={(event) => { void loadFile(event.target.files?.[0]); event.target.value = '' }} />
              <button type="button" className="button secondary" disabled={busy} onClick={() => upload.current?.click()}><FileUp size={16} /> Choose PGN file</button>
              {fileName && <span className="file-name">{fileName}</span>}
            </div>
          </>
        )}
        <div className="library-auto-review">
          <label><input type="checkbox" checked={autoReview} disabled={busy} onChange={(event) => onAutoReview(event.target.checked)} /> Auto-review newly imported games</label>
          <p>Run Stockfish in the background while you use the app.</p>
        </div>
        {feedback && <p className={feedback.error ? 'form-error' : 'library-import-feedback'} role={feedback.error ? 'alert' : 'status'}>{feedback.message}</p>}
        <div className="dialog-actions">
          <button type="button" className="button secondary" onClick={() => { active.current?.abort(); onClose() }}>Cancel</button>
          <button type="submit" className="button primary" disabled={busy}>
            {busy && <LoaderCircle size={16} className="library-spinner" aria-hidden="true" />}
            {busy ? 'Importing…' : 'Add games'}
          </button>
        </div>
      </form>
    </Dialog>
  )
}
