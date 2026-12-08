import { ChevronRight, Clock3 } from 'lucide-react'
import { formatReviewedMove, type ReviewedPly } from '../lib/review'
import { formatReviewDuration, reviewClockHighlights, type ReviewMoveClock } from '../lib/reviewClocks'
import type { ReviewSide } from '../lib/reviewOverview'

export function ReviewClockInsights({ moves, clocks, side, onInspect }: {
  moves: ReviewedPly[]; clocks: ReadonlyMap<string, ReviewMoveClock>; side: ReviewSide; onInspect: (index: number) => void
}) {
  const { longest, pressure, quick } = reviewClockHighlights(moves, clocks, side)
  const rows = []
  if (longest && longest.index !== pressure?.index) rows.push({
    ...longest, label: 'Longest think', detail: formatReviewDuration(longest.clock.spentMs!),
  })
  if (pressure) rows.push({
    ...pressure, label: 'Costly move on a low clock', detail: `${formatReviewDuration(pressure.clock.beforeMs!)} left before the move`,
  })
  else if (quick && quick.index !== longest?.index) rows.push({
    ...quick, label: 'Quick mistake', detail: `${formatReviewDuration(quick.clock.spentMs!)} spent on the move`,
  })
  if (!rows.length) return null

  return (
    <section className="panel review-clock-insights" aria-labelledby="review-clocks-title">
      <div className="review-section-title"><h2 id="review-clocks-title"><Clock3 size={16} aria-hidden="true" /> Time insights</h2></div>
      <div className="review-clock-rows">
        {rows.map(({ index, move, label, detail }) => (
          <button type="button" key={index} className="review-clock-row" onClick={() => onInspect(index)}>
            <span><strong>{label}</strong><small>{formatReviewedMove(move)}</small></span>
            <span>{detail}</span><ChevronRight size={16} aria-hidden="true" />
          </button>
        ))}
      </div>
    </section>
  )
}
