import { useId, useMemo, useState, type FormEvent } from 'react'
import { BookOpen, ChevronDown, FolderOpen, Import, ListFilter, Search, Tag } from 'lucide-react'
import { Dialog } from '../components/Dialog'
import { LibraryImportDialog } from '../components/LibraryImportDialog'
import { MiniBoard } from '../components/MiniBoard'
import type { LibraryImportCounts } from '../db/local'
import { gameOutcome, type LibraryGame } from '../lib/library'
import { findOpening } from '../lib/openings'
import { continuation } from '../lib/study'
import './library.css'

type ReviewState = 'queued' | 'running' | 'reviewed' | 'failed'
type Props = {
  games: LibraryGame[]
  autoReview: boolean
  reviewStates?: Readonly<Record<string, ReviewState>>
  onAutoReview: (enabled: boolean) => void
  onImport: (games: LibraryGame[]) => Promise<LibraryImportCounts>
  onUpdate: (game: LibraryGame) => Promise<void>
  onOpen: (game: LibraryGame) => void
  onReview: (game: LibraryGame) => void
}

const sourceNames = { local: 'Local', chesscom: 'Chess.com', lichess: 'Lichess' }
const reviewLabels: Record<ReviewState, string> = { queued: 'Review queued', running: 'Reviewing', reviewed: 'Reviewed', failed: 'Review interrupted' }
const timeClasses: Record<string, string> = {
  ultrabullet: 'UltraBullet', bullet: 'Bullet', blitz: 'Blitz', rapid: 'Rapid', classical: 'Classical',
  daily: 'Correspondence', correspondence: 'Correspondence', untimed: 'Untimed',
}
const defaults = { query: '', from: '', through: '', color: '', result: '', opening: '', time: '', tag: '' }
type Filters = typeof defaults
const perPage = 25

function timeClass(game: LibraryGame) {
  const type = game.study.headers.TimeClass?.toLowerCase() || game.timeControl.toLowerCase()
  if (timeClasses[type]) return timeClasses[type]
  if (/^1\/\d+$/.test(game.timeControl)) return 'Correspondence'
  const raw = game.timeControl.match(/^(\d+)(?:\+(\d+))?$/)
  if (!raw) return game.timeControl === '-' ? 'Untimed' : game.timeControl
  const seconds = Number(raw[1]) + 40 * Number(raw[2] ?? 0)
  if (seconds < 30) return 'UltraBullet'
  if (seconds < 180) return 'Bullet'
  if (seconds < 480) return 'Blitz'
  if (seconds < 1500) return 'Rapid'
  return 'Classical'
}

function controlLabel(control: string, group: string) {
  const daily = control.match(/^1\/(\d+)$/)
  if (daily && Number(daily[1]) % 86400 === 0) return `${Number(daily[1]) / 86400}d per move`
  const raw = control.match(/^(\d+)(?:\+(\d+))?$/)
  if (!raw) return control === group || control === '-' ? group : control
  const base = Number(raw[1])
  const start = base % 60 === 0 ? `${base / 60}m` : `${base}s`
  return raw[2] && raw[2] !== '0' ? `${start} + ${raw[2]}s` : start
}

function unique(values: string[]) {
  return [...new Set(values)].filter(Boolean).sort((a, b) => a.localeCompare(b))
}

const dateFormat = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short', year: 'numeric' })

