import { useEffect, useMemo, useState } from 'react'
import { Compass, Database, Globe2, LibraryBig } from 'lucide-react'
import type { LibraryGame } from '../lib/library'
import { exploreLocalGames, fetchRemoteExplorer, winBarPercents, type ExplorerResult, type ExplorerSource } from '../lib/openingExplorer'
import './openingExplorer.css'

const formatCount = (n: number) => n >= 1_000_000 ? `${(n / 1_000_000).toFixed(1)}M` : n >= 1000 ? `${(n / 1000).toFixed(1)}k` : String(n)

export function OpeningExplorer({ fen, chess960, games, onPlayMove, onPreview }: {
  fen: string
  chess960?: boolean
  games: readonly LibraryGame[]
  onPlayMove: (uci: string) => void
  onPreview?: (uci?: string) => void
}) {
  const [source, setSource] = useState<ExplorerSource>('local')
  const [remote, setRemote] = useState<{ key: string; result?: ExplorerResult; loading: boolean; error?: string }>({ key: '', loading: false })

  const localResult = useMemo(() => exploreLocalGames(games, fen), [games, fen])
  const remoteKey = `${source}|${fen}`

  useEffect(() => {
    if (source === 'local' || chess960) return
    const controller = new AbortController()
    setRemote({ key: remoteKey, loading: true })
    void fetchRemoteExplorer(source, fen, controller.signal)
      .then((result) => { if (!controller.signal.aborted) setRemote({ key: remoteKey, result, loading: false }) })
      .catch((cause: unknown) => {
        if (!controller.signal.aborted) {
          setRemote({ key: remoteKey, loading: false, error: cause instanceof Error ? cause.message : 'Could not reach the Lichess Explorer.' })
        }
      })
    return () => controller.abort()
  }, [source, fen, chess960, remoteKey])

  const active = source === 'local' ? localResult : remote.key === remoteKey ? remote.result : undefined
  const loading = source !== 'local' && remote.loading && remote.key === remoteKey
  const error = source !== 'local' && remote.key === remoteKey ? remote.error : undefined

  return (
    <section className="explorer-panel" aria-label="Opening explorer">
      <div className="explorer-sources" role="group" aria-label="Explorer database">
        <button type="button" aria-pressed={source === 'local'} onClick={() => setSource('local')}>
          <LibraryBig size={14} /> My games
        </button>
        <button type="button" aria-pressed={source === 'masters'} disabled={chess960} onClick={() => setSource('masters')}>
          <Database size={14} /> Masters
        </button>
        <button type="button" aria-pressed={source === 'lichess'} disabled={chess960} onClick={() => setSource('lichess')}>
          <Globe2 size={14} /> Club DB
        </button>
      </div>

      {active?.opening && (
        <div className="explorer-opening-tag">
          <Compass size={14} aria-hidden="true" />
          <strong>{active.opening.eco}</strong>
          <span>{active.opening.name}</span>
        </div>
      )}

      {loading ? (
        <p className="explorer-status" role="status">Loading opening statistics…</p>
      ) : error ? (
        <p className="explorer-status explorer-error" role="alert">Offline or unavailable ({error}). Switch to My games for offline stats.</p>
      ) : !active || !active.moves.length ? (
        <p className="explorer-status">
          {source === 'local'
            ? 'No games in your library reach this position yet. Switch to Masters or Club DB to browse theory.'
            : 'No games found in this database for the current position.'}
        </p>
      ) : (
        <div className="explorer-table" role="list" aria-label="Candidate opening moves">
          <div className="explorer-table-head" aria-hidden="true">
            <span>Move</span>
            <span>Games</span>
            <span>White · Draw · Black</span>
          </div>
          {active.moves.slice(0, 10).map((move) => {
            const pct = winBarPercents(move)
            return (
              <button
                key={move.uci}
                type="button"
                role="listitem"
                className="explorer-row"
                onClick={() => { onPreview?.(undefined); onPlayMove(move.uci) }}
                onMouseEnter={() => onPreview?.(move.uci)}
                onMouseLeave={() => onPreview?.(undefined)}
                onFocus={() => onPreview?.(move.uci)}
                onBlur={() => onPreview?.(undefined)}
                aria-label={`${move.san}, ${move.total} games, White ${pct.white}%, Draw ${pct.draws}%, Black ${pct.black}%`}
              >
                <strong className="explorer-san">{move.san}</strong>
                <span className="explorer-count">{formatCount(move.total)}</span>
                <span className="explorer-bar" aria-hidden="true">
                  {pct.white > 0 && <span className="explorer-bar-w" style={{ width: `${pct.white}%` }}>{pct.white >= 18 ? `${pct.white}%` : ''}</span>}
                  {pct.draws > 0 && <span className="explorer-bar-d" style={{ width: `${pct.draws}%` }}>{pct.draws >= 18 ? `${pct.draws}%` : ''}</span>}
                  {pct.black > 0 && <span className="explorer-bar-b" style={{ width: `${pct.black}%` }}>{pct.black >= 18 ? `${pct.black}%` : ''}</span>}
                </span>
              </button>
            )
          })}
        </div>
      )}
    </section>
  )
}
