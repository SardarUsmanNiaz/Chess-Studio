import { useEffect, useMemo, useState } from 'react'
import { Brain, Check, Download } from 'lucide-react'
import { Cell, LabelList, ReferenceLine, ResponsiveContainer, Scatter, ScatterChart, Tooltip, XAxis, YAxis } from 'recharts'
import { downloadMaiaWeights, isMaiaModelCached, MAIA_ELO_BANDS, predictMaiaPolicy, type MaiaElo } from '../engine/maia'
import type { EngineLine } from '../engine/uci'
import { winPercent } from '../lib/review'

type MovePoint = {
  uci: string
  san: string
  humanPct: number
  qualityPct: number
  quadrant: 'natural-best' | 'hidden-brilliancy' | 'human-trap' | 'unlikely-mistake'
}

const QUADRANT_COLOR: Record<MovePoint['quadrant'], string> = {
  'natural-best': '#81b64c',
  'hidden-brilliancy': '#38bdf8',
  'human-trap': '#f87171',
  'unlikely-mistake': '#9ca3af',
}

const QUADRANT_LABEL: Record<MovePoint['quadrant'], string> = {
  'natural-best': 'Natural & Best',
  'hidden-brilliancy': 'Hidden Brilliancy',
  'human-trap': 'Human Trap',
  'unlikely-mistake': 'Unlikely Mistake',
}

