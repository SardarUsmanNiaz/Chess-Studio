import { useEffect, useMemo, useRef, useState } from 'react'
import { DEFAULT_POSITION, type Color } from 'chess.js'
import { ArrowUpRight, BookOpen, BookmarkPlus, Check, Compass, GitBranch, GraduationCap, Search, Sparkles, Timer, Trash2 } from 'lucide-react'
import { Chessboard } from 'react-chessboard'
import { Dialog } from '../components/Dialog'
import { OpeningExplorer } from '../components/OpeningExplorer'
import { OpeningTraps } from '../components/OpeningTraps'
import { OpeningTree } from '../components/OpeningTree'
import { RepertoireRecall } from '../components/RepertoireRecall'
import { RepertoireTrainer } from '../components/RepertoireTrainer'
import { deleteRepertoire, listRepertoire, listRepertoireRecall, recordRepertoireRecall, saveRepertoire, type DrillProgress } from '../db/local'
import { variationSan } from '../engine/uci'
import type { LibraryGame } from '../lib/library'
import { findOpening, openingCatalog, openingResults, repertoireFromOpening, repertoireFromStudy, type Opening, type RepertoireLine } from '../lib/openings'
import { buildRecallPositions, dueRecallPositions, type RecallGrade, type RecallPosition, type RecallSchedule } from '../lib/repertoireRecall'
import { addMoves, createStudy, pathTo, type Study, type StudyNode } from '../lib/study'
import './openings.css'

const mainOpenings = ['Sicilian Defense', 'Ruy Lopez', 'Italian Game', 'French Defense', 'Caro-Kann Defense', "Queen's Gambit", "King's Indian Defense", 'English Opening', 'Scandinavian Defense', 'London System']
const openingKey = (opening: Opening) => `${opening.eco}/${opening.name}`
const references = new Map<string, Opening>()
for (const opening of openingCatalog) {
  const key = openingKey(opening)
  const first = references.get(key)
  if (!first || first.moves.length > opening.moves.length) references.set(key, opening)
}
const referenceCatalog = [...references.values()]
const featured = mainOpenings.flatMap((name) => referenceCatalog.find((opening) => opening.name === name) ?? [])
const pageSize = 30
const recallDate = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' })

function searchKey(value: string) {
  return value.toLowerCase().normalize('NFKD').replace(/\p{Diacritic}/gu, '').replace(/[^\p{Letter}\p{Number}]+/gu, ' ')
}

const searchable = referenceCatalog.map((opening) => ({ opening, key: searchKey(`${opening.eco} ${opening.name}`) }))

type RepertoireDraft = { opening: Opening } | { study: Study; cursor: string }

function draftFor(draft: RepertoireDraft, color: Color) {
  return 'opening' in draft ? repertoireFromOpening(draft.opening, color) : repertoireFromStudy(draft.study, draft.cursor, color)
}

function SaveLine({ draft, onClose, onSave }: { draft: RepertoireDraft; onClose: () => void; onSave: (line: Omit<RepertoireLine, 'id'>) => Promise<void> }) {
  const first = draftFor(draft, 'w') ?? draftFor(draft, 'b')
  const [name, setName] = useState(first?.name ?? '')
  const [color, setColor] = useState<Color>(first?.color ?? 'w')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const definition = draftFor(draft, color)

  return (
    <Dialog title="Save to repertoire" subtitle="Choose the side you want to practice in this line." onClose={onClose}>
      <form onSubmit={async (event) => {
        event.preventDefault()
        if (!definition || !name.trim()) { setError('Enter a name and choose a side with a move in this line.'); return }
        setSaving(true)
        try { await onSave({ ...definition, name: name.trim() }) }
        catch { setError('Could not save the line in this browser. Try again.'); setSaving(false) }
      }}>
        <div className="settings-grid">
          <label className="field"><span>Line name</span><input value={name} onChange={(event) => setName(event.target.value)} required maxLength={120} /></label>
          <label className="field"><span>Practice side</span><select value={color} onChange={(event) => setColor(event.target.value as Color)}>
            <option value="w" disabled={!draftFor(draft, 'w')}>White</option><option value="b" disabled={!draftFor(draft, 'b')}>Black</option>
          </select></label>
        </div>
        {error && <p className="form-error" role="alert">{error}</p>}
        <div className="dialog-actions"><button type="button" className="button secondary" onClick={onClose}>Cancel</button><button className="button primary" type="submit" disabled={saving || !definition}>{saving ? 'Saving…' : 'Save line'}</button></div>
      </form>
    </Dialog>
  )
}

