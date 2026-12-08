import { useMemo } from 'react'
import { ArrowRight, BookOpen, Brain, Crosshair, Crown, Eye, Flame, GraduationCap, Layers, Sparkles, Trophy } from 'lucide-react'
import { ENDGAME_DRILLS } from '../data/drills'
import { GM_MASTERPIECES } from '../data/gmGames'
import { OPENING_TRAPS } from '../data/lessons'
import type { DrillProgress } from '../db/local'
import type { PuzzleRatingProfile, RushBest } from '../lib/ratedPuzzles'
import type { DailyActivity } from '../lib/streaks'
import type { WoodpeckerSet } from '../lib/woodpecker'
import type { PuzzleMode } from './Puzzles'
import './learn.css'

type LearnTrack = {
  id: string
  title: string
  subtitle: string
  badge: string
  progressPct: number
  progressLabel: string
  xpEarned: number
  icon: typeof GraduationCap
  tint: 'emerald' | 'gold' | 'cyan' | 'purple' | 'orange' | 'blue'
  actionLabel: string
  onLaunch: () => void
}

function ProgressRing({ pct }: { pct: number }) {
  const clamped = Math.max(0, Math.min(100, pct))
  const r = 20
  const c = 2 * Math.PI * r
  const offset = c * (1 - clamped / 100)
  return (
    <svg className="learn-ring" width="52" height="52" viewBox="0 0 52 52" aria-hidden="true">
      <circle cx="26" cy="26" r={r} fill="none" stroke="var(--border)" strokeWidth="4.5" />
      <circle
        cx="26"
        cy="26"
        r={r}
        fill="none"
        stroke="var(--accent)"
        strokeWidth="4.5"
        strokeLinecap="round"
        strokeDasharray={c}
        strokeDashoffset={offset}
        transform="rotate(-90 26 26)"
      />
      <text x="26" y="30" textAnchor="middle" fill="var(--ink)" fontSize="11" fontWeight="800">
        {clamped}%
      </text>
    </svg>
  )
}