export function Library({ games, autoReview, reviewStates, onAutoReview, onImport, onUpdate, onOpen, onReview }: Props) {
  const [filters, setFilters] = useState<Filters>(defaults)
  const [visibleRows, setVisibleRows] = useState(perPage)
  const [showFilters, setShowFilters] = useState(false)
  const [importing, setImporting] = useState(false)
  const [editing, setEditing] = useState<LibraryGame>()
  const [notice, setNotice] = useState('')

  const rows = useMemo(() => [...games].sort((a, b) => b.playedAt - a.playedAt).map((game) => {
    const match = findOpening(game.study)
    const opening = match?.name || game.study.headers.Opening || ''
    const eco = match?.eco || game.study.headers.ECO
    const speed = timeClass(game)
    return { game, opening, eco, speed, outcome: gameOutcome(game) }
  }), [games])

  const openings = useMemo(() => unique(rows.map((row) => row.opening)), [rows])
  const speeds = useMemo(() => unique(rows.map((row) => row.speed)), [rows])
  const tags = useMemo(() => unique(games.flatMap((game) => game.tags)), [games])
  const search = filters.query.trim().toLowerCase()
  const start = filters.from ? new Date(`${filters.from}T00:00:00`).getTime() : -Infinity
  const through = filters.through && new Date(`${filters.through}T00:00:00`)
  const end = through ? through.setDate(through.getDate() + 1) : Infinity
  const activeFilters = Object.keys(defaults).filter((key) => key !== 'query' && filters[key as keyof Filters]).length

  const matched = rows.filter(({ game, opening, eco, speed, outcome }) => {
    if (game.playedAt < start || game.playedAt >= end) return false
    if (filters.color && (game.myColor || 'unknown') !== filters.color) return false
    if (filters.result && filters.result !== outcome && filters.result !== game.result) return false
    if (filters.opening && opening !== filters.opening) return false
    if (filters.time && speed !== filters.time) return false
    if (filters.tag && !game.tags.includes(filters.tag)) return false
    const searchable = [game.white, game.black, game.study.headers.Event, opening, eco, speed, sourceNames[game.source], ...game.tags].join(' ').toLowerCase()
    return !search || searchable.includes(search)
  })

  function filter(key: keyof Filters, value: string) {
    setFilters((current) => ({ ...current, [key]: value }))
    setVisibleRows(perPage)
  }

  function clearFilters() {
    setFilters(defaults)
    setVisibleRows(perPage)
  }

  const selectFilter = (key: keyof Filters, title: string, choices: readonly (readonly [value: string, label: string])[]) => (
    <label className="field">
      <span>{title}</span>
      <select value={filters[key]} onChange={(event) => filter(key, event.target.value)}>
        {choices.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
      </select>
    </label>
  )

  return (
    <main className="workspace game-library">
      <header className="workspace-heading">
        <div><h1>Game library</h1><p>Find a game, revisit an opening, or review how you played.</p></div>
        <div className="workspace-actions"><button type="button" className="button primary" onClick={() => { setNotice(''); setImporting(true) }}><Import size={17} /> Import games</button></div>
      </header>

      {games.length > 0 && (
        <section className="panel library-filters" aria-label="Search and filter games">
          <div className="library-search-row">
            <label className="library-search"><Search size={18} aria-hidden="true" /><input type="search" aria-label="Search games" value={filters.query} placeholder="Search players, openings, or tags" onChange={(event) => filter('query', event.target.value)} /></label>
            <button className="button secondary" type="button" aria-expanded={showFilters} aria-controls="library-advanced-filters" onClick={() => setShowFilters(!showFilters)}>
              <ListFilter size={16} /> Filters {activeFilters > 0 && <span className="library-filter-count">{activeFilters}</span>} <ChevronDown size={14} className={showFilters ? 'library-chevron-open' : ''} />
            </button>
            {(activeFilters > 0 || search) && <button type="button" className="text-button library-reset" onClick={clearFilters}>Clear filters</button>}
          </div>
          <div className="library-advanced-filters" id="library-advanced-filters" hidden={!showFilters}>
            <label className="field"><span>Date from</span><input type="date" value={filters.from} max={filters.through || undefined} onChange={(event) => filter('from', event.target.value)} /></label>
            <label className="field"><span>Date to</span><input type="date" value={filters.through} min={filters.from || undefined} onChange={(event) => filter('through', event.target.value)} /></label>
            {selectFilter('color', 'Your color', [['', 'Any color'], ['w', 'White'], ['b', 'Black'], ['unknown', 'Unassigned']])}
            {selectFilter('result', 'Result', [['', 'Any result'], ['win', 'My wins'], ['loss', 'My losses'], ['draw', 'Draws'], ['1-0', 'White wins'], ['0-1', 'Black wins'], ['*', 'Unfinished']])}
            {selectFilter('opening', 'Opening', [['', 'Any opening'], ...openings.map((value) => [value, value] as const)])}
            {selectFilter('time', 'Time control', [['', 'Any speed'], ...speeds.map((value) => [value, value] as const)])}
            {selectFilter('tag', 'Tag', [['', 'Any tag'], ...tags.map((value) => [value, value] as const)])}
          </div>
        </section>
      )}

      <section className="panel library-games" aria-labelledby="library-games-title">
        <header className="panel-heading">
          <div className="panel-title">
            <span className="panel-icon"><BookOpen size={18} /></span>
            <div><h2 id="library-games-title">Saved games</h2><p>{matched.length === games.length ? `${games.length} ${games.length === 1 ? 'game' : 'games'}` : `${matched.length} of ${games.length} games`}</p></div>
          </div>
          <label className="library-review-toggle"><input type="checkbox" checked={autoReview} onChange={(event) => onAutoReview(event.target.checked)} /> Auto-review new games</label>
        </header>
        {notice && <p className="library-notice" role="status">{notice}</p>}
        {matched.length ? (
          <>
            <ul className="library-game-list">
              {matched.slice(0, visibleRows).map(({ game, opening, eco, speed, outcome }) => {
                const review = reviewStates?.[game.id]
                const time = controlLabel(game.timeControl, speed)
                const endNode = continuation(game.study, 'root').at(-1) ?? game.study.nodes.root
                return (
                  <li key={game.id} className="library-game-row">
                    <div className="library-game-lead">
                      <MiniBoard fen={endNode.fen} flipped={game.myColor === 'b'} chess960={endNode.chess960} size={58} />
                      <div className="library-game-identity">
                        <div className="library-player-list" aria-label={`${game.white} versus ${game.black}`}>
                          <span className="library-player" title={`White · ${game.white}`}><i aria-hidden="true" />{game.white}</span>
                          <span className="library-player black" title={`Black · ${game.black}`}><i aria-hidden="true" />{game.black}</span>
                        </div>
                        <div className="library-opening">{eco && <span className="library-eco">{eco}</span>}<span>{game.study.nodes.root.chess960 ? 'Chess960' : opening || 'Unclassified opening'}</span></div>
                        {game.tags.length > 0 && <div className="library-tags">{game.tags.map((tag) => <button key={tag} type="button" onClick={() => { filter('tag', tag); setShowFilters(true) }}>{tag}</button>)}</div>}
                      </div>
                    </div>
                    <div className="library-game-meta">
                      <div className="library-result-row"><span className={`library-result ${outcome || ''}`}>{game.result === '*' ? 'Unfinished' : game.result.replaceAll('1/2', '½')}{outcome && <> <span>·</span> {outcome}</>}</span>{game.myColor && <span>You played {game.myColor === 'w' ? 'White' : 'Black'}</span>}</div>
                      <div>{[sourceNames[game.source], speed, time !== speed ? time : '', Number.isFinite(game.playedAt) ? dateFormat.format(game.playedAt) : ''].filter(Boolean).join(' · ')}</div>
                    </div>
                    <div className="library-game-actions">
                      {review && <span className={`library-review-state ${review}`}>{reviewLabels[review]}</span>}
                      <div>
                        <button type="button" className="icon-button" title="Edit tags and color" aria-label={`Edit tags for ${game.white} versus ${game.black}`} onClick={() => setEditing(game)}><Tag size={17} /></button>
                        <button type="button" className="button secondary" onClick={() => onOpen(game)}>Analyze</button>
                        <button type="button" className="button library-review-button" onClick={() => onReview(game)}>Review</button>
                      </div>
                    </div>
                  </li>
                )
              })}
            </ul>
            {matched.length > visibleRows && <div className="library-pagination"><button type="button" className="button secondary" onClick={() => setVisibleRows(visibleRows + perPage)}>Show {Math.min(perPage, matched.length - visibleRows)} more</button></div>}
          </>
        ) : (
          <div className="library-empty">
            <span className="library-empty-icon"><FolderOpen size={26} /></span>
            <h3>{games.length ? 'No matching games' : 'Your library is empty'}</h3>
            <p>{games.length ? 'Try a different search or clear your filters.' : 'Import a Chess.com or Lichess username, or add a PGN from your device.'}</p>
          </div>
        )}
      </section>

      {importing && <LibraryImportDialog autoReview={autoReview} onAutoReview={onAutoReview} onImport={onImport} onFinished={(message) => { setNotice(message); setImporting(false); clearFilters() }} onClose={() => setImporting(false)} />}
      {editing && <EditGame game={editing} onSave={onUpdate} onClose={() => setEditing(undefined)} />}
    </main>
  )
}

function EditGame({ game, onSave, onClose }: { game: LibraryGame; onSave: Props['onUpdate']; onClose: () => void }) {
  const tagHint = useId()
  const [text, setText] = useState(game.tags.join(', '))
  const [myColor, setMyColor] = useState<NonNullable<LibraryGame['myColor']> | ''>(game.myColor || '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const tags = new Map<string, string>()
    for (const value of text.split(',')) {
      const tag = value.trim()
      if (tag && !tags.has(tag.toLowerCase())) tags.set(tag.toLowerCase(), tag)
    }
    setBusy(true)
    setError('')
    try {
      await onSave({ ...game, tags: [...tags.values()], myColor: myColor || undefined })
      onClose()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not save game details.')
      setBusy(false)
    }
  }

  return (
    <Dialog title="Edit game details" subtitle={`${game.white} versus ${game.black}`} onClose={onClose}>
      <form onSubmit={(event) => void submit(event)}>
        <label className="field"><span>Tags</span><input type="text" value={text} onChange={(event) => setText(event.target.value)} placeholder="Tournament, endgame practice" aria-describedby={tagHint} /></label>
        <p id={tagHint} className="library-field-hint">Separate tags with commas.</p>
        <label className="field library-edit-color"><span>Your color</span><select value={myColor} onChange={(event) => setMyColor(event.target.value as typeof myColor)}><option value="">Unassigned</option><option value="w">White</option><option value="b">Black</option></select></label>
        {error && <p className="form-error" role="alert">{error}</p>}
        <div className="dialog-actions"><button className="button secondary" type="button" onClick={onClose}>Cancel</button><button className="button primary" type="submit" disabled={busy}>Save changes</button></div>
      </form>
    </Dialog>
  )
}
