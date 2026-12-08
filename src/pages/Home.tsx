import { ArrowRight, ArrowUpRight, BookOpen, CalendarClock, CheckCircle2, Circle, Crosshair, Crown, Flame, Gamepad2, GraduationCap, Layers, Radio, ScanLine, TrendingUp, Zap } from 'lucide-react'
import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { BotAvatar } from '../components/BotAvatar'
import { DailyPuzzleWidget } from '../components/DailyPuzzleWidget'
import { MiniBoard } from '../components/MiniBoard'
import { QuickReviewBar } from '../components/QuickReviewBar'
import { ENDGAME_DRILLS } from '../data/drills'
import type { CuratedPuzzle } from '../data/puzzles'
import type { DrillProgress, SavedReview } from '../db/local'
import { computeBotCrowns } from '../lib/botPersonalities'
import type { LibraryGame } from '../lib/library'
import { gameOutcome } from '../lib/library'
import type { LinkedAccounts } from '../lib/preferences'
import { inPracticeQueue, nextGuidedPractice, type PersonalPuzzle } from '../lib/puzzles'
import { defaultPuzzleRatingProfile, type PuzzleRatingProfile, type RushBest } from '../lib/ratedPuzzles'
import { computeStreakSummary, isActiveDay, todayDateKey, type DailyActivity } from '../lib/streaks'
import { continuation, type Study } from '../lib/study'
import type { PuzzleMode } from './Puzzles'
import './home.css'

type HomeLink = 'play' | 'analysis' | 'library' | 'puzzles' | 'learn' | 'openings' | 'stats' | 'watch'
type HomeProps = {
  activeGame: boolean
  hasStudy: boolean
  sound?: boolean
  linkedAccounts?: LinkedAccounts
  games: LibraryGame[]
  puzzles: PersonalPuzzle[]
  reviews: SavedReview[]
  reviewStates: Record<string, 'queued' | 'running' | 'reviewed' | 'failed'>
  puzzleStats?: PuzzleRatingProfile
  rushBests?: readonly RushBest[]
  drills?: readonly DrillProgress[]
  activity?: readonly DailyActivity[]
  onNavigate: (next: HomeLink) => void
  onResumeGame: () => void
  onReview: (game: LibraryGame) => void
  onTrain: (game: LibraryGame, nodeId: string) => void
  onOpenPuzzleMode?: (mode: PuzzleMode, daily?: boolean) => void
  onSolveDaily?: (puzzle: CuratedPuzzle, clean: boolean) => Promise<void>
  onSaveLinkedAccounts?: (accounts: LinkedAccounts) => Promise<void>
  onImportedGames?: (games: LibraryGame[]) => Promise<void>
  onOpenPosition?: (study: Study) => void
  onExample: () => void
}

const dateFormat = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', year: 'numeric' })
const outcomeLabels = { win: 'Won', loss: 'Lost', draw: 'Draw' }
const reviewLabels = { queued: 'Queued', running: 'Reviewing', reviewed: 'Reviewed', failed: 'Review available' }
const OPERA_MATE_FEN = '1n1Rkb1r/p4ppp/4q3/4p1B1/4P3/8/PPP2PPP/2K5 b k - 1 17'

function GameResult({ game }: { game: LibraryGame }) {
  const outcome = gameOutcome(game)
  return <span className="home-result" data-outcome={outcome}>{outcome ? outcomeLabels[outcome] : game.result === '*' ? 'Unfinished' : game.result.replaceAll('1/2', '½')}</span>
}