function ReferenceLine({ opening, onOpen, onSave }: { opening: Opening; onOpen: () => void; onSave: () => void }) {
  const notation = useMemo(() => variationSan(DEFAULT_POSITION, opening.moves), [opening])
  const pgn = notation.map((move) => `${move.color === 'w' ? `${move.number}. ` : ''}${move.san}`).join(' ')
  return (
    <section className="panel workshop-reference" aria-labelledby="opening-reference-title">
      <div className="workshop-reference-details">
        <span className="workshop-eco">ECO {opening.eco}</span>
        <h2 id="opening-reference-title">{opening.name}</h2>
        <p className="workshop-reference-notation">{pgn}</p>
      </div>
      <div className="workshop-preview board-surface" aria-hidden="true"><Chessboard options={{
        id: 'opening-reference-board', position: opening.fen, allowDragging: false, allowDrawingArrows: false, showNotation: false,
        lightSquareStyle: { backgroundColor: 'var(--board-light)' }, darkSquareStyle: { backgroundColor: 'var(--board-dark)' },
      }} /></div>
      <div className="workshop-actions">
        <button type="button" className="button primary" onClick={onOpen}><ArrowUpRight size={16} /> Open in analysis</button>
        <button type="button" className="button secondary" onClick={onSave}><BookmarkPlus size={16} /> Save line</button>
      </div>
    </section>
  )
}

function PersonalResults({ games }: { games: LibraryGame[] }) {
  const [showAll, setShowAll] = useState(false)
  const results = useMemo(() => openingResults(games), [games])
  return (
    <section className="panel workshop-results" aria-labelledby="opening-results-title">
      <div className="panel-heading"><div className="panel-title"><div className="panel-icon"><BookOpen size={18} /></div><div><h2 id="opening-results-title">Your opening results</h2><p>Completed library games with your side selected</p></div></div></div>
      {results.length ? <>
        <table className="workshop-results-table">
          <thead><tr><th scope="col">Opening family</th><th scope="col">As White</th><th scope="col">As Black</th></tr></thead>
          <tbody>{results.slice(0, showAll ? results.length : 8).map((row) => <tr key={row.name}>
            <th scope="row">{row.name}</th>{(['w', 'b'] as const).map((color) => {
              const tally = row[color]
              return <td key={color}><span className="workshop-win">{tally.wins}W</span> <span>{tally.draws}D</span> <span className="workshop-loss">{tally.losses}L</span></td>
            })}
          </tr>)}</tbody>
        </table>
        {results.length > 8 && <div className="workshop-results-footer"><button type="button" className="text-button" onClick={() => setShowAll(!showAll)}>{showAll ? 'Show fewer openings' : 'Show all openings'}</button></div>}
      </> : <p className="workshop-empty">Import your games or set your side on a library game to see wins, draws, and losses.</p>}
    </section>
  )
}

