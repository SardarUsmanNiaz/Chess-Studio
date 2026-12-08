import { useRef, useState } from 'react'
import { Download, FileUp, Volume2 } from 'lucide-react'
import { exportBackup, restoreBackup, type StudioBackup, type Workspace } from '../db/local'
import { playChessSound } from '../lib/audio'
import { parseBackup, serializeBackup } from '../lib/backup'
import { boardSizes, boardThemes, coordinateLayouts, defaultBoardDisplay, pieceAnimations, pieceSets, setGlobalSoundVolume, type BoardDisplay, type Preferences } from '../lib/preferences'
import { BoardDisplayContext, PieceArt } from './Board'
import { Dialog } from './Dialog'

export function PreferencesDialog({ preferences, onSave, onRestored, onClose }: {
  preferences: Preferences
  onSave: (preferences: Preferences) => Promise<void>
  onRestored: (workspace?: Workspace) => void
  onClose: () => void
}) {
  const [draft, setDraft] = useState(preferences)
  const [backup, setBackup] = useState<StudioBackup>()
  const [restore, setRestore] = useState(false)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const file = useRef<HTMLInputElement>(null)
  const display = draft.boardDisplay ?? defaultBoardDisplay

  function updateDisplay(change: Partial<BoardDisplay>) {
    setDraft((current) => ({ ...current, boardDisplay: { ...(current.boardDisplay ?? defaultBoardDisplay), ...change } }))
  }

  async function run(action: () => Promise<void>) {
    setBusy(true)
    setError('')
    setMessage('')
    try { await action() } catch (cause) { setError(cause instanceof Error ? cause.message : 'The operation failed.') }
    finally { setBusy(false) }
  }

  async function download() {
    await run(async () => {
      const data = await exportBackup()
      const url = URL.createObjectURL(new Blob([serializeBackup(data)], { type: 'application/json' }))
      const link = document.createElement('a')
      link.href = url
      link.download = `chess-studio-${new Date().toLocaleDateString('sv-SE')}.json`
      link.click()
      window.setTimeout(() => URL.revokeObjectURL(url), 1000)
      setMessage('Backup exported.')
    })
  }

  return (
    <Dialog title="Studio settings" onClose={onClose}>
      <form onSubmit={(event) => { event.preventDefault(); void run(async () => { await onSave(draft); onClose() }) }}>
        <div className="settings-grid">
          <label className="field"><span>Appearance</span><select value={draft.theme} onChange={(event) => setDraft({ ...draft, theme: event.target.value as Preferences['theme'] })}><option value="dark">Dark</option><option value="light">Light</option><option value="system">System</option></select></label>
        </div>
        <section className="display-settings" aria-labelledby="board-appearance-heading">
          <h3 id="board-appearance-heading">Board appearance</h3>
          <div className="display-settings-layout">
            <BoardDisplayContext value={display}>
              <div className="board-color-sample" data-board={draft.board} aria-hidden="true"><PieceArt color="w" piece="n" /><PieceArt color="b" piece="n" /></div>
            </BoardDisplayContext>
            <div className="settings-grid">
              <label className="field"><span>Board colors</span><select value={draft.board} onChange={(event) => setDraft({ ...draft, board: event.target.value as Preferences['board'] })}>{Object.entries(boardThemes).map(([id, label]) => <option key={id} value={id}>{label}</option>)}</select></label>
              <label className="field"><span>Piece set</span><select value={display.pieces} onChange={(event) => updateDisplay({ pieces: event.target.value as BoardDisplay['pieces'] })}>{Object.entries(pieceSets).map(([id, label]) => <option key={id} value={id}>{label}</option>)}</select></label>
              <label className="field"><span>Coordinates</span><select value={display.coordinates} onChange={(event) => updateDisplay({ coordinates: event.target.value as BoardDisplay['coordinates'] })}>{Object.entries(coordinateLayouts).map(([id, label]) => <option key={id} value={id}>{label}</option>)}</select></label>
              <label className="field"><span>Desktop board size</span><select value={display.size} onChange={(event) => updateDisplay({ size: event.target.value as BoardDisplay['size'] })}>{Object.entries(boardSizes).map(([id, label]) => <option key={id} value={id}>{label}</option>)}</select></label>
              <label className="field"><span>Piece animation</span><select value={display.animation} onChange={(event) => updateDisplay({ animation: event.target.value as BoardDisplay['animation'] })}>{Object.entries(pieceAnimations).map(([id, label]) => <option key={id} value={id}>{label}</option>)}</select></label>
            </div>
          </div>
          <div className="display-options">
            <label className="checkbox-label"><input type="checkbox" checked={display.highlightLastMove} onChange={(event) => updateDisplay({ highlightLastMove: event.target.checked })} /> Highlight last move</label>
            <label className="checkbox-label"><input type="checkbox" checked={draft.sound} onChange={(event) => setDraft({ ...draft, sound: event.target.checked })} /> Play move sounds</label>
            {draft.sound && (
              <div className="sound-controls">
                <label className="field sound-volume-field">
                  <span>Sound volume ({Math.round((draft.soundVolume ?? 0.85) * 100)}%)</span>
                  <input type="range" min={0.1} max={1} step={0.05} value={draft.soundVolume ?? 0.85} onChange={(event) => {
                    const volume = Number(event.target.value)
                    setGlobalSoundVolume(volume)
                    setDraft({ ...draft, soundVolume: volume })
                  }} />
                </label>
                <button type="button" className="button quiet" onClick={() => playChessSound(true, 'capture', draft.soundVolume ?? 0.85)}>
                  <Volume2 size={15} /> Test sound
                </button>
              </div>
            )}
          </div>
        </section>
        <section className="backup-settings" aria-labelledby="linked-accounts-heading">
          <h3 id="linked-accounts-heading">Linked accounts</h3>
          <p className="field-hint">Saved only in this browser for 1-click latest game sync.</p>
          <div className="settings-grid">
            <label className="field">
              <span>Chess.com username</span>
              <input
                type="text"
                placeholder="e.g. hikaru"
                value={draft.linkedAccounts?.chesscom ?? ''}
                onChange={(event) => setDraft({
                  ...draft,
                  linkedAccounts: { ...draft.linkedAccounts, chesscom: event.target.value.trim() || undefined },
                })}
              />
            </label>
            <label className="field">
              <span>Lichess username</span>
              <input
                type="text"
                placeholder="e.g. drnykterstein"
                value={draft.linkedAccounts?.lichess ?? ''}
                onChange={(event) => setDraft({
                  ...draft,
                  linkedAccounts: { ...draft.linkedAccounts, lichess: event.target.value.trim() || undefined },
                })}
              />
            </label>
          </div>
        </section>
        <section className="backup-settings" aria-labelledby="backup-heading">
          <h3 id="backup-heading">Data backup</h3><p className="field-hint">Download your games, reviews, puzzles, and preferences as JSON.</p>
          <div className="upload-row"><button type="button" className="button secondary" disabled={busy} onClick={() => void download()}><Download size={16} /> Export backup</button>
            <button type="button" className="button secondary" disabled={busy} onClick={() => file.current?.click()}><FileUp size={16} /> Choose backup</button>
            <input type="file" hidden ref={file} accept=".json,application/json" onChange={(event) => {
              const selected = event.target.files?.[0]
              event.target.value = ''
              if (!selected) return
              setBackup(undefined)
              setRestore(false)
              void run(async () => setBackup(parseBackup(await selected.text())))
            }} />
          </div>
          {backup && <div className="backup-summary">
            <p>{backup.games.length} games, {backup.puzzles.length} puzzles, and {backup.repertoire.length} repertoire lines.</p>
            {backup.workspace && <label className="checkbox-label"><input type="checkbox" checked={restore} onChange={(event) => setRestore(event.target.checked)} /> Restore the saved analysis board</label>}
            <button type="button" className="button secondary" disabled={busy} onClick={() => void run(async () => {
              await restoreBackup(backup, restore)
              onRestored(restore ? backup.workspace : undefined)
              setDraft(backup.preferences)
              setBackup(undefined)
              setMessage('Backup merged into your workspace.')
            })}>Merge backup</button>
          </div>}
        </section>
        {message && <p role="status" className="field-hint">{message}</p>}
        {error && <p role="alert" className="form-error">{error}</p>}
        <div className="dialog-actions"><button type="button" className="button secondary" onClick={onClose}>Close</button><button type="submit" className="button primary" disabled={busy}>Save settings</button></div>
      </form>
    </Dialog>
  )
}