function last14Days(activity: readonly DailyActivity[]) {
  const byDate = new Map(activity.map((a) => [a.date, a]))
  const days: { date: string; count: number; label: string }[] = []
  const now = new Date()
  for (let i = 13; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i)
    const key = todayDateKey(d.getTime())
    const entry = byDate.get(key)
    const count = entry && isActiveDay(entry) ? entry.puzzles + entry.games + entry.reviews + entry.drills : 0
    days.push({ date: key, count, label: d.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' }) })
  }
  return days
}

export function Home({
  activeGame, hasStudy, sound = true, linkedAccounts, games, puzzles, reviews, reviewStates,
  puzzleStats = defaultPuzzleRatingProfile, rushBests = [], drills = [], activity = [],
  onNavigate, onResumeGame, onReview, onTrain, onOpenPuzzleMode, onSolveDaily, onSaveLinkedAccounts, onImportedGames, onOpenPosition, onExample,
}: HomeProps) {
  const [now, setNow] = useState(Date.now)
  const gamesById = new Map(games.map((game) => [game.id, game]))
  const due = puzzles.filter((puzzle) => puzzle.dueAt <= now && inPracticeQueue(puzzle, gamesById.get(puzzle.gameId))).length
  const practice = nextGuidedPractice(puzzles, games, reviews, now)
  const recent = games.slice(0, 5)
  const reviewable = recent.some((game) => game.study.nodes.root.children.length > 0)
  const dailyDone = puzzleStats.dailySolvedDate === todayDateKey()
  const streak = useMemo(() => computeStreakSummary(activity), [activity])
  const crowns = useMemo(() => computeBotCrowns(games), [games])
  const masteredDrills = drills.filter((d) => d.completed).length
  const bestRush = rushBests.reduce((best, item) => Math.max(best, item.solved), 0)
  const heatmap = useMemo(() => last14Days(activity), [activity])

  useEffect(() => {
    if (!puzzles.length) return
    setNow(Date.now())
    const timer = window.setInterval(() => setNow(Date.now()), 30000)
    return () => window.clearInterval(timer)
  }, [puzzles])

  function link(page: HomeLink, children: ReactNode, className = '', activate = () => onNavigate(page)) {
    return <a href={`#${page}`} className={className} onClick={(event) => {
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
      event.preventDefault()
      activate()
    }}>{children}</a>
  }

  return (
    <main id="studio-main" className="workspace home-workspace">
      <h1 className="sr-only">Home</h1>

      <div className="home-dashboard">
        {/* LEFT MAIN COLUMN */}
        <div className="home-main-col">
          {/* Player Identity & Live Stats Bar */}
          <section className="panel home-profile-bar" aria-label="Player profile and ratings">
            <div className="home-profile-id">
              <BotAvatar name="You" size={50} />
              <div>
                <h2>{activeGame ? 'Welcome back — your match is live' : 'Ready to play?'}</h2>
                <p>Local Stockfish 18 Studio · {games.length} saved {games.length === 1 ? 'game' : 'games'}</p>
              </div>
            </div>
            <div className="home-profile-kpis">
              <button type="button" className="home-kpi" onClick={() => onOpenPuzzleMode ? onOpenPuzzleMode('rated') : onNavigate('puzzles')}>
                <TrendingUp size={15} className="kpi-green" />
                <div><small>Puzzle Elo</small><strong>{puzzleStats.rating}</strong></div>
              </button>
              <button type="button" className="home-kpi" onClick={() => onNavigate('play')}>
                <Crown size={15} className="kpi-gold" />
                <div><small>Bot crowns</small><strong>{crowns.earned}/{crowns.max}</strong></div>
              </button>
              <button type="button" className="home-kpi" onClick={() => onOpenPuzzleMode ? onOpenPuzzleMode('drills') : onNavigate('puzzles')}>
                <GraduationCap size={15} className="kpi-teal" />
                <div><small>Drills</small><strong>{masteredDrills}/{ENDGAME_DRILLS.length}</strong></div>
              </button>
            </div>
          </section>

          {/* Cinematic Action Hero */}
          <section className="home-hero" aria-labelledby="home-play-title">
            <img className="home-hero-image" src={`${import.meta.env.BASE_URL}opera-game.jpg`} alt="" fetchPriority="high" />
            <div className="home-hero-details">
              <h2 id="home-play-title">{activeGame ? 'Resume your match' : 'Play, analyze & master'}</h2>
              <p>{activeGame ? 'Your clocks, moves, and opponent are waiting right where you left off.' : 'Battle 14 personality & Maia human-style bots, drill 2,545 real tactics, and review every game with your coach.'}</p>
              <div className="home-hero-actions">
                {link('play', <><Gamepad2 size={18} aria-hidden="true" /> {activeGame ? 'Continue game' : 'Play a bot'}</>, 'button primary', activeGame ? onResumeGame : undefined)}
                {link('analysis', <><ScanLine size={17} aria-hidden="true" /> {hasStudy ? 'Resume analysis' : 'Open analysis'}</>, 'button secondary')}
              </div>
            </div>
          </section>

          {/* Free Instant Quick-Review & Account Quick-Sync */}
          <QuickReviewBar
            linkedAccounts={linkedAccounts}
            onSaveLinkedAccounts={(accounts) => onSaveLinkedAccounts ? onSaveLinkedAccounts(accounts) : Promise.resolve()}
            onImportedGames={(imported) => onImportedGames ? onImportedGames(imported) : Promise.resolve()}
            onReviewGame={onReview}
            onOpenPosition={(study) => onOpenPosition ? onOpenPosition(study) : onNavigate('analysis')}
          />

          {/* Daily Streak, 14-Day Heatmap & Daily Goals */}
          <section className="panel home-streak-card" aria-label="Daily goals and streak">
            <div className="home-streak-top">
              <div className="home-streak-badge">
                <span className="home-flame-pill"><Flame size={16} aria-hidden="true" /> {streak.current} {streak.current === 1 ? 'day' : 'days'} streak</span>
                {streak.longest > streak.current && <small>Best: {streak.longest}d</small>}
              </div>
              <div className="home-goals-list">
                <span className="home-goal-chip" data-done={streak.goals.puzzle}>{streak.goals.puzzle ? <CheckCircle2 size={14} /> : <Circle size={14} />} 1 puzzle</span>
                <span className="home-goal-chip" data-done={streak.goals.game}>{streak.goals.game ? <CheckCircle2 size={14} /> : <Circle size={14} />} 1 game</span>
                <span className="home-goal-chip" data-done={streak.goals.review}>{streak.goals.review ? <CheckCircle2 size={14} /> : <Circle size={14} />} 1 review or drill</span>
              </div>
            </div>
            <div className="home-heatmap" aria-label="Last 14 days training activity">
              {heatmap.map((day) => (
                <span
                  key={day.date}
                  className="home-heat-cell"
                  data-level={day.count === 0 ? 0 : day.count < 3 ? 1 : day.count < 6 ? 2 : 3}
                  title={`${day.label}: ${day.count} ${day.count === 1 ? 'activity' : 'activities'}`}
                />
              ))}
              <small className="home-heat-caption">14-day activity</small>
            </div>
          </section>

          {/* Recent Games with Live Mini-Board Snapshots */}
          <section className="panel home-recent" aria-labelledby="home-recent-title">
            <header className="home-panel-heading">
              <div><h2 id="home-recent-title">Recent games</h2>{games.length > 0 && <p>{games.length} saved {games.length === 1 ? 'game' : 'games'}</p>}</div>
              {link('library', <>View library <ArrowRight size={15} aria-hidden="true" /></>, 'text-button')}
            </header>
            {recent.length ? <ul className="home-game-list">
              {recent.map((game) => {
                const line = continuation(game.study, 'root')
                const endNode = line.at(-1) ?? game.study.nodes.root
                const canReview = line.length > 1
                const status = reviewStates[game.id]
                return <li key={game.id} className="home-game">
                  <MiniBoard fen={endNode.fen} flipped={game.myColor === 'b'} chess960={endNode.chess960} size={56} />
                  <div className="home-game-identity">
                    <strong title={`${game.white} vs ${game.black}`}>{game.white} <span>vs</span> {game.black}</strong>
                    <small>{dateFormat.format(game.playedAt)} · {Math.ceil((line.length - 1) / 2)} moves{status ? ` · ${reviewLabels[status]}` : ''}</small>
                  </div>
                  <GameResult game={game} />
                  {canReview && <button type="button" className="button secondary home-review-link" aria-label={`Review ${game.white} versus ${game.black}`} onClick={() => onReview(game)}>
                    <span>{status === 'reviewed' ? 'Open review' : 'Review'}</span><ArrowUpRight size={15} aria-hidden="true" />
                  </button>}
                </li>
              })}
            </ul> : <div className="home-empty">
              <span className="home-empty-icon"><CalendarClock size={22} aria-hidden="true" /></span>
              <div><h3>Play or import your first game</h3><p>Finished bot games and Chess.com / Lichess archives appear here with live board previews.</p></div>
              {link('library', 'Import from Library', 'button secondary')}
            </div>}
            {!reviewable && <button type="button" className="home-example" onClick={onExample}>
              <MiniBoard fen={OPERA_MATE_FEN} size={56} />
              <span><strong>Study the Opera Game</strong><small>Replay Paul Morphy’s legendary 1858 sacrifice move by move</small></span>
              <ArrowUpRight size={16} aria-hidden="true" />
            </button>}
          </section>
        </div>

        {/* RIGHT INTERACTIVE SIDE COLUMN */}
        <aside className="home-side-col" aria-label="Daily puzzle and training hub">
          {/* LIVE PLAYABLE DAILY PUZZLE RIGHT ON HOME */}
          <DailyPuzzleWidget
            solvedToday={dailyDone}
            sound={sound}
            onSolved={(puzzle, clean) => onSolveDaily ? onSolveDaily(puzzle, clean) : Promise.resolve()}
            onOpenFull={() => onOpenPuzzleMode ? onOpenPuzzleMode('rated', true) : onNavigate('puzzles')}
          />

          {/* Visual Training Hub Cards */}
          <section className="panel home-training" aria-labelledby="home-training-title">
            <header className="home-panel-heading"><div><h2 id="home-training-title">Training & play hub</h2></div></header>
            <ul>
              {practice && <li><button type="button" className="home-action home-practice-action" onClick={() => onTrain(practice.game, practice.move.nodeId)}>
                <span className="home-action-mark"><Zap size={18} aria-hidden="true" /></span>
                <span className="home-action-text"><strong>Practice a mistake</strong><small>{practice.move.kind} on move {practice.move.number} · {practice.game.white} vs {practice.game.black}</small></span>
                <ArrowRight size={16} aria-hidden="true" />
              </button></li>}
              <li><button type="button" className="home-action" onClick={() => onOpenPuzzleMode ? onOpenPuzzleMode('woodpecker') : onNavigate('puzzles')}>
                <span className="home-action-mark" data-tint="orange"><Layers size={18} aria-hidden="true" /></span>
                <span className="home-action-text"><strong>Woodpecker &amp; Guess the GM</strong><small>Fixed tactical cycles &amp; 12 classic GM masterpieces</small></span>
                <ArrowRight size={16} aria-hidden="true" />
              </button></li>
              <li><button type="button" className="home-action" onClick={() => onOpenPuzzleMode ? onOpenPuzzleMode('rush') : onNavigate('puzzles')}>
                <span className="home-action-mark" data-tint="orange"><Flame size={18} aria-hidden="true" /></span>
                <span className="home-action-text"><strong>Puzzle Rush</strong><small>{bestRush > 0 ? `Personal best: ${bestRush} solved` : '3-min, 5-min & 3-strike Survival'}</small></span>
                <ArrowRight size={16} aria-hidden="true" />
              </button></li>
              <li><button type="button" className="home-action" onClick={() => onOpenPuzzleMode ? onOpenPuzzleMode('drills') : onNavigate('puzzles')}>
                <span className="home-action-mark" data-tint="emerald"><GraduationCap size={18} aria-hidden="true" /></span>
                <span className="home-action-text"><strong>Endgame drills</strong><small>{masteredDrills} of {ENDGAME_DRILLS.length} checkmates & endgames mastered</small></span>
                <ArrowRight size={16} aria-hidden="true" />
              </button></li>
              <li>{link('learn', <>
                <span className="home-action-mark" data-tint="teal"><GraduationCap size={18} aria-hidden="true" /></span>
                <span className="home-action-text"><strong>Learn Academy</strong><small>6 guided tracks with XP &amp; progress rings</small></span>
                <ArrowRight size={16} aria-hidden="true" />
              </>, 'home-action')}</li>
              <li>{link('puzzles', <>
                <span className="home-action-mark" data-tint="gold"><Crosshair size={18} aria-hidden="true" /></span>
                <span className="home-action-text"><strong>Puzzles</strong><small>{due ? `${due} mistake ${due === 1 ? 'position' : 'positions'} due` : '2,545 real CC0 tactics, memory & vision'}</small></span>
                <ArrowRight size={16} aria-hidden="true" />
              </>, 'home-action')}</li>
              <li>{link('openings', <>
                <span className="home-action-mark" data-tint="blue"><BookOpen size={18} aria-hidden="true" /></span>
                <span className="home-action-text"><strong>Opening explorer</strong><small>Personal OpeningTree, Opponent Scout &amp; traps</small></span>
                <ArrowRight size={16} aria-hidden="true" />
              </>, 'home-action')}</li>
              <li>{link('stats', <>
                <span className="home-action-mark" data-tint="green"><TrendingUp size={18} aria-hidden="true" /></span>
                <span className="home-action-text"><strong>6-Pillar Player DNA</strong><small>25-second scouting report, thrown leads &amp; tilt</small></span>
                <ArrowRight size={16} aria-hidden="true" />
              </>, 'home-action')}</li>
              <li>{link('watch', <>
                <span className="home-action-mark" data-tint="green"><Radio size={18} aria-hidden="true" /></span>
                <span className="home-action-text"><strong>Watch live</strong><small>Follow top Lichess tournament rounds</small></span>
                <ArrowRight size={16} aria-hidden="true" />
              </>, 'home-action')}</li>
            </ul>
          </section>
        </aside>
      </div>
    </main>
  )
}
