import { useEffect, useId, useMemo, useState, type FormEvent } from 'react'
import { ArrowDownToLine, ArrowLeft, ArrowRight, ArrowUpRight, BookmarkPlus, Crosshair, FlagTriangleRight, PencilRuler, Radio, RefreshCw } from 'lucide-react'
import { StudyBoard } from '../components/Board'
import { EvalBar } from '../components/EnginePanel'
import { LiveAnalysisLink, LivePositionAnalysis } from '../components/LivePositionAnalysis'
import { PositionEditor } from '../components/PositionEditor'
import { variationSan } from '../engine/uci'
import { broadcastRemaining, updateBroadcastBoard, type BroadcastBoard } from '../lib/broadcastClock'
import { MoveList } from '../components/MoveList'
import { liveMatchSettings } from '../engine/service'
import { useStockfish } from '../engine/useStockfish'
import { broadcastGameKey, getBroadcastRound, getBroadcasts, parseBroadcastRound, readBroadcastPgn, type BroadcastRound } from '../lib/broadcasts'
import { openPosition } from '../lib/chess960'
import { createLibraryGame, type LibraryGame } from '../lib/library'
import { importPgn } from '../lib/pgn'
import { addMoves, continuation, createStudy, pathTo, type MoveInput, type Study } from '../lib/study'
import './watch.css'

const directoryUrl = 'https://lichess.org/broadcast'
const dateLabel = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })
const catalogLabel = { live: 'Live', scheduled: 'Scheduled', finished: 'Finished', unknown: 'Round' }
const roundFilters = [
  { id: 'live', label: 'Live' }, { id: 'scheduled', label: 'Scheduled' }, { id: 'finished', label: 'Recent results' },
] as const
type RoundFilter = (typeof roundFilters)[number]['id']

function clockText(ms: number | undefined) {
  if (ms === undefined) return undefined
  const seconds = Math.ceil(ms / 1000)
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
}

function BroadcastClock({ board, side, running, stoppedAt }: { board: BroadcastBoard; side: 'w' | 'b'; running: boolean; stoppedAt?: number }) {
  const [now, setNow] = useState(Date.now)
  const ticking = running && board.turn === side && board.study.result === '*' && board.tip !== 'root' && board.times[side] !== undefined
  useEffect(() => {
    if (!ticking) return
    setNow(Date.now())
    const timer = window.setInterval(() => setNow(Date.now()), 250)
    return () => window.clearInterval(timer)
  }, [ticking, board.receivedAt])
  const remaining = broadcastRemaining(board, side, stoppedAt ?? now, ticking || stoppedAt !== undefined)
  const sideName = side === 'w' ? 'White' : 'Black'
  return <span className="watch-clock" role="timer" aria-label={sideName + ' clock'} data-running={ticking}
    title={remaining === undefined ? 'Clock unavailable in this broadcast' : ticking ? 'Estimated from the latest broadcast clock' : 'Broadcast clock'}>{clockText(remaining) ?? '—'}</span>
}

