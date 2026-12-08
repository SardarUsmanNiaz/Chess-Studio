import { useMemo } from 'react'
import { Activity } from 'lucide-react'
import { Area, AreaChart, ReferenceDot, ReferenceLine, Tooltip, XAxis, YAxis } from 'recharts'
import { scoreLabel } from '../engine/uci'
import { analyzeGameCharacter } from '../lib/gameCharacter'
import { formatReviewedMove, isReviewMoment, winPercent, type MoveKind, type ReviewReport } from '../lib/review'

type PlotPoint = { ply: number; chance: number; evaluation: string; label: string; kind?: MoveKind }

export function ReviewGraph({ report, selected, onSelect }: { report: ReviewReport; selected: number; onSelect: (ply: number) => void }) {
  const points = useMemo<PlotPoint[]>(() => [
    { ply: 0, chance: winPercent(report.startScore) - 50, evaluation: scoreLabel(report.startScore), label: 'Starting position' },
    ...report.plies.map((move, index) => ({
      ply: index + 1, chance: winPercent(move.afterScore) - 50, evaluation: scoreLabel(move.afterScore),
      label: formatReviewedMove(move), kind: move.kind,
    })),
  ], [report])
  const character = useMemo(() => analyzeGameCharacter(report), [report])
  const sharpSet = useMemo(() => new Set(character.sharpPlies), [character.sharpPlies])
  const point = points[selected] ?? points[0]
  return (
    <section className="panel review-graph" aria-labelledby="review-graph-title">
      <div className="review-section-title"><h2 id="review-graph-title"><Activity size={16} aria-hidden="true" /> Evaluation across the game</h2><span>{point.evaluation}</span></div>
      <div className="review-chart-plot" aria-label="Click the evaluation graph to go to a move">
        <AreaChart
          responsive
          style={{ width: '100%', height: '100%' }}
          data={points}
          margin={{ top: 25, right: 10, left: 10, bottom: 25 }}
          onClick={(event) => {
            const ply = event?.activeLabel
            if (ply !== undefined && ply !== null && Number.isFinite(Number(ply))) onSelect(Number(ply))
          }}
        >
          <XAxis dataKey="ply" hide />
          <YAxis domain={[-50, 50]} hide />
          <ReferenceLine y={0} stroke="var(--muted)" strokeDasharray="3 5" opacity={0.55} />
          <ReferenceLine x={point.ply} stroke="var(--accent)" opacity={0.38} />
          <Area type="linear" dataKey="chance" baseValue={0} stroke="var(--accent)" strokeWidth={2.2} fill="var(--accent)" fillOpacity={0.18} isAnimationActive={false} />
          {points.filter(({ ply, kind }) => ply !== selected && kind && isReviewMoment(kind)).map(({ ply, chance, kind }) => (
            <ReferenceDot key={ply} x={ply} y={chance} r={sharpSet.has(ply) ? 4.5 : 3.5} fill={`var(--grade-${kind!.toLowerCase()})`} stroke={sharpSet.has(ply) ? '#ffffff' : 'var(--inset)'} strokeWidth={1.5} />
          ))}
          <ReferenceDot x={point.ply} y={point.chance} r={5} fill={point.kind ? `var(--grade-${point.kind.toLowerCase()})` : 'var(--accent)'} stroke="var(--inset)" strokeWidth={2} />
          <Tooltip
            labelFormatter={(value) => {
              const point = points[Number(value)]
              return point?.kind ? `${point.label} · ${point.kind}` : point?.label
            }}
            formatter={(_, __, item) => [item.payload?.evaluation, 'Evaluation']}
            contentStyle={{ background: 'var(--surface)', borderColor: 'var(--border)', borderRadius: 8, color: 'var(--ink)' }}
            itemStyle={{ color: 'var(--ink)' }}
            cursor={{ stroke: 'var(--muted)', opacity: 0.45 }}
          />
        </AreaChart>
        <span className="review-chart-axis top" aria-hidden="true">White edge</span>
        <span className="review-chart-axis bottom" aria-hidden="true">Black edge</span>
      </div>
      <label className="review-slider">
        <span>Game position</span>
        <input type="range" min={0} max={points.length - 1} value={selected} onChange={(event) => onSelect(Number(event.target.value))} aria-valuetext={`${point.label}, evaluation ${point.evaluation}`} />
        <output>{point.label}</output>
      </label>
    </section>
  )
}
