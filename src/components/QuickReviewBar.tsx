import { useState } from 'react'
import { ArrowRight, Link2, RefreshCw, Sparkles } from 'lucide-react'
import { classicExampleGames } from '../lib/examples'
import { resolveQuickReviewInput } from '../lib/gameLinkImport'
import { importPublicGames, type ImportSource } from '../lib/importers'
import { createLibraryGame, type LibraryGame } from '../lib/library'
import { importPgn } from '../lib/pgn'
import type { LinkedAccounts } from '../lib/preferences'
import type { Study } from '../lib/study'
import './quickReviewBar.css'

export function QuickReviewBar({
  linkedAccounts,
  compact = false,
  onSaveLinkedAccounts,
  onImportedGames,
  onReviewGame,
  onOpenPosition,
}: {
  linkedAccounts?: LinkedAccounts
  compact?: boolean
  onSaveLinkedAccounts: (accounts: LinkedAccounts) => Promise<void>
  onImportedGames: (games: LibraryGame[]) => Promise<void>
  onReviewGame: (game: LibraryGame) => void
  onOpenPosition: (study: Study) => void
}) {
  const [input, setInput] = useState('')
  const [source, setSource] = useState<ImportSource>(linkedAccounts?.lichess && !linkedAccounts?.chesscom ? 'lichess' : 'chesscom')
  const [username, setUsername] = useState(linkedAccounts?.[source] ?? '')
  const [busy, setBusy] = useState<'paste' | 'sync' | undefined>()
  const [status, setStatus] = useState('')
  const [error, setError] = useState('')

  function switchSource(next: ImportSource) {
    setSource(next)
    setUsername(linkedAccounts?.[next] ?? '')
    setError('')
    setStatus('')
  }

  async function handlePasteSubmit(event: React.FormEvent) {
    event.preventDefault()
    if (!input.trim() || busy) return
    setBusy('paste')
    setError('')
    setStatus('')
    try {
      const resolved = await resolveQuickReviewInput(input)
      if (resolved.kind === 'game') {
        await onImportedGames([resolved.game]).catch(() => {})
        setInput('')
        onReviewGame(resolved.game)
      } else {
        setInput('')
        onOpenPosition(resolved.study)
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not load that game.')
    } finally {
      setBusy(undefined)
    }
  }

  async function handleSync(event: React.FormEvent) {
    event.preventDefault()
    const clean = username.trim()
    if (!clean || busy) return
    setBusy('sync')
    setError('')
    setStatus('')
    try {
      const batch = await importPublicGames(source, clean, 10)
      const nextAccounts: LinkedAccounts = { ...linkedAccounts, [source]: clean }
      await onSaveLinkedAccounts(nextAccounts).catch(() => {})
      if (!batch.games.length) {
        setError(`No standard public games were found for ${clean}.`)
        return
      }
      await onImportedGames(batch.games)
      setStatus(`Synced ${batch.games.length} latest ${source === 'chesscom' ? 'Chess.com' : 'Lichess'} ${batch.games.length === 1 ? 'game' : 'games'}.`)
      onReviewGame(batch.games[0])
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not sync games.')
    } finally {
      setBusy(undefined)
    }
  }

  function launchClassic(pgn: string) {
    const [study] = importPgn(pgn)
    if (study) onReviewGame(createLibraryGame(study))
  }

  return (
    <section className={`panel quick-review-card${compact ? ' is-compact' : ''}`} aria-label="Quick free game review">
      <div className="quick-review-head">
        <span className="quick-review-badge"><Sparkles size={14} aria-hidden="true" /> Free unlimited Game Review</span>
        <small>100% local Stockfish 18 · No paywall</small>
      </div>

      <form className="quick-review-form" onSubmit={(event) => void handlePasteSubmit(event)}>
        <div className="quick-review-input-wrap">
          <Link2 size={16} aria-hidden="true" />
          <input
            type="text"
            aria-label="Paste Lichess game URL, PGN, or FEN"
            placeholder="Paste a Lichess URL, PGN, or FEN to review free…"
            value={input}
            onChange={(event) => setInput(event.target.value)}
            disabled={!!busy}
          />
        </div>
        <button type="submit" className="button primary" disabled={!input.trim() || !!busy}>
          {busy === 'paste' ? 'Loading…' : <>Review now <ArrowRight size={15} /></>}
        </button>
      </form>

      <form className="quick-sync-row" onSubmit={(event) => void handleSync(event)}>
        <div className="quick-sync-sources" role="group" aria-label="Account source">
          <button type="button" aria-pressed={source === 'chesscom'} onClick={() => switchSource('chesscom')}>Chess.com</button>
          <button type="button" aria-pressed={source === 'lichess'} onClick={() => switchSource('lichess')}>Lichess</button>
        </div>
        <input
          type="text"
          aria-label={`${source === 'chesscom' ? 'Chess.com' : 'Lichess'} username`}
          placeholder={`${source === 'chesscom' ? 'Chess.com' : 'Lichess'} username`}
          value={username}
          onChange={(event) => setUsername(event.target.value)}
          disabled={!!busy}
        />
        <button type="submit" className="button secondary" disabled={!username.trim() || !!busy}>
          <RefreshCw size={14} className={busy === 'sync' ? 'spin' : undefined} />
          {busy === 'sync' ? 'Syncing…' : 'Sync latest'}
        </button>
      </form>

      <div className="quick-review-demos" aria-label="Try a classic game">
        <span>Try 1-click review:</span>
        {classicExampleGames.map((game) => (
          <button key={game.id} type="button" className="quick-demo-chip" title={game.subtitle} onClick={() => launchClassic(game.pgn)}>
            {game.title}
          </button>
        ))}
      </div>

      {status && <p className="quick-review-status" role="status">{status}</p>}
      {error && <p className="form-error quick-review-error" role="alert">{error}</p>}
    </section>
  )
}