export function Watch({ active, onOpen, onSave }: {
  active: boolean
  onOpen: (game: LibraryGame, cursor?: string) => void
  onSave: (game: LibraryGame) => Promise<void>
}) {
  const [catalog, setCatalog] = useState<BroadcastRound[]>()
  const analysisId = useId()
  const [catalogFilter, setCatalogFilter] = useState<RoundFilter>()
  const [catalogError, setCatalogError] = useState('')
  const [input, setInput] = useState('')
  const [inputError, setInputError] = useState('')
  const [selection, select] = useState<BroadcastRound>()
  const [snapshot, setSnapshot] = useState(false)
  const [retry, setRetry] = useState(0)
  const [catalogRetry, setCatalogRetry] = useState(0)
  const [boards, setBoards] = useState<Record<string, BroadcastBoard>>({})
  const [viewing, view] = useState<string>()
  const [reviewCursor, setReviewCursor] = useState<string>()
  const [exploration, setExploration] = useState<{ study: Study; tip: string }>()
  const [editingFen, setEditingFen] = useState<string>()
  const [requestAt, setRequestAt] = useState<string>()
  const [stoppedAt, setStoppedAt] = useState<number>()
  const [flipped, flip] = useState(false)
  const [analysisEnabled, setAnalysisEnabled] = useState(false)
  const [feed, setFeed] = useState<'loading' | 'live' | 'ended' | 'error'>('loading')
  const [feedError, setFeedError] = useState('')
  const [invalid, setInvalid] = useState(false)
  const [saveStatus, setSaveStatus] = useState('')
  const category = catalogFilter ?? roundFilters.find(({ id }) => catalog?.some((round) => round.status === id))?.id ?? 'live'
  const listed = catalog?.filter(({ status }) => status === category)
  const key = viewing && boards[viewing] ? viewing : Object.keys(boards)[0]
  const broadcast = key ? boards[key] : undefined
  const selectedGame = broadcast?.study
  const displayed = exploration?.study ?? selectedGame
  const line = useMemo(() => {
    if (!displayed) return []
    if (exploration) return pathTo(displayed, exploration.tip)
    if (reviewCursor && displayed.nodes[reviewCursor]) {
      const current = displayed.nodes[reviewCursor]
      return [...pathTo(displayed, current.id), ...continuation(displayed, current.children[0])]
    }
    return continuation(displayed, 'root')
  }, [displayed, exploration, reviewCursor])
  const end = Math.max(0, line.length - 1)
  const cursorIndex = reviewCursor ? line.findIndex((entry) => entry.id === reviewCursor) : -1
  const ply = cursorIndex >= 0 ? cursorIndex : end
  const node = line[ply]
  const fen = node?.fen ?? ''
  const chess960 = node?.chess960
  const rootFen = displayed?.nodes.root.fen
  const nodeId = node?.id
  const history = useMemo(() => rootFen && nodeId ? { fen: rootFen, moves: nodeId.split('/').slice(1) } : undefined, [rootFen, nodeId])
  const terminal = useMemo(() => !!fen && openPosition(fen, chess960).isGameOver(), [fen, chess960])
  const positionKey = JSON.stringify([key, fen, rootFen, nodeId])
  const requested = requestAt === positionKey
  useEffect(() => { setRequestAt((value) => value === positionKey ? value : undefined) }, [positionKey])
  const analysis = useStockfish(fen, liveMatchSettings, active && !!selection && !!node && (analysisEnabled || requested) && !terminal, chess960, history)
  const best = analysisEnabled || analysis.status === 'complete' ? analysis.lines[0] : undefined
  const suggestion = useMemo(() => best?.moves[0] && variationSan(fen, [best.moves[0]], chess960)[0]?.san, [best, fen, chess960])

  function returnToBroadcast() {
    setExploration(undefined)
    setReviewCursor(undefined)
    setRequestAt(undefined)
    setEditingFen(undefined)
  }

  function tryMove(move: MoveInput) {
    if (!displayed || !node) return
    const variation = addMoves(displayed, node.id, [move])
    setExploration({ study: variation.study, tip: variation.cursor })
    setReviewCursor(undefined)
    setRequestAt(undefined)
  }

  function selectMove(id: string) {
    if (exploration && !line.some((entry) => entry.id === id)) setExploration({ ...exploration, tip: id })
    setReviewCursor(id)
  }

  useEffect(() => {
    if (catalog || !active) return
    const controller = new AbortController()
    setCatalogError('')
    void getBroadcasts(controller.signal).then(setCatalog).catch((error: unknown) => {
      if (!controller.signal.aborted) setCatalogError(error instanceof Error && error.message !== 'Failed to fetch'
        ? error.message : 'Could not reach the Lichess broadcast directory.')
    })
    return () => controller.abort()
  }, [active, catalog, catalogRetry])

  useEffect(() => {
    if (!selection || !active) return
    const controller = new AbortController()
    const live = selection.status !== 'finished' && !snapshot
    setFeed('loading')
    setFeedError('')
    setInvalid(false)
    void (async () => {
      const response = await getBroadcastRound(selection.id, live, controller.signal)
      if (!response.body) throw new Error('This browser did not receive a broadcast stream.')
      if (!controller.signal.aborted) { setStoppedAt(undefined); setFeed(live ? 'live' : 'loading') }
      for await (const frame of readBroadcastPgn(response.body)) {
        if (controller.signal.aborted) return
        try {
          const receivedAt = Date.now()
          for (const study of importPgn(frame)) {
            const id = broadcastGameKey(study)
            setBoards((current) => ({ ...current, [id]: updateBroadcastBoard(study, current[id], receivedAt) }))
          }
        } catch { setInvalid(true) }
      }
      if (!controller.signal.aborted) { setStoppedAt(live ? Date.now() : undefined); setFeed('ended') }
    })().catch((error: unknown) => {
      if (controller.signal.aborted) return
      setFeedError(error instanceof Error && error.message !== 'Failed to fetch' ? error.message : 'Could not reach this Lichess round.')
      setStoppedAt(Date.now())
      setFeed('error')
    })
    return () => controller.abort()
  }, [active, selection, snapshot, retry])

  useEffect(() => {
    if (!active || !selection || snapshot || selection.status === 'finished' || selection.status === 'scheduled') return
    if (feed !== 'ended' && feed !== 'error') return
    const entries = Object.values(boards)
    if (entries.length && entries.every(({ study }) => study.result !== '*')) return
    const timer = window.setTimeout(() => setRetry((count) => count + 1), 15000)
    return () => window.clearTimeout(timer)
  }, [active, selection, snapshot, feed, boards])

  function choose(round: BroadcastRound) {
    select(round)
    setSnapshot(false)
    setBoards({})
    view(undefined)
    setStoppedAt(undefined)
    returnToBroadcast()
    setSaveStatus('')
  }

  function load(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const id = parseBroadcastRound(input)
    if (!id) { setInputError('Enter a Lichess broadcast round link or its eight-character ID.'); return }
    setInputError('')
    choose(catalog?.find((round) => round.id === id) ?? { id, title: 'Broadcast', round: id, status: 'unknown' })
  }

  const player = (color: 'w' | 'b') => {
    const side = color === 'w' ? 'White' : 'Black'
    return <div className="watch-player"><span className={`side-dot ${color}`} /><strong>{selectedGame?.headers[side] || side}</strong>
      {broadcast && <BroadcastClock board={broadcast} side={color} running={active && feed === 'live'} stoppedAt={stoppedAt} />}</div>
  }

  function libraryGame(study: Study) {
    const url = study.headers.GameURL ?? study.headers.Site
    return createLibraryGame(study, { source: 'lichess', ...(url?.startsWith(`${directoryUrl}/`) ? { url } : {}) })
  }

  async function save(positionOnly: boolean) {
    if (!selectedGame || !node) return
    setSaveStatus('Saving…')
    try {
      const source = libraryGame(selectedGame)
      const name = node.san ? `Position after ${node.number}${node.color === 'w' ? '.' : '…'} ${node.san}` : 'Starting position'
      const position = positionOnly ? createStudy(node.fen, {
        Event: `${name} from ${source.white} vs ${source.black}`, White: source.white, Black: source.black,
        ...(selectedGame.headers.Variant ? { Variant: selectedGame.headers.Variant } : {}),
      }) : selectedGame
      await onSave(positionOnly ? { ...libraryGame(position), url: source.url } : source)
      setSaveStatus(positionOnly ? 'Position saved to your library.' : 'Game saved to your library.')
    } catch { setSaveStatus('Could not save to your library. Try again.') }
  }

  return <main className="workspace feature-workspace watch-page">
    {!selection && <div className="workspace-heading">
      <div><h1>Watch chess</h1><p>Follow the clocks, try a variation, and return to the broadcast.</p></div>
      <a className="button quiet" href={directoryUrl} target="_blank" rel="noreferrer">Lichess Broadcasts <ArrowUpRight size={16} aria-hidden="true" /></a>
    </div>}
    {!selection ? (
      <div className="watch-directory">
        <section className="panel watch-catalog" aria-labelledby="broadcasts-heading">
          <div className="panel-heading"><div className="panel-title"><span className="panel-icon"><Radio size={18} /></span><div><h2 id="broadcasts-heading">Tournament boards</h2><p>Live and recent rounds</p></div></div></div>
          {!!catalog?.length && <div className="watch-filters" role="group" aria-label="Round filters">
            {roundFilters.map(({ id, label }) => <button key={id} type="button" className="button quiet" aria-pressed={category === id} onClick={() => setCatalogFilter(id)}>{label}</button>)}
          </div>}
          {listed?.length ? <ul className="watch-rounds">
            {listed.map((round) => <li key={round.id}>
              <button type="button" className="watch-round" onClick={() => choose(round)}>
                <span><strong>{round.title}</strong><small>{round.round}{round.startsAt ? ` · ${dateLabel.format(round.startsAt)}` : ''}</small></span>
                <span className="watch-label" data-state={round.status}>{catalogLabel[round.status]}</span>
              </button>
            </li>)}
          </ul> : <div className="training-body">
            <p className="field-hint" role="status">{catalogError || (catalog ? 'No rounds in this category.' : 'Loading tournaments…')}</p>
            {catalogError && <button type="button" className="button secondary" onClick={() => setCatalogRetry((count) => count + 1)}>Retry directory</button>}
          </div>}
        </section>
        <section className="panel training-panel" aria-labelledby="broadcast-link-heading">
          <form className="training-body" onSubmit={load}>
            <h2 className="small-panel-title" id="broadcast-link-heading">Open a round</h2>
            <label className="field"><span>Lichess round link or ID</span><input value={input} onChange={(event) => setInput(event.target.value)} spellCheck={false} autoComplete="off" /></label>
            {inputError && <p className="form-error" role="alert">{inputError}</p>}
            <button type="submit" className="button primary">Open round <ArrowRight size={16} /></button>
          </form>
        </section>
      </div>
    ) : <>
      <div className="watch-toolbar">
        <button type="button" className="button quiet" onClick={() => select(undefined)}><ArrowLeft size={16} /> All tournaments</button>
        <div><h1>{selection.title}</h1><p>{selection.round}</p></div>
        <span className="watch-label" role="status" data-state={feed === 'live' ? 'live' : undefined}>
          {feed === 'live' ? 'Connected live' : feed === 'loading' ? 'Connecting…' : feed === 'error' ? 'Disconnected' : 'Round snapshot'}
        </span>
      </div>
      {(feedError || invalid) && <div className="training-feedback" role="status">{feedError || 'Some games in this round could not be read.'}</div>}
      {!selectedGame || !node ? (
        <section className="panel feature-empty">
          <Radio size={24} aria-hidden="true" />
          <h2>{feed === 'loading' || feed === 'live' ? 'Waiting for boards' : 'No boards available'}</h2>
          <p>{feed === 'loading' || feed === 'live' ? 'Games appear here as the round feed receives them.' : 'Reconnect or request a fresh snapshot of the round.'}</p>
          <div className="analysis-game-actions">
            <button type="button" className="button secondary" onClick={() => { setSnapshot(false); setRetry((count) => count + 1) }}><RefreshCw size={16} /> Reconnect</button>
            <button type="button" className="button secondary" onClick={() => { setSnapshot(true); setRetry((count) => count + 1) }}><ArrowDownToLine size={16} /> Load snapshot</button>
          </div>
        </section>
      ) : <div className="workspace-grid practice-grid">
        <section className="board-workbench watch-board" aria-label="Broadcast position">
          <div className="board-topline">{player(flipped ? 'w' : 'b')}<button type="button" className="button quiet" onClick={() => flip(!flipped)}>Flip board</button></div>
          <div className={analysisEnabled && !terminal ? 'board-layout' : undefined}>
            {analysisEnabled && !terminal && <EvalBar score={best?.score} flipped={flipped} />}
            <StudyBoard key={JSON.stringify([key, rootFen])} id="broadcast" label="Broadcast chessboard" node={node} flipped={flipped} interactive={!terminal} bestMove={best?.moves[0]} play={tryMove} />
          </div>
          <div className="watch-board-footer">{player(flipped ? 'b' : 'w')}
            <div className="navigation" role="group" aria-label="Broadcast move navigation">
              <button type="button" className="icon-button" aria-label="Previous move" disabled={ply === 0} onClick={() => setReviewCursor(line[ply - 1].id)}><ArrowLeft size={17} /></button>
              <button type="button" className="icon-button" aria-label="Next move" disabled={ply === end} onClick={() => setReviewCursor(line[ply + 1].id)}><ArrowRight size={17} /></button>

            </div>
          </div>
          <div className="watch-board-tools">
            <span className="watch-position-mode" role="status">{exploration ? 'Your variation' : reviewCursor ? 'Replay' : 'Broadcast position'}</span>
            <button type="button" className="button primary" disabled={terminal} onClick={() => {
              setRequestAt(positionKey)
              if (analysis.status === 'error') analysis.retry()
            }}><Crosshair size={16} />Best next move</button>
            {!chess960 && <button type="button" className="button secondary" onClick={() => setEditingFen(fen)}><PencilRuler size={15} />Set up position</button>}
            <button type="button" className="button secondary" disabled={!exploration && !reviewCursor} onClick={returnToBroadcast}><FlagTriangleRight size={16} />Reset to live</button>
            {requested && <p role="status" className="watch-best-answer">{suggestion ? `Stockfish recommends ${suggestion}.` : analysis.status === 'error' ? analysis.error : 'Stockfish is finding the best move…'}</p>}
            {(exploration || reviewCursor) && <small className="watch-clock-caption">Player clocks follow the broadcast.</small>}
          </div>
          <LiveAnalysisLink target={analysisId} best={best} fen={fen} chess960={chess960} />
        </section>
        <aside className="analysis-sidebar">
          <LivePositionAnalysis id={analysisId} fen={fen} chess960={chess960} engine={analysis} enabled={analysisEnabled} reviewing={!exploration && !!reviewCursor && ply < end}
            terminal={terminal} onToggle={() => setAnalysisEnabled(!analysisEnabled)} />
          <section className="panel training-panel" aria-labelledby="watch-boards-heading">
            <div className="training-body">
              <h2 id="watch-boards-heading" className="small-panel-title">Round boards</h2>
              <label className="field"><span>Board</span><select value={key} onChange={(event) => { view(event.target.value); returnToBroadcast(); setSaveStatus('') }}>
                {Object.entries(boards).map(([id, { study: game }], index) => <option value={id} key={id}>{index + 1}. {game.headers.White || 'White'} vs {game.headers.Black || 'Black'}</option>)}
              </select></label>
              {feed !== 'live' && <button type="button" className="button secondary" onClick={() => { setSnapshot(false); setRetry((count) => count + 1) }}><RefreshCw size={16} /> Refresh round</button>}
            </div>
          </section>
          {line.length > 1 && <MoveList study={displayed!} cursor={node.id} onSelect={selectMove} onExample={() => {}} />}
          {selectedGame.result !== '*' && <section className="panel training-panel">
            <div className="training-body">
              <h2 className="small-panel-title">Study this game</h2>
              <div className="analysis-game-actions">
                <button type="button" className="button primary" onClick={() => onOpen(libraryGame(displayed!), node.id)}>Open in analysis <ArrowUpRight size={16} /></button>
                <button type="button" className="button secondary" onClick={() => void save(false)}><BookmarkPlus size={16} /> Save game</button>
                <button type="button" className="button secondary" onClick={() => void save(true)}>Save position</button>
              </div>
              {saveStatus && <p className="field-hint" role="status">{saveStatus}</p>}
            </div>
          </section>}
        </aside>
      </div>}
    </>}
    {editingFen && <PositionEditor fen={editingFen} flipped={flipped} onClose={() => setEditingFen(undefined)} onApply={(position) => {
      const study = createStudy(position)
      setExploration({ study, tip: 'root' })
      setReviewCursor(undefined)
      setRequestAt(undefined)
      setEditingFen(undefined)
    }} />}
  </main>
}