export function MoveMapChart({
  fen,
  engineLines,
  chess960 = false,
  onPlayMove,
}: {
  fen: string
  engineLines: readonly EngineLine[]
  chess960?: boolean
  onPlayMove?: (uci: string) => void
}) {
  const [elo, setElo] = useState<MaiaElo>(1500)
  const [cached, setCached] = useState(false)
  const [downloading, setDownloading] = useState(false)
  const [downloadNote, setDownloadNote] = useState('')

  useEffect(() => {
    let active = true
    const timer = window.setTimeout(() => {
      void isMaiaModelCached(elo).then((ok) => { if (active) setCached(ok) })
    }, 350)
    return () => { active = false; window.clearTimeout(timer) }
  }, [elo])

  const engineSig = engineLines.slice(0, 4).map((l) => `${l.moves[0] ?? ''}:${l.score.kind === 'mate' ? `m${l.score.value}` : Math.round(l.score.value / 35)}`).join('|')
  const points = useMemo<MovePoint[]>(() => {
    try {
      const turn = fen.split(' ')[1] === 'b' ? 'b' : 'w'
      const bestWin = engineLines[0] ? winPercent(engineLines[0].score, turn) : 50
      const { estimates } = predictMaiaPolicy(fen, elo, engineLines, chess960)
      return estimates.slice(0, 12).map((item) => {
        const qualityPct = item.engineWinPct !== undefined
          ? Math.max(8, Math.min(100, Math.round(100 - Math.max(0, bestWin - item.engineWinPct) * 2.1)))
          : Math.round(45 + item.probability * 45)
        return {
          uci: item.uci,
          san: item.san,
          humanPct: Math.round(item.probability * 100),
          qualityPct,
          quadrant: item.quadrant,
        }
      })
    } catch {
      return []
    }
  }, [fen, elo, engineSig, chess960])

  async function cacheWeights() {
    if (downloading) return
    setDownloading(true)
    setDownloadNote('')
    try {
      const { bytes } = await downloadMaiaWeights(elo)
      setCached(true)
      setDownloadNote(`Cached ${(bytes / 1024 / 1024).toFixed(1)} MB locally`)
    } catch (cause) {
      setDownloadNote(cause instanceof Error ? cause.message : 'Offline — using local Maia model')
    } finally {
      setDownloading(false)
    }
  }

  return (
    <section className="panel move-map-panel" aria-label="Maia vs Stockfish Move Map">
      <div className="move-map-head">
        <div className="move-map-title">
          <Brain size={16} aria-hidden="true" />
          <div>
            <h3>Maia vs. Stockfish Move Map</h3>
            <small>Human likelihood vs. engine quality · Click a move to play it</small>
          </div>
        </div>
        <div className="move-map-controls">
          <select aria-label="Maia rating band" value={elo} onChange={(e) => setElo(Number(e.target.value) as MaiaElo)}>
            {MAIA_ELO_BANDS.map((band) => <option key={band} value={band}>Maia {band}</option>)}
          </select>
          <button
            type="button"
            className="button quiet"
            disabled={downloading || cached}
            title="Optionally download 3.3 MB ONNX neural weights to IndexedDB"
            onClick={() => void cacheWeights()}
          >
            {cached ? <><Check size={13} /> ONNX cached</> : <><Download size={13} /> {downloading ? 'Caching…' : 'ONNX'}</>}
          </button>
        </div>
      </div>

      {downloadNote && <p className="field-hint" style={{ margin: 0 }}>{downloadNote}</p>}

      <div className="move-map-legend" aria-hidden="true">
        <span><i style={{ background: QUADRANT_COLOR['natural-best'] }} /> Natural &amp; Best</span>
        <span><i style={{ background: QUADRANT_COLOR['hidden-brilliancy'] }} /> Hidden Brilliancy</span>
        <span><i style={{ background: QUADRANT_COLOR['human-trap'] }} /> Human Trap</span>
      </div>

      <div className="move-map-chart" aria-label="4-quadrant scatter plot of candidate moves">
        <ResponsiveContainer width="100%" height={190}>
          <ScatterChart margin={{ top: 18, right: 18, bottom: 14, left: 0 }}>
            <XAxis type="number" dataKey="humanPct" domain={[0, 70]} unit="%" tick={{ fill: 'var(--muted)', fontSize: 10 }} name="Human likelihood" />
            <YAxis type="number" dataKey="qualityPct" domain={[0, 105]} unit="%" tick={{ fill: 'var(--muted)', fontSize: 10 }} width={34} name="Engine quality" />
            <ReferenceLine x={14} stroke="var(--border)" strokeDasharray="3 4" />
            <ReferenceLine y={82} stroke="var(--border)" strokeDasharray="3 4" />
            <Tooltip
              cursor={{ strokeDasharray: '3 3' }}
              content={({ active, payload }) => {
                if (!active || !payload?.length) return null
                const pt = payload[0].payload as MovePoint
                return (
                  <div style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 8, padding: '6px 9px', fontSize: 12 }}>
                    <strong>{pt.san}</strong> · <span style={{ color: QUADRANT_COLOR[pt.quadrant] }}>{QUADRANT_LABEL[pt.quadrant]}</span>
                    <div>Human: {pt.humanPct}% · Quality: {pt.qualityPct}%</div>
                  </div>
                )
              }}
            />
            <Scatter
              data={points.slice(0, 8)}
              isAnimationActive={false}
              onClick={(entry) => {
                const pt = entry as unknown as MovePoint
                if (pt?.uci && onPlayMove) onPlayMove(pt.uci)
              }}
            >
              <LabelList dataKey="san" position="top" offset={6} style={{ fill: 'var(--ink)', fontSize: 10, fontWeight: 700 }} />
              {points.slice(0, 8).map((pt) => (
                <Cell key={pt.uci} fill={QUADRANT_COLOR[pt.quadrant]} style={{ cursor: onPlayMove ? 'pointer' : 'default' }} />
              ))}
            </Scatter>
          </ScatterChart>
        </ResponsiveContainer>
      </div>

      <div className="move-map-chips">
        {points.slice(0, 6).map((pt) => (
          <button
            key={pt.uci}
            type="button"
            className="move-map-chip"
            style={{ borderColor: QUADRANT_COLOR[pt.quadrant] }}
            onClick={() => onPlayMove?.(pt.uci)}
            title={`${QUADRANT_LABEL[pt.quadrant]} — Human ${pt.humanPct}%, Engine ${pt.qualityPct}%`}
          >
            <strong>{pt.san}</strong>
            <span>{pt.humanPct}%</span>
          </button>
        ))}
      </div>
    </section>
  )
}