export function Openings({ games, study, cursor, drills = [], sound = true, onLessonComplete, onOpen }: {
  games: LibraryGame[]; study: Study; cursor: string; drills?: readonly DrillProgress[]; sound?: boolean
  onLessonComplete?: (drillId: string, moves: number) => Promise<void>
  onOpen: (study: Study, cursor?: string) => void
}) {
  const detected = useMemo(() => findOpening(study, cursor), [study, cursor])
  const [selected, setSelected] = useState<Opening>(detected ?? featured[0] ?? openingCatalog[0])
  const [view, setView] = useState<'explore' | 'tree' | 'traps' | 'repertoire'>('explore')
  const [query, setQuery] = useState('')
  const [browseAll, setBrowseAll] = useState(false)
  const [limit, setLimit] = useState(pageSize)
  const [lines, setLines] = useState<RepertoireLine[]>([])
  const [draft, setDraft] = useState<RepertoireDraft>()
  const [lesson, setLesson] = useState<{ line: RepertoireLine; path: StudyNode[] }>()
  const [recall, setRecall] = useState<RecallPosition[]>()
  const [schedules, setSchedules] = useState<RecallSchedule[]>([])
  const [now, setNow] = useState(Date.now)
  const [removing, setRemoving] = useState<RepertoireLine>()
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const detail = useRef<HTMLDivElement>(null)
  const recallPositions = useMemo(() => buildRecallPositions(lines), [lines])
  const due = useMemo(() => dueRecallPositions(recallPositions, schedules, now), [recallPositions, schedules, now])
  const nextDue = useMemo(() => {
    const ids = new Set(recallPositions.map(({ id }) => id))
    return schedules.filter(({ id, dueAt }) => ids.has(id) && dueAt > now).sort((a, b) => a.dueAt - b.dueAt)[0]?.dueAt
  }, [recallPositions, schedules, now])
  const currentLine = useMemo(() => repertoireFromStudy(study, cursor, 'w') ?? repertoireFromStudy(study, cursor, 'b'), [study, cursor])
  const results = useMemo(() => {
    const terms = searchKey(query).trim().split(/\s+/).filter(Boolean)
    if (!terms.length) return browseAll ? referenceCatalog : detected ? [detected, ...featured.filter((opening) => openingKey(opening) !== openingKey(detected))] : featured
    return searchable.filter(({ key }) => terms.every((term) => key.includes(term))).map(({ opening }) => opening)
  }, [query, detected, browseAll])

  useEffect(() => {
    let active = true
    void Promise.all([listRepertoire(), listRepertoireRecall()]).then(([saved, progress]) => {
      if (!active) return
      setLines(saved)
      setSchedules(progress)
      setNow(Date.now())
    }).catch(() => {
      if (active) setError('Could not read your saved repertoire from this browser.')
    })
    return () => { active = false }
  }, [])

  useEffect(() => {
    if (view !== 'repertoire') return
    setNow(Date.now())
    const timer = window.setInterval(() => setNow(Date.now()), 30_000)
    return () => window.clearInterval(timer)
  }, [view])

  function selectOpening(opening: Opening) {
    setSelected(opening)
    if (window.matchMedia('(max-width: 760px)').matches) detail.current?.scrollIntoView({ block: 'nearest' })
  }

  function openLine(fen: string, name: string, moves: string[]) {
    try {
      const opened = addMoves(createStudy(fen, { Event: name }), 'root', moves)
      onOpen(opened.study, opened.cursor)
    } catch {
      setError('This line could not be opened in analysis.')
    }
  }

  async function keepLine(next: Omit<RepertoireLine, 'id'>) {
    const identical = lines.find((line) => line.fen === next.fen && line.color === next.color && line.moves.join(' ') === next.moves.join(' '))
    const line: RepertoireLine = { ...next, id: identical?.id ?? crypto.randomUUID() }
    await saveRepertoire(line)
    setLines((current) => [...current.filter((saved) => saved.id !== line.id), line])
    setDraft(undefined)
    setMessage('Line saved to your repertoire.')
  }

  function startPractice(line: RepertoireLine) {
    try {
      const exercise = addMoves(createStudy(line.fen), 'root', line.moves)
      setLesson({ line, path: pathTo(exercise.study, exercise.cursor) })
      setMessage('')
    } catch {
      setError('This saved line could not be opened.')
    }
  }

  function saveRecallGrade(id: string, grade: RecallGrade) {
    void recordRepertoireRecall(id, grade).then((saved) => {
      setSchedules((current) => {
        const previous = current.find((entry) => entry.id === id)
        return previous && previous.updatedAt > saved.updatedAt ? current : [...current.filter((entry) => entry.id !== id), saved]
      })
      setNow(Date.now())
    }).catch(() => setError('Could not save your opening recall progress.'))
  }

  return (
    <main className="workspace opening-workshop">
      <div className="workspace-heading">
        <div><h1>Openings</h1><p>Explore named variations and practice your own lines.</p></div>
        <div className="segmented workshop-nav" role="group" aria-label="Opening tools">
          <button type="button" aria-pressed={view === 'explore'} onClick={() => { setView('explore'); setMessage(''); setRecall(undefined) }}><Compass size={16} /> Explorer</button>
          <button type="button" aria-pressed={view === 'tree'} onClick={() => { setView('tree'); setMessage(''); setRecall(undefined) }}><GitBranch size={16} /> My Tree &amp; Scout</button>
          <button type="button" aria-pressed={view === 'traps'} onClick={() => { setView('traps'); setMessage(''); setRecall(undefined) }}><Sparkles size={16} /> Opening traps</button>
          <button type="button" aria-pressed={view === 'repertoire'} onClick={() => { setView('repertoire'); setMessage('') }}><GraduationCap size={17} /> Repertoire</button>
        </div>
      </div>
      {message && <p className="workshop-notice" role="status"><Check size={16} /> {message}</p>}
      {error && <p className="form-error workshop-page-error" role="alert">{error}</p>}
      {view === 'tree' ? (
        <OpeningTree games={games} onOpenAnalysis={onOpen} />
      ) : view === 'traps' ? (
        <OpeningTraps
          drills={drills}
          sound={sound}
          onComplete={(drillId, moves) => onLessonComplete ? onLessonComplete(drillId, moves) : Promise.resolve()}
        />
      ) : view === 'explore' ? <>
        <div className="workshop-grid">
          <section className="panel workshop-catalog" aria-labelledby="opening-catalog-title">
            <div className="panel-heading"><div className="panel-title"><div className="panel-icon"><Compass size={18} /></div><div><h2 id="opening-catalog-title">Opening catalog</h2><p>{referenceCatalog.length.toLocaleString()} named variations</p></div></div></div>
            <label className="field workshop-search"><span>Search by name or ECO</span><span className="workshop-search-input"><Search size={17} /><input type="search" value={query} placeholder="Sicilian, Caro-Kann, B90…" onChange={(event) => { setQuery(event.target.value); setLimit(pageSize) }} /></span></label>
            <div className="workshop-catalog-caption">
              <span>{query.trim() ? `${results.length} ${results.length === 1 ? 'matching line' : 'matching lines'}` : browseAll ? 'All reference lines' : 'Common openings'}</span>
              {!query.trim() && <button type="button" className="text-button" onClick={() => { setBrowseAll(!browseAll); setLimit(pageSize) }}>{browseAll ? 'Common openings' : 'Browse all'}</button>}
            </div>
            <ul className="workshop-catalog-list">
              {results.slice(0, limit).map((opening) => <li key={openingKey(opening)}><button type="button" aria-pressed={openingKey(selected) === openingKey(opening)} onClick={() => selectOpening(opening)}><span className="workshop-eco">{opening.eco}</span><span>{opening.name}</span><span className="workshop-catalog-action" aria-hidden="true">›</span></button></li>)}
            </ul>
            {!results.length && <p className="workshop-empty">No lines match this search.</p>}
            {results.length > limit && <div className="workshop-results-footer"><button type="button" className="text-button" onClick={() => setLimit(limit + pageSize)}>Show more lines</button></div>}
          </section>
          <div className="workshop-reference-wrap" ref={detail}>
            <ReferenceLine opening={selected} onSave={() => setDraft({ opening: selected })} onOpen={() => openLine(DEFAULT_POSITION, selected.name, selected.moves)} />
            <div className="panel" style={{ marginTop: 14 }}>
              <OpeningExplorer
                fen={selected.fen}
                games={games}
                onPlayMove={(uci) => openLine(DEFAULT_POSITION, selected.name, [...selected.moves, uci])}
              />
            </div>
          </div>
        </div>
        <PersonalResults games={games} />
      </> : recall ? <RepertoireRecall queue={recall} onClose={() => setRecall(undefined)} onGrade={saveRecallGrade} />
        : lesson ? <RepertoireTrainer key={lesson.line.id} line={lesson.line} path={lesson.path} onClose={() => setLesson(undefined)} onGrade={saveRecallGrade} /> : <>
        {recallPositions.length > 0 && <section className="panel workshop-recall-summary" aria-labelledby="opening-recall-title">
          <div className="panel-heading">
            <div className="panel-title"><span className="panel-icon"><Timer size={18} /></span>
              <div><h2 id="opening-recall-title">Opening recall</h2><p>{due.length} of {recallPositions.length} positions due</p></div>
            </div>
            {due.length > 0 && <button type="button" className="button primary" onClick={() => { setMessage(''); setRecall(due) }}>Start opening recall</button>}
            {!due.length && nextDue !== undefined && <span className="field-hint">Next review {recallDate.format(nextDue)}</span>}
          </div>
        </section>}
        <section className="panel workshop-repertoire" aria-labelledby="repertoire-title">
          <div className="panel-heading">
            <div className="panel-title"><div className="panel-icon"><BookOpen size={18} /></div><div><h2 id="repertoire-title">Saved lines</h2><p>Recall the moves you plan to play</p></div></div>
            <button type="button" className="button primary" disabled={!currentLine} onClick={() => setDraft({ study, cursor })}><BookmarkPlus size={16} /> Save current line</button>
          </div>
          {lines.length ? <ul className="workshop-repertoire-list">
            {lines.map((line) => <li key={line.id}>
              <div className="workshop-saved-title"><span className={`side-dot ${line.color}`} /><div><h3>{line.name}</h3><p>{line.color === 'w' ? 'White' : 'Black'} · {line.moves.length} {line.moves.length === 1 ? 'ply' : 'plies'}</p></div></div>
              <div className="workshop-actions"><button type="button" className="button secondary" onClick={() => openLine(line.fen, line.name, line.moves)}>Open in analysis</button><button type="button" className="button primary" onClick={() => startPractice(line)}>Practice</button><button type="button" className="icon-button" aria-label={`Remove ${line.name}`} onClick={() => setRemoving(line)}><Trash2 size={17} /></button></div>
            </li>)}
          </ul> : <div className="workshop-empty"><p>Save a reference line from the explorer or a variation from your analysis board.</p><button type="button" className="text-button" onClick={() => setView('explore')}>Browse openings</button></div>}
        </section>
      </>}
      {draft && <SaveLine draft={draft} onClose={() => setDraft(undefined)} onSave={keepLine} />}
      {removing && <Dialog title="Remove saved line" subtitle={`Remove “${removing.name}” from your repertoire?`} onClose={() => setRemoving(undefined)}>
        <div className="dialog-actions"><button type="button" className="button secondary" onClick={() => setRemoving(undefined)}>Cancel</button><button type="button" className="button primary" onClick={async () => {
          try {
            await deleteRepertoire(removing.id)
            setLines((current) => current.filter((line) => line.id !== removing.id))
            setRemoving(undefined)
            setMessage('Line removed.')
          } catch { setRemoving(undefined); setError('Could not remove the line. Try again.') }
        }}>Remove line</button></div>
      </Dialog>}
    </main>
  )
}
