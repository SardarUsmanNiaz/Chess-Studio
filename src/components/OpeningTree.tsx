import { useMemo, useState } from 'react'
import { DEFAULT_POSITION, type Color } from 'chess.js'
import { AlertTriangle, ArrowUpRight, GitBranch, RotateCcw, Search, UserSearch } from 'lucide-react'
import { importPublicGames, type ImportSource } from '../lib/importers'
import type { LibraryGame } from '../lib/library'
import { buildPersonalOpeningTree, findOpeningLeaks } from '../lib/personalOpeningTree'
import { addMoves, createStudy, type Study } from '../lib/study'
import { MiniBoard } from './MiniBoard'
import './openingTree.css'

export function OpeningTree({
  games,
  onOpenAnalysis,
}: {
  games: readonly LibraryGame[]
  onOpenAnalysis: (study: Study, cursor?: string) => void
}) {
  const [mode, setMode] = useState<'mine' | 'opponent'>('mine')
  const [side, setSide] = useState<Color>('w')
  const [pathUci, setPathUci] = useState<string[]>([])
  const [oppSource, setOppSource] = useState<ImportSource>('chesscom')
  const [oppName, setOppName] = useState('')
  const [oppGames, setOppGames] = useState<LibraryGame[]>([])
  const [scoutedName, setScoutedName] = useState('')
  const [loadingOpp, setLoadingOpp] = useState(false)
  const [oppError, setOppError] = useState('')

  const activeGames = mode === 'mine' ? games : oppGames
  const playerFilter = mode === 'opponent' ? scoutedName : undefined

  const tree = useMemo(
    () => buildPersonalOpeningTree(activeGames, side, pathUci, playerFilter),
    [activeGames, side, pathUci, playerFilter],
  )
  const leaks = useMemo(
    () => findOpeningLeaks(activeGames, side, playerFilter),
    [activeGames, side, playerFilter],
  )

  const currentFen = useMemo(() => {
    if (!pathUci.length) return DEFAULT_POSITION
    try {
      const built = addMoves(createStudy(DEFAULT_POSITION), 'root', pathUci)
      return built.study.nodes[built.cursor].fen
    } catch {
      return DEFAULT_POSITION
    }
  }, [pathUci])

  async function scoutOpponent(event: React.FormEvent) {
    event.preventDefault()
    if (!oppName.trim() || loadingOpp) return
    setLoadingOpp(true)
    setOppError('')
    try {
      const batch = await importPublicGames(oppSource, oppName.trim(), 40)
      setOppGames(batch.games)
      setScoutedName(oppName.trim())
      setPathUci([])
    } catch (cause) {
      setOppError(cause instanceof Error ? cause.message : 'Could not fetch opponent games.')
    } finally {
      setLoadingOpp(false)
    }
  }

  function openInAnalysis(moves: string[], title: string) {
    try {
      const built = addMoves(createStudy(DEFAULT_POSITION, { Event: title }), 'root', moves)
      onOpenAnalysis(built.study, built.cursor)
    } catch { /* ignore */ }
  }

  return (
    <div className="opening-tree-shell">
      <div className="panel opening-tree-toolbar">
        <div className="segmented" role="group" aria-label="OpeningTree mode">
          <button type="button" aria-pressed={mode === 'mine'} onClick={() => { setMode('mine'); setPathUci([]) }}>
            <GitBranch size={15} /> My OpeningTree
          </button>
          <button type="button" aria-pressed={mode === 'opponent'} onClick={() => { setMode('opponent'); setPathUci([]) }}>
            <UserSearch size={15} /> Opponent Scout
          </button>
        </div>

        <div className="segmented" role="group" aria-label="OpeningTree color">
          <button type="button" aria-pressed={side === 'w'} onClick={() => { setSide('w'); setPathUci([]) }}>As White</button>
          <button type="button" aria-pressed={side === 'b'} onClick={() => { setSide('b'); setPathUci([]) }}>As Black</button>
        </div>

        {mode === 'opponent' && (
          <form className="opening-scout-form" onSubmit={(e) => void scoutOpponent(e)}>
            <select value={oppSource} onChange={(e) => setOppSource(e.target.value as ImportSource)} aria-label="Opponent platform">
              <option value="chesscom">Chess.com</option>
              <option value="lichess">Lichess</option>
            </select>
            <input
              type="text"
              value={oppName}
              onChange={(e) => setOppName(e.target.value)}
              placeholder="Opponent username…"
              aria-label="Opponent username"
            />
            <button type="submit" className="button primary" disabled={loadingOpp || !oppName.trim()}>
              <Search size={15} /> {loadingOpp ? 'Scouting…' : 'Scout 40 games'}
            </button>
          </form>
        )}
      </div>

      {oppError && <p className="form-error" role="alert">{oppError}</p>}

      <div className="opening-tree-grid">
        <section className="panel opening-tree-main" aria-label="Interactive opening tree">
          <div className="opening-tree-head">
            <MiniBoard fen={currentFen} flipped={side === 'b'} size={96} />
            <div className="opening-tree-head-info">
              <h2>
                {mode === 'mine'
                  ? `Your repertoire as ${side === 'w' ? 'White' : 'Black'}`
                  : scoutedName
                    ? `${scoutedName} as ${side === 'w' ? 'White' : 'Black'}`
                    : 'Scout any opponent’s opening tree'}
              </h2>
              <p>
                {tree.totalGames > 0
                  ? `${tree.totalGames} games · ${tree.wins}W – ${tree.draws}D – ${tree.losses}L (${tree.scorePct}% score)`
                  : mode === 'mine'
                    ? 'Import games in Library or play bot games to populate your OpeningTree.'
                    : 'Enter a Chess.com or Lichess username above to map their opening repertoire.'}
              </p>
              <div className="opening-tree-crumbs">
                <button type="button" className="crumb-btn" onClick={() => setPathUci([])}>Start</button>
                {tree.pathSan.map((san, idx) => (
                  <button
                    key={`${idx}-${san}`}
                    type="button"
                    className="crumb-btn"
                    onClick={() => setPathUci(pathUci.slice(0, idx + 1))}
                  >
                    {idx % 2 === 0 ? `${Math.floor(idx / 2) + 1}. ` : ''}{san}
                  </button>
                ))}
                {pathUci.length > 0 && (
                  <>
                    <button type="button" className="crumb-btn" onClick={() => setPathUci(pathUci.slice(0, -1))}>
                      <RotateCcw size={12} /> Back
                    </button>
                    <button
                      type="button"
                      className="crumb-btn accent"
                      onClick={() => openInAnalysis(pathUci, `OpeningTree: ${tree.pathSan.join(' ')}`)}
                    >
                      Analyze <ArrowUpRight size={12} />
                    </button>
                  </>
                )}
              </div>
            </div>
          </div>

          {tree.moves.length > 0 ? (
            <div className="opening-tree-moves">
              {tree.moves.map((move) => {
                const winPct = Math.round((100 * move.wins) / move.games)
                const drawPct = Math.round((100 * move.draws) / move.games)
                const lossPct = Math.max(0, 100 - winPct - drawPct)
                return (
                  <button
                    key={move.uci}
                    type="button"
                    className="opening-tree-row"
                    data-leak={move.isLeak}
                    onClick={() => setPathUci([...pathUci, move.uci])}
                  >
                    <span className="tree-move-san">
                      <strong>{move.san}</strong>
                      {move.isLeak && <span className="tree-leak-badge"><AlertTriangle size={11} /> Leak</span>}
                    </span>
                    <span className="tree-move-games">{move.games} {move.games === 1 ? 'game' : 'games'}</span>
                    <span className="tree-wdl-bar" aria-label={`${winPct}% win, ${drawPct}% draw, ${lossPct}% loss`}>
                      <i className="wdl-w" style={{ width: `${winPct}%` }} />
                      <i className="wdl-d" style={{ width: `${drawPct}%` }} />
                      <i className="wdl-l" style={{ width: `${lossPct}%` }} />
                    </span>
                    <span className="tree-move-score">{move.scorePct}%</span>
                  </button>
                )
              })}
            </div>
          ) : (
            <p className="field-hint" style={{ padding: '14px 16px' }}>No further recorded continuations from this position.</p>
          )}
        </section>

        <aside className="panel opening-tree-leaks" aria-label="Opening leaks detected">
          <div className="panel-heading">
            <div className="panel-title">
              <span className="panel-icon"><AlertTriangle size={17} /></span>
              <div>
                <h3>{mode === 'mine' ? 'Your opening leaks' : 'Opponent target lines'}</h3>
                <p>Lines scoring 40% or lower (2+ games)</p>
              </div>
            </div>
          </div>
          {leaks.length > 0 ? (
            <div className="opening-leak-list">
              {leaks.map((leak) => {
                const lineText = leak.pathSan.map((s, i) => i % 2 === 0 ? `${Math.floor(i / 2) + 1}. ${s}` : s).join(' ')
                return (
                  <div key={leak.pathUci.join('-')} className="opening-leak-card">
                    <div className="opening-leak-top">
                      <strong>{lineText}</strong>
                      <span className="tree-leak-badge">{leak.scorePct}%</span>
                    </div>
                    <small>{leak.games} games · {leak.wins}W–{leak.draws}D–{leak.losses}L</small>
                    <div className="opening-leak-actions">
                      <button type="button" className="button quiet" onClick={() => setPathUci(leak.pathUci)}>Inspect tree</button>
                      <button type="button" className="button secondary" onClick={() => openInAnalysis(leak.pathUci, `Fix opening leak: ${lineText}`)}>
                        Drill this leak <ArrowUpRight size={14} />
                      </button>
                    </div>
                  </div>
                )
              })}
            </div>
          ) : (
            <p className="field-hint" style={{ padding: '0 16px 16px' }}>
              No recurring opening leaks detected yet for {side === 'w' ? 'White' : 'Black'}.
            </p>
          )}
        </aside>
      </div>
    </div>
  )
}