export function Learn({
  drills = [],
  puzzleStats,
  rushBests = [],
  woodpeckerSets = [],
  activity = [],
  onOpenPuzzleMode,
  onOpenOpenings,
  onOpenAnalysis,
}: {
  drills?: readonly DrillProgress[]
  puzzleStats: PuzzleRatingProfile
  rushBests?: readonly RushBest[]
  woodpeckerSets?: readonly WoodpeckerSet[]
  activity?: readonly DailyActivity[]
  onOpenPuzzleMode: (mode: PuzzleMode) => void
  onOpenOpenings: () => void
  onOpenAnalysis: () => void
}) {
  const doneDrillIds = useMemo(() => new Set(drills.filter((d) => d.completed).map((d) => d.id)), [drills])
  const completedEndgames = ENDGAME_DRILLS.filter((d) => doneDrillIds.has(d.id)).length
  const completedTraps = OPENING_TRAPS.filter((l) => doneDrillIds.has(`trap:${l.id}`)).length
  const completedCycles = woodpeckerSets.reduce((sum, s) => sum + s.history.length, 0)
  const bestRush = rushBests.reduce((best, item) => Math.max(best, item.solved), 0)
  const totalActiveDays = activity.length

  const tracks: LearnTrack[] = [
    {
      id: 'traps',
      title: 'Opening Traps & Gambits',
      subtitle: 'Master devastating tactical traps and punish greedy opening mistakes interactively.',
      badge: `${OPENING_TRAPS.length} guided lessons`,
      progressPct: Math.round((100 * completedTraps) / Math.max(1, OPENING_TRAPS.length)),
      progressLabel: `${completedTraps} of ${OPENING_TRAPS.length} mastered`,
      xpEarned: completedTraps * 120,
      icon: BookOpen,
      tint: 'blue',
      actionLabel: 'Open Traps & Explorer',
      onLaunch: onOpenOpenings,
    },
    {
      id: 'endgames',
      title: 'Checkmate & Endgame Drills',
      subtitle: 'Convert Lucena, Philidor, Queen+King mates, and critical pawn endings vs. Stockfish.',
      badge: `${ENDGAME_DRILLS.length} essential drills`,
      progressPct: Math.round((100 * completedEndgames) / Math.max(1, ENDGAME_DRILLS.length)),
      progressLabel: `${completedEndgames} of ${ENDGAME_DRILLS.length} mastered`,
      xpEarned: completedEndgames * 150,
      icon: GraduationCap,
      tint: 'emerald',
      actionLabel: 'Practice Endgames',
      onLaunch: () => onOpenPuzzleMode('drills'),
    },
    {
      id: 'woodpecker',
      title: 'Woodpecker Method Cycles',
      subtitle: 'Build a fixed tactical pack and repeat cycles until calculation becomes instant pattern recognition.',
      badge: woodpeckerSets.length ? `${woodpeckerSets.length} active sets` : '2,545 real CC0 puzzles',
      progressPct: Math.min(100, completedCycles * 25 + (woodpeckerSets.length > 0 ? 15 : 0)),
      progressLabel: completedCycles > 0 ? `${completedCycles} cycles completed` : 'Start Cycle 1',
      xpEarned: completedCycles * 250 + woodpeckerSets.length * 40,
      icon: Layers,
      tint: 'orange',
      actionLabel: 'Launch Woodpecker',
      onLaunch: () => onOpenPuzzleMode('woodpecker'),
    },
    {
      id: 'guess-gm',
      title: 'Guess the Grandmaster Move',
      subtitle: 'Play inside 12 legendary masterpieces by Morphy, Fischer, Kasparov, Tal, and Carlsen.',
      badge: `${GM_MASTERPIECES.length} iconic games`,
      progressPct: Math.min(100, totalActiveDays * 10),
      progressLabel: '12 classic games',
      xpEarned: totalActiveDays * 35,
      icon: Crown,
      tint: 'gold',
      actionLabel: 'Play Guess the GM',
      onLaunch: () => onOpenPuzzleMode('guessGm'),
    },
    {
      id: 'visualization',
      title: 'Visualization & Memory Lab',
      subtitle: 'Train chunking with Memory Board reconstruction, Coordinate Vision, and Blindfold Analysis.',
      badge: 'Memory · Vision · Blindfold',
      progressPct: Math.min(100, Math.round(puzzleStats.solved / 2)),
      progressLabel: 'Sharpen board sight',
      xpEarned: Math.min(500, puzzleStats.solved * 10),
      icon: Eye,
      tint: 'purple',
      actionLabel: 'Open Memory Board',
      onLaunch: () => onOpenPuzzleMode('memory'),
    },
    {
      id: 'tactics-bootcamp',
      title: 'Tactical Motif Bootcamp',
      subtitle: 'Drill 2,545 real human-game puzzles by opening & motif, or sprint through 3-strike Puzzle Rush.',
      badge: `Puzzle Elo ${puzzleStats.rating}`,
      progressPct: Math.min(100, Math.round((puzzleStats.solved / 50) * 100)),
      progressLabel: `${puzzleStats.solved} solved · Rush best ${bestRush}`,
      xpEarned: puzzleStats.solved * 25 + bestRush * 15,
      icon: Crosshair,
      tint: 'cyan',
      actionLabel: 'Start Rated Tactics',
      onLaunch: () => onOpenPuzzleMode('rated'),
    },
  ]

  const totalXp = tracks.reduce((sum, t) => sum + t.xpEarned, 0)
  const level = Math.floor(totalXp / 500) + 1
  const nextLevelXp = level * 500
  const levelPct = Math.round(((totalXp % 500) / 500) * 100)
  const recommendedId = tracks.find((t) => t.progressPct < 100)?.id ?? tracks[0].id

  return (
    <main className="workspace feature-workspace learn-workspace">
      <div className="workspace-heading">
        <div>
          <h1>Learn Academy</h1>
          <p>Six structured training tracks designed to turn calculation, endgames, and openings into muscle memory.</p>
        </div>
        <button type="button" className="button secondary" onClick={onOpenAnalysis}>
          <Brain size={16} /> Open Blindfold &amp; Study Lab
        </button>
      </div>

      <section className="panel learn-xp-banner" aria-label="Academy XP and level">
        <div className="learn-xp-left">
          <span className="large-panel-icon"><Trophy size={24} /></span>
          <div>
            <small>Academy Rank · Level {level}</small>
            <h2>{totalXp.toLocaleString()} XP earned</h2>
            <p>{nextLevelXp - totalXp} XP to Level {level + 1}</p>
          </div>
        </div>
        <div className="learn-xp-progress">
          <div className="rated-milestone-bar"><span style={{ width: `${levelPct}%` }} /></div>
          <div className="learn-xp-pills">
            <span><Flame size={14} /> {totalActiveDays} active {totalActiveDays === 1 ? 'day' : 'days'}</span>
            <span><Sparkles size={14} /> {completedEndgames + completedTraps} lessons mastered</span>
          </div>
        </div>
      </section>

      <div className="learn-tracks-grid">
        {tracks.map((track) => {
          const Icon = track.icon
          const isRecommended = track.id === recommendedId
          return (
            <article key={track.id} className="panel learn-track-card" data-recommended={isRecommended || undefined}>
              <div className="learn-track-top">
                <span className="learn-track-icon" data-tint={track.tint}><Icon size={20} /></span>
                <div className="learn-track-meta">
                  <div className="learn-track-badges">
                    <span className="studio-badge">{track.badge}</span>
                    {isRecommended && <span className="learn-recommended-pill">Recommended next</span>}
                  </div>
                  <h3>{track.title}</h3>
                </div>
                <ProgressRing pct={track.progressPct} />
              </div>
              <p className="learn-track-desc">{track.subtitle}</p>
              <div className="learn-track-foot">
                <small>{track.progressLabel}</small>
                <button type="button" className={`button ${isRecommended ? 'primary' : 'secondary'}`} onClick={track.onLaunch}>
                  {track.actionLabel} <ArrowRight size={15} />
                </button>
              </div>
            </article>
          )
        })}
      </div>
    </main>
  )
}
