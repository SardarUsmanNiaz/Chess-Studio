import { useMemo, useRef, useState } from 'react'
import { Activity, AlertTriangle, Award, Bot, Brain, Crosshair, Crown, Flag, Flame, GraduationCap, ImageDown, Radar as RadarIcon, Sparkles, Tag, TrendingUp, Zap } from 'lucide-react'
import { CartesianGrid, Line, LineChart, PolarAngleAxis, PolarGrid, PolarRadiusAxis, Radar, RadarChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { ENDGAME_DRILLS } from '../data/drills'
import type { DrillProgress, SavedReview } from '../db/local'
import { scoutUnreviewedGames, type BatchScoutProgress } from '../lib/batchReview'
import { computeBotCrowns } from '../lib/botPersonalities'
import { exportDnaCardPng } from '../lib/dnaCardExport'
import { studySignature, type LibraryGame } from '../lib/library'
import type { StoredMistakeTag } from '../lib/mistakeTags'
import { findOpening, openingFamily } from '../lib/openings'
import type { PersonalPuzzle } from '../lib/puzzles'
import { defaultPuzzleRatingProfile, type PuzzleRatingProfile } from '../lib/ratedPuzzles'
import type { ReviewReport } from '../lib/review'
import { buildScoutingReport } from '../lib/scoutingReport'
import { aggregateMotifBlindspots, bestOpeningStats } from '../lib/statsInsights'
import { computeStreakSummary, type DailyActivity } from '../lib/streaks'
import './stats.css'

const phaseNames = ['Opening', 'Middlegame', 'Endgame'] as const
const dateFormat = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' })
const mean = (values: number[]) => values.length ? values.reduce((total, value) => total + value, 0) / values.length : undefined

export function Stats({
  games,
  reviews,
  puzzles = [],
  mistakeTags = [],
  puzzleStats = defaultPuzzleRatingProfile,
  drills = [],
  activity = [],
  playerName,
  onLibrary,
  onPlayPosition,
  onStartWorkout,
  onStoreReview,
}: {
  games: LibraryGame[]
  reviews: SavedReview[]
  puzzles?: readonly PersonalPuzzle[]
  mistakeTags?: readonly StoredMistakeTag[]
  puzzleStats?: PuzzleRatingProfile
  drills?: readonly DrillProgress[]
  activity?: readonly DailyActivity[]
  playerName?: string
  onLibrary: () => void
  onPlayPosition?: (fen: string, chess960: boolean) => void
  onStartWorkout?: () => void
  onStoreReview?: (game: LibraryGame, report: ReviewReport) => Promise<void>
}) {
  const [scoutProgress, setScoutProgress] = useState<BatchScoutProgress>()
  const [exportingDna, setExportingDna] = useState(false)
  const [scoutMessage, setScoutMessage] = useState('')
  const abortRef = useRef<AbortController | undefined>(undefined)

  const byId = new Map(games.map((game) => [game.id, game]))
  const entries = reviews.flatMap(({ gameId, report, signature }) => {
    const game = byId.get(gameId)
    if (!game || studySignature(game.study) !== signature) return []
    const plies = report.plies.filter((ply) => !game.myColor || game.myColor === ply.color)
    const accuracy = game.myColor ? report.accuracy[game.myColor] ?? undefined : mean(Object.values(report.accuracy).filter((number): number is number => number !== null))
    const opening = report.opening ?? findOpening(game.study)
    return [{ game, accuracy, plies, opening, blunders: plies.filter((ply) => ply.kind === 'Blunder').length }]
  }).sort((a, b) => a.game.playedAt - b.game.playedAt)

  const unreviewedCount = useMemo(() => {
    const sigs = new Set(reviews.map((r) => `${r.gameId}|${r.signature}`))
    return games
      .filter((g) => g.study.nodes.root.children.length > 0 && !sigs.has(`${g.id}|${studySignature(g.study)}`))
      .slice(0, 20)
      .length
  }, [games, reviews])

  const crowns = useMemo(() => computeBotCrowns(games), [games])
  const streak = useMemo(() => computeStreakSummary(activity), [activity])
  const completedDrills = drills.filter((d) => d.completed).length
  const blindspots = useMemo(() => aggregateMotifBlindspots(entries.flatMap((e) => e.plies)).slice(0, 6), [entries])
  const bestOpenings = useMemo(() => bestOpeningStats(games), [games])
  const scouting = useMemo(() => buildScoutingReport(games, reviews, puzzles, mistakeTags), [games, reviews, puzzles, mistakeTags])
  const accuracy = mean(entries.flatMap((entry) => entry.accuracy === undefined ? [] : [entry.accuracy]))

  async function runBatchScout() {
    if (!onStoreReview || scoutProgress) return
    const controller = new AbortController()
    abortRef.current = controller
    setScoutMessage('')
    try {
      const result = await scoutUnreviewedGames(games, reviews, {
        limit: 20,
        depth: 12,
        signal: controller.signal,
        onProgress: setScoutProgress,
        onStoreReview,
      })
      setScoutMessage(
        result.reviewed > 0
          ? `Scouted ${result.reviewed} ${result.reviewed === 1 ? 'game' : 'games'} into your 6-Pillar DNA report.`
          : 'Your latest 20 games are already reviewed!',
      )
    } finally {
      abortRef.current = undefined
      setScoutProgress(undefined)
    }
  }

  async function downloadDnaCard() {
    if (exportingDna) return
    setExportingDna(true)
    try {
      const blob = await exportDnaCardPng(scouting, {
        playerName,
        puzzleRating: puzzleStats.rating,
        avgAccuracy: accuracy,
      })
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = `chess-studio-player-dna-${new Date().toLocaleDateString('sv-SE')}.png`
      link.click()
      window.setTimeout(() => URL.revokeObjectURL(url), 1500)
    } finally {
      setExportingDna(false)
    }
  }

  const scoutBanner = (
    <section className="panel stats-scout-bar" aria-label="25-Second Scouting Report">
      <div className="stats-scout-copy">
        <h2>25-Second Scouting Report &amp; Player DNA</h2>
        <p>
          {scoutProgress
            ? `Scouting ${scoutProgress.done}/${scoutProgress.total} games${scoutProgress.currentMatch ? ` · ${scoutProgress.currentMatch}` : ''}…`
            : scoutMessage || (unreviewedCount > 0
              ? `${unreviewedCount} recent ${unreviewedCount === 1 ? 'game is' : 'games are'} ready to batch-scout locally with Stockfish 18.`
              : entries.length > 0
                ? 'Your recent games are scouted — inspect your 6-pillar strengths, thrown leads, and tilt below.'
                : 'Import your Chess.com / Lichess archive or finish a bot game, then batch-scout 20 games locally in 25 seconds.')}
        </p>
      </div>
      <div className="stats-scout-actions">
        {onStoreReview && unreviewedCount > 0 && (
          scoutProgress ? (
            <button type="button" className="button secondary" onClick={() => abortRef.current?.abort()}>
              Cancel scout
            </button>
          ) : (
            <button type="button" className="button primary" onClick={() => void runBatchScout()}>
              <Zap size={16} /> Scout last {Math.min(20, unreviewedCount)} games
            </button>
          )
        )}
        {entries.length === 0 && unreviewedCount === 0 && (
          <button type="button" className="button primary" onClick={onLibrary}>
            Import games to scout
          </button>
        )}
        {entries.length > 0 && (
          <button type="button" className="button secondary" disabled={exportingDna} onClick={() => void downloadDnaCard()}>
            <ImageDown size={15} /> {exportingDna ? 'Exporting…' : 'Export DNA Card (PNG)'}
          </button>
        )}
      </div>
    </section>
  )

  const masteryStrip = (
    <div className="stats-metrics" style={{ marginBottom: 16 }}>
      {[
        { label: 'Puzzle rating', value: `${puzzleStats.rating}`, sub: `Peak ${puzzleStats.peak}`, icon: TrendingUp },
        { label: 'Bot crowns', value: `${crowns.earned} / ${crowns.max}`, sub: '14-bot ladder', icon: Crown },
        { label: 'Endgame drills', value: `${completedDrills} / ${ENDGAME_DRILLS.length}`, sub: 'Mastered', icon: GraduationCap },
        { label: 'Daily streak', value: `${streak.current} ${streak.current === 1 ? 'day' : 'days'}`, sub: streak.longest > 0 ? `Best ${streak.longest}d` : 'Start today', icon: Flame },
      ].map(({ label, value, sub, icon: Icon }) => (
        <section key={label} className="panel stat-metric">
          <span className="panel-icon"><Icon size={17} /></span>
          <div>
            <h2>{label}</h2>
            <strong className="stat-metric-val">{value}</strong>
            <small className="stat-metric-sub">{sub}</small>
          </div>
        </section>
      ))}
    </div>
  )

  if (!entries.length) return (
    <main className="workspace feature-workspace"><div className="workspace-heading"><div><h1>Training stats</h1><p>See where your decisions improve and where mistakes repeat.</p></div></div>
      {scoutBanner}
      {masteryStrip}
      <section className="panel stats-empty-dna">
        <div className="stats-empty-copy">
          <span className="large-panel-icon"><RadarIcon size={26} /></span>
          <h2>Unlock your 6-Pillar Player DNA</h2>
          <p>Review even 1 game (or batch-scout 20 from Library) to reveal your hexagon skill profile across Opening, Tactics, Conversion, Defense, Endgame, and Time Management — plus thrown-lead drills and tilt tracking.</p>
          <div className="analysis-game-actions">
            <button type="button" className="button primary" onClick={onLibrary}>Open game library</button>
          </div>
        </div>
        <div className="stats-empty-preview" aria-hidden="true">
          {['Opening', 'Tactics', 'Conversion', 'Defense', 'Endgame', 'Time'].map((pillar, i) => (
            <div key={pillar} className="stats-preview-pillar">
              <span>{pillar}</span>
              <div className="phase-track"><i style={{ width: `${58 + ((i * 11) % 34)}%`, opacity: 0.45 }} /></div>
            </div>
          ))}
        </div>
      </section>
    </main>
  )

  const phases = phaseNames.map((phase) => {
    const moves = entries.flatMap((entry) => entry.plies.filter((ply) => ply.phase === phase))
    const errors = moves.filter((ply) => ply.kind === 'Mistake' || ply.kind === 'Blunder').length
    return { phase, errors, total: moves.length, rate: moves.length ? (100 * errors) / moves.length : 0 }
  })
  const blunders = mean(entries.map((entry) => entry.blunders))
  const weakest = phases.filter((value) => value.errors > 0).sort((a, b) => b.rate - a.rate)[0]
  const openingStats = new Map<string, { name: string; accuracy: number[]; games: number; blunders: number }>()
  for (const entry of entries) {
    if (!entry.opening) continue
    const name = openingFamily(entry.opening.name)
    const row = openingStats.get(name) ?? { name, accuracy: [], games: 0, blunders: 0 }
    if (entry.accuracy !== undefined) row.accuracy.push(entry.accuracy)
    row.games++
    row.blunders += entry.blunders
    openingStats.set(name, row)
  }
  const weakestOpenings = [...openingStats.values()].map((row) => ({ ...row, average: mean(row.accuracy) })).sort((a, b) => (a.average ?? 101) - (b.average ?? 101) || b.blunders - a.blunders).slice(0, 8)
  const trend = entries.slice(-40).map(({ game, accuracy, blunders }, index) => ({
    index, date: dateFormat.format(game.playedAt), accuracy: accuracy === undefined ? null : Math.round(10 * accuracy) / 10, blunders,
    match: `${game.white} vs ${game.black}`,
  }))
  const puzzleTrend = puzzleStats.history.slice(-30).map((point, index) => ({
    index, date: dateFormat.format(point.date), rating: point.rating,
  }))

  return (
    <main className="workspace feature-workspace">
      <div className="workspace-heading"><div><h1>Training stats</h1><p>{entries.length} reviewed {entries.length === 1 ? 'game' : 'games'} in your local library.</p></div></div>
      {scoutBanner}
      {masteryStrip}
      <div className="stats-metrics">
        {[{ label: 'Average accuracy', value: accuracy === undefined ? '—' : `${accuracy.toFixed(1)}%`, icon: Activity },
          { label: 'Blunders per game', value: blunders?.toFixed(1) ?? '—', icon: Crosshair },
          { label: 'Highest mistake rate', value: weakest?.phase ?? '—', icon: Flag }].map(({ label, value, icon: Icon }) => (
          <section key={label} className="panel stat-metric"><span className="panel-icon"><Icon size={17} /></span><div><h2>{label}</h2><strong>{value}</strong></div></section>
        ))}
      </div>
      <div className="stats-grid">
        {/* 6-Pillar Player DNA Radar Card */}
        <section className="panel training-panel stats-dna-panel" aria-label="6-Pillar Player DNA">
          <div className="panel-heading">
            <div className="panel-title">
              <span className="panel-icon"><RadarIcon size={17} /></span>
              <div>
                <h2>6-Pillar Player DNA</h2>
                <p>Superpower: <strong>{scouting.strongestPillar.pillar}</strong> ({scouting.strongestPillar.score}) · Focus area: <strong>{scouting.weakestPillar.pillar}</strong> ({scouting.weakestPillar.score})</p>
              </div>
            </div>
          </div>
          <div className="stats-dna-body">
            <div className="stats-radar-wrap" aria-label="Radar chart of 6 chess skill pillars">
              <ResponsiveContainer width="100%" height="100%">
                <RadarChart data={scouting.pillars}>
                  <PolarGrid stroke="var(--border)" />
                  <PolarAngleAxis dataKey="pillar" tick={{ fill: 'var(--ink)', fontSize: 12, fontWeight: 600 }} />
                  <PolarRadiusAxis domain={[0, 100]} tick={false} axisLine={false} />
                  <Radar name="DNA Score" dataKey="score" stroke="var(--accent)" fill="var(--accent)" fillOpacity={0.34} strokeWidth={2.2} isAnimationActive={false} />
                  <Tooltip contentStyle={{ background: 'var(--surface)', color: 'var(--ink)', borderColor: 'var(--border)', borderRadius: 8 }} />
                </RadarChart>
              </ResponsiveContainer>
            </div>
            <div className="stats-pillar-list">
              {scouting.pillars.map((item) => (
                <div key={item.pillar} className="stats-pillar-row">
                  <div><strong>{item.pillar}</strong><span>{item.score}/100</span></div>
                  <div className="phase-track"><i style={{ width: `${item.score}%` }} /></div>
                  <small>{item.detail}</small>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* 10-Minute Daily Workout */}
        <section className="panel training-panel" aria-label="10-minute daily workout">
          <div className="panel-heading">
            <div className="panel-title">
              <span className="panel-icon"><Sparkles size={17} /></span>
              <div>
                <h2>10-Minute Daily Workout</h2>
                <p>Personalized from your latest games</p>
              </div>
            </div>
          </div>
          <div className="stats-workout-card">
            <strong>{scouting.workout.headline}</strong>
            <p>Targeted to sharpen your {scouting.weakestPillar.pillar.toLowerCase()} pillar without wasting time on solved motifs.</p>
            <div className="analysis-game-actions">
              {onStartWorkout && (
                <button type="button" className="button primary" onClick={onStartWorkout}>
                  <Zap size={15} /> Start today’s workout
                </button>
              )}
              {scouting.workout.thrownLead && onPlayPosition && (
                <button
                  type="button"
                  className="button secondary"
                  onClick={() => onPlayPosition(scouting.workout.thrownLead!.fen, Boolean(scouting.workout.thrownLead!.chess960))}
                >
                  <Bot size={15} /> Convert blown lead
                </button>
              )}
            </div>
          </div>
        </section>

        {/* Tilt & Psychological Mistake Tags */}
        <section className="panel training-panel" aria-label="Tilt and psychological patterns">
          <div className="panel-heading">
            <div className="panel-title">
              <span className="panel-icon"><Brain size={17} /></span>
              <div>
                <h2>Tilt &amp; Mistake Psychology</h2>
                <p>Performance after 2+ losses &amp; self-tagged error causes</p>
              </div>
            </div>
          </div>
          <div className="tilt-callout">
            {scouting.tilt.hasEnoughData ? (
              <div className="tilt-numbers">
                <div><small>Normal win rate</small><strong>{scouting.tilt.winRateNormal}%</strong></div>
                <div><small>After 2+ losses</small><strong>{scouting.tilt.winRateTilted}%</strong></div>
              </div>
            ) : (
              <p className="field-hint">Play or import more back-to-back games to measure session tilt.</p>
            )}
            {scouting.mistakeTags.length > 0 ? (
              <div className="phase-chart">
                {scouting.mistakeTags.map(({ tag, count, share }) => (
                  <div key={tag}>
                    <div><strong><Tag size={12} /> {tag}</strong><span>{count} ({share}%)</span></div>
                    <div className="phase-track"><i style={{ width: `${share}%` }} /></div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="field-hint">Tag why errors happened inside Game Review to track Tunnel Vision vs. Time Trouble.</p>
            )}
          </div>
        </section>

        {/* Thrown Leads */}
        {scouting.thrownLeads.length > 0 && (
          <section className="panel training-panel" aria-label="Thrown winning leads">
            <div className="panel-heading">
              <div className="panel-title">
                <span className="panel-icon"><AlertTriangle size={17} /></span>
                <div>
                  <h2>Thrown leads (+3.0 blown)</h2>
                  <p>Replay these winning positions vs. Stockfish to lock in conversion</p>
                </div>
              </div>
            </div>
            <div className="thrown-leads-list">
              {scouting.thrownLeads.map((lead) => (
                <div key={`${lead.gameId}-${lead.moveNumber}`} className="thrown-lead-row">
                  <div className="thrown-lead-info">
                    <strong>{lead.match}</strong>
                    <small>Move {lead.moveNumber} ({lead.playedSan}) · -{lead.swing}% win chance · Result {lead.result}</small>
                  </div>
                  {onPlayPosition && (
                    <button type="button" className="button secondary" onClick={() => onPlayPosition(lead.fen, Boolean(lead.chess960))}>
                      <Bot size={14} /> Practice
                    </button>
                  )}
                </div>
              ))}
            </div>
          </section>
        )}

        <section className="panel training-panel stats-trend"><div className="panel-heading"><div className="panel-title"><span className="panel-icon"><TrendingUp size={17} /></span><div><h2>Accuracy trend</h2><p>Last {trend.length} reviewed {trend.length === 1 ? 'game' : 'games'}</p></div></div></div>
          <div className="stats-chart" aria-label="Line chart of game accuracy and blunders">
            <ResponsiveContainer width="100%" height="100%"><LineChart data={trend} margin={{ top: 12, right: 10, left: 0, bottom: 0 }}>
              <CartesianGrid stroke="var(--border)" vertical={false} /><XAxis dataKey="index" tick={{ fill: 'var(--muted)', fontSize: 11 }} tickFormatter={(index: number) => trend[index]?.date ?? ''} axisLine={false} tickLine={false} minTickGap={24} />
              <YAxis yAxisId="accuracy" width={38} domain={[0, 100]} tick={{ fill: 'var(--muted)', fontSize: 11 }} tickFormatter={(value: number) => `${value}%`} axisLine={false} tickLine={false} />
              <YAxis yAxisId="blunders" orientation="right" width={25} allowDecimals={false} tick={{ fill: 'var(--muted)', fontSize: 11 }} axisLine={false} tickLine={false} />
              <Tooltip labelFormatter={(index) => `${trend[Number(index)]?.date ?? ''} · ${trend[Number(index)]?.match ?? ''}`} contentStyle={{ background: 'var(--surface)', color: 'var(--ink)', borderColor: 'var(--border)', borderRadius: 8 }} />
              <Line name="Accuracy (%)" yAxisId="accuracy" type="monotone" dataKey="accuracy" stroke="var(--accent)" strokeWidth={2.4} dot={{ r: 3 }} connectNulls isAnimationActive={false} />
              <Line name="Blunders" yAxisId="blunders" type="monotone" dataKey="blunders" stroke="#7baabf" strokeWidth={2} dot={{ r: 3 }} isAnimationActive={false} />
            </LineChart></ResponsiveContainer>
          </div>
          <div className="stats-legend"><span><i /> Stockfish accuracy</span><span><i /> Blunders</span></div>
        </section>
        <section className="panel training-panel"><div className="panel-heading"><div className="panel-title"><span className="panel-icon"><Flag size={17} /></span><div><h2>Mistakes by phase</h2><p>Mistakes and blunders per move</p></div></div></div>
          <div className="training-body phase-chart">{phases.map(({ phase, errors, total, rate }) => <div key={phase}><div><strong>{phase}</strong><span>{errors} / {total} moves</span></div><div className="phase-track" role="meter" aria-label={`${phase} mistake rate`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(rate)}><i style={{ width: `${rate}%` }} /></div></div>)}</div>
        </section>
        <section className="panel training-panel"><div className="panel-heading"><div className="panel-title"><span className="panel-icon"><AlertTriangle size={17} /></span><div><h2>Tactical blindspots</h2><p>Recurring motifs in your reviewed errors</p></div></div></div>
          {blindspots.length ? (
            <div className="training-body phase-chart">
              {blindspots.map(({ motif, count }) => {
                const max = blindspots[0].count || 1
                return (
                  <div key={motif}>
                    <div><strong>{motif}</strong><span>{count} {count === 1 ? 'time' : 'times'}</span></div>
                    <div className="phase-track"><i style={{ width: `${Math.round((100 * count) / max)}%` }} /></div>
                  </div>
                )
              })}
            </div>
          ) : <p className="training-body field-hint">Review more games to surface recurring tactical blindspots.</p>}
        </section>
        <section className="panel training-panel stats-openings"><div className="panel-heading"><div className="panel-title"><span className="panel-icon"><Crosshair size={17} /></span><div><h2>Openings to revisit</h2><p>Ranked by your lowest accuracy</p></div></div></div>
          {weakestOpenings.length ? <div className="stats-table"><table><thead><tr><th>Opening</th><th>Games</th><th>Accuracy</th><th>Blunders</th></tr></thead><tbody>{weakestOpenings.map((row) => <tr key={row.name}><th scope="row">{row.name}</th><td>{row.games}</td><td>{row.average === undefined ? '—' : `${row.average.toFixed(1)}%`}</td><td>{row.blunders}</td></tr>)}</tbody></table></div> : <p className="training-body field-hint">Your reviewed games haven’t reached a named opening yet.</p>}
        </section>
        {bestOpenings.length > 0 && (
          <section className="panel training-panel"><div className="panel-heading"><div className="panel-title"><span className="panel-icon"><Award size={17} /></span><div><h2>Best openings</h2><p>Highest score across completed games</p></div></div></div>
            <div className="stats-table"><table><thead><tr><th>Opening</th><th>W–D–L</th><th>Score</th></tr></thead><tbody>{bestOpenings.map((row) => <tr key={row.name}><th scope="row">{row.name}</th><td>{row.wins}–{row.draws}–{row.losses}</td><td>{Math.round(row.winRate)}%</td></tr>)}</tbody></table></div>
          </section>
        )}
        {puzzleTrend.length >= 2 && (
          <section className="panel training-panel stats-trend"><div className="panel-heading"><div className="panel-title"><span className="panel-icon"><TrendingUp size={17} /></span><div><h2>Puzzle rating trend</h2><p>Last {puzzleTrend.length} rated attempts</p></div></div></div>
            <div className="stats-chart" aria-label="Line chart of puzzle Elo rating">
              <ResponsiveContainer width="100%" height="100%"><LineChart data={puzzleTrend} margin={{ top: 12, right: 10, left: 0, bottom: 0 }}>
                <CartesianGrid stroke="var(--border)" vertical={false} /><XAxis dataKey="index" tick={{ fill: 'var(--muted)', fontSize: 11 }} tickFormatter={(index: number) => puzzleTrend[index]?.date ?? ''} axisLine={false} tickLine={false} minTickGap={24} />
                <YAxis width={44} domain={['dataMin - 40', 'dataMax + 40']} tick={{ fill: 'var(--muted)', fontSize: 11 }} axisLine={false} tickLine={false} />
                <Tooltip contentStyle={{ background: 'var(--surface)', color: 'var(--ink)', borderColor: 'var(--border)', borderRadius: 8 }} />
                <Line name="Puzzle Elo" type="monotone" dataKey="rating" stroke="var(--accent)" strokeWidth={2.4} dot={{ r: 3 }} isAnimationActive={false} />
              </LineChart></ResponsiveContainer>
            </div>
          </section>
        )}
      </div>
    </main>
  )
}
