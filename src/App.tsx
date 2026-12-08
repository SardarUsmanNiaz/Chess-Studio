import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { Color } from 'chess.js'
import { Activity, BookOpen, ChartNoAxesColumnIncreasing, ChessKnight, Crosshair, Ellipsis, Gamepad2, GraduationCap, House, Keyboard, LibraryBig, LockKeyhole, Moon, Radio, ScanLine, Search, Settings2, Sun } from 'lucide-react'
import { BoardDisplayContext } from './components/Board'
import { COMMAND_ICONS, CommandPalette, type CommandItem } from './components/CommandPalette'
import { PreferencesDialog } from './components/PreferencesDialog'
import { QuickReviewBar } from './components/QuickReviewBar'
import { Shortcuts } from './components/Shortcuts'
import { addLibraryGames, deleteMistakeTag, deleteMultiChapterStudy, deleteWoodpeckerSet, markReviewFailed, recordDailyActivity, recordDrillCompletion, recordGuidedPractice, recordPuzzle, recordRatedPuzzleResult, recordRushBest, recordSprintBest, saveMistakeTag, saveMultiChapterStudy, savePreferences, saveStudyGame, saveWoodpeckerSet, storeReview, studioChanges, updateGameMetadata, type StudioData } from './db/local'
import { createLibraryGame, studySignature, type LibraryGame } from './lib/library'
import { examplePgn } from './lib/examples'
import { importPgn } from './lib/pgn'
import { isChess960 } from './lib/chess960'
import { defaultBoardDisplay, defaultPreferences, setGlobalSoundVolume } from './lib/preferences'
import { defaultPuzzleRatingProfile } from './lib/ratedPuzzles'
import { reviewGame } from './lib/review'
import { flushPendingBotMatches, hasSavedBotMatch } from './lib/savedBotMatch'
import { createStudy, hasStudyContent, type Study } from './lib/study'
import { FRIEND_HASH_PREFIX, parseFriendInvite, type FriendInvite } from './lib/onlineFriend'
import { decodeStudyShare, SHARE_HASH_PREFIX } from './lib/studyShareLink'
import { Analysis, type AnalysisLaunch } from './pages/Analysis'
import { Home } from './pages/Home'
import type { PuzzleMode } from './pages/Puzzles'

const Learn = lazy(() => import('./pages/Learn').then((module) => ({ default: module.Learn })))
const Library = lazy(() => import('./pages/Library').then((module) => ({ default: module.Library })))
const Openings = lazy(() => import('./pages/Openings').then((module) => ({ default: module.Openings })))
const Play = lazy(() => import('./pages/Play').then((module) => ({ default: module.Play })))
const Puzzles = lazy(() => import('./pages/Puzzles').then((module) => ({ default: module.Puzzles })))
const Review = lazy(() => import('./pages/Review').then((module) => ({ default: module.Review })))
const Stats = lazy(() => import('./pages/Stats').then((module) => ({ default: module.Stats })))
const Watch = lazy(() => import('./pages/Watch').then((module) => ({ default: module.Watch })))
const SimilarPositions = lazy(() => import('./components/SimilarPositions').then((module) => ({ default: module.SimilarPositions })))

const destinations = [
  { name: 'Home', key: 'home', icon: House },
  { name: 'Play', key: 'play', icon: Gamepad2 },
  { name: 'Analysis', key: 'analysis', icon: ScanLine },
  { name: 'Review', key: 'review', icon: ChartNoAxesColumnIncreasing },
  { name: 'Puzzles', key: 'puzzles', icon: Crosshair },
  { name: 'Learn', key: 'learn', icon: GraduationCap },
  { name: 'Openings', key: 'openings', icon: BookOpen },
  { name: 'Library', key: 'library', icon: LibraryBig },
  { name: 'Stats', key: 'stats', icon: Activity },
  { name: 'Watch', key: 'watch', icon: Radio },
] as const
type Page = (typeof destinations)[number]['key']
const navigationGroups = [
  { name: 'Workspace', entries: destinations.slice(0, 4) },
  { name: 'Training', entries: destinations.slice(4, 7) },
  { name: 'Collection', entries: destinations.slice(7) },
]
const primaryPages: readonly Page[] = ['home', 'play', 'analysis', 'watch']
const mobilePrimary = destinations.filter(({ key }) => primaryPages.includes(key))
const mobileSecondary = destinations.filter(({ key }) => !primaryPages.includes(key))

const emptyData: StudioData = { games: [], reviews: [], puzzles: [], preferences: defaultPreferences, jobs: [], sprintBest: undefined, puzzleStats: defaultPuzzleRatingProfile, rushBests: [], drills: [], activity: [], woodpeckerSets: [], mistakeTags: [], studies: [] }

async function saveComputerGame(study: Study, myColor: Color) {
  await saveStudyGame(createLibraryGame(study, { myColor }))
  if (study.result !== '*') void recordDailyActivity('games').catch(() => {})
}

function readPage(): Page {
  if (window.location.hash.startsWith(SHARE_HASH_PREFIX)) return 'analysis'
  if (window.location.hash.startsWith(FRIEND_HASH_PREFIX)) return 'play'
  return destinations.find(({ key }) => key === window.location.hash.slice(1))?.key ?? 'home'
}

export function App() {
  const [page, setPage] = useState(readPage)
  const [data, setData] = useState(emptyData)
  const [error, setError] = useState('')
  const [dialog, setDialog] = useState<'settings' | 'shortcuts' | 'command'>()
  const [storage, setStorage] = useState('Opening workspace')
  const [launch, setLaunch] = useState<AnalysisLaunch>()
  const [position, setPosition] = useState<{ study: Study; cursor: string; gameId?: string }>(() => ({ study: createStudy(), cursor: 'root' }))
  const [reviewTarget, setReviewTarget] = useState<LibraryGame>()
  const [trainingLaunch, setTrainingLaunch] = useState<{ nodeId: string }>()
  const [runningJob, setRunningJob] = useState<string>()
  const [showPlay, setShowPlay] = useState(page === 'play')
  const [showPuzzles, setShowPuzzles] = useState(page === 'puzzles')
  const [showWatch, setShowWatch] = useState(page === 'watch')
  const [activeGame, setActiveGame] = useState(hasSavedBotMatch)
  const [resumeRequest, setResumeRequest] = useState(0)
  const [playLaunch, setPlayLaunch] = useState<{ fen: string; chess960: boolean }>()
  const [friendInvite, setFriendInvite] = useState<FriendInvite>()
  const [puzzleLaunch, setPuzzleLaunch] = useState<{ mode: PuzzleMode; daily?: boolean; nonce: number }>()
  const [moreOpen, setMoreOpen] = useState(false)
  const moreButton = useRef<HTMLButtonElement>(null)
  const recoveredMatches = useRef(false)
  const [similar, setSimilar] = useState<{ fen: string; gameId?: string }>()
  const [autoReviewChoice, setAutoReviewChoice] = useState<boolean>()
  const preferences = data.preferences
  const boardDisplay = preferences.boardDisplay ?? defaultBoardDisplay
  const autoReview = autoReviewChoice ?? preferences.autoReview
  const activeAnalysisFen = position.study.nodes[position.cursor].fen

  useEffect(() => {
    const subscription = studioChanges().subscribe({ next: setData, error: () => setError('The browser could not open local game storage.') })
    if (!recoveredMatches.current) {
      recoveredMatches.current = true
      void flushPendingBotMatches(saveComputerGame)
    }
    return () => subscription.unsubscribe()
  }, [])

  useEffect(() => {
    function applySpecialHash() {
      if (window.location.hash.startsWith(SHARE_HASH_PREFIX)) {
        const shared = decodeStudyShare(window.location.hash)
        if (!shared) return false
        setLaunch({ study: shared.study, cursor: shared.cursor })
        setPage('analysis')
        try { window.history.replaceState(null, '', '#analysis') } catch { /* ignore */ }
        return true
      }
      if (window.location.hash.startsWith(FRIEND_HASH_PREFIX)) {
        const invite = parseFriendInvite(window.location.hash)
        if (!invite) return false
        setFriendInvite(invite)
        setShowPlay(true)
        setPage('play')
        try { window.history.replaceState(null, '', '#play') } catch { /* ignore */ }
        return true
      }
      return false
    }
    applySpecialHash()
    function change() {
      if (applySpecialHash()) return
      const next = readPage()
      setPage(next)
      setSimilar(undefined)
      setMoreOpen(false)
      if (next === 'play') setShowPlay(true)
      if (next === 'puzzles') setShowPuzzles(true)
      if (next === 'watch') setShowWatch(true)
      window.scrollTo(0, 0)
    }
    window.addEventListener('hashchange', change)
    return () => window.removeEventListener('hashchange', change)
  }, [])

  useEffect(() => {
    const query = window.matchMedia('(prefers-color-scheme: dark)')
    function apply() {
      const theme = preferences.theme === 'system' ? (query.matches ? 'dark' : 'light') : preferences.theme
      document.documentElement.dataset.theme = theme
      document.documentElement.dataset.board = preferences.board
      document.documentElement.dataset.boardSize = boardDisplay.size
      document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'dark' ? '#181715' : '#f0f2f5')
    }
    apply()
    query.addEventListener('change', apply)
    return () => query.removeEventListener('change', apply)
  }, [preferences.theme, preferences.board, boardDisplay.size])

  useEffect(() => {
    setGlobalSoundVolume(preferences.soundVolume ?? 0.85)
  }, [preferences.soundVolume])

  useEffect(() => {
    const title = destinations.find(({ key }) => key === page)?.name
    document.title = `${title} | Chess Studio`
    if (page !== 'review') setTrainingLaunch(undefined)
  }, [page])

  useEffect(() => {
    if (autoReviewChoice === preferences.autoReview) setAutoReviewChoice(undefined)
  }, [autoReviewChoice, preferences.autoReview])

  useEffect(() => {
    function onGlobalKey(event: KeyboardEvent) {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        setDialog((current) => current === 'command' ? undefined : 'command')
      }
    }
    window.addEventListener('keydown', onGlobalKey)
    return () => window.removeEventListener('keydown', onGlobalKey)
  }, [])

  const nextJob = autoReview ? data.jobs.find((job) => job.status === 'queued' && data.games.some((game) => game.id === job.gameId)) : undefined
  const nextGame = data.games.find((game) => game.id === nextJob?.gameId)
  const reviewing = page === 'review'

  useEffect(() => {
    if (!nextJob || !nextGame || reviewing) return
    const controller = new AbortController()
    const { signal } = controller
    setRunningJob(nextJob.gameId)
    void reviewGame(nextGame.study, 16, signal, () => {}).then(async (report) => {
      if (!signal.aborted) await storeReview(nextGame, report)
    }).catch(async (cause: unknown) => {
      if (!signal.aborted) await markReviewFailed(nextJob, cause instanceof Error ? cause.message : 'Background review failed.').catch(() => {})
    }).finally(() => { if (!signal.aborted) setRunningJob(undefined) })
    return () => {
      controller.abort()
      setRunningJob((id) => id === nextJob.gameId ? undefined : id)
    }
  }, [nextJob?.gameId, reviewing])

  const go = useCallback((next: Page) => {
    if (next === 'play') setShowPlay(true)
    if (next === 'puzzles') setShowPuzzles(true)
    if (next === 'watch') setShowWatch(true)
    setPage(next)
    setSimilar(undefined)
    setMoreOpen(false)
    if (readPage() !== next) window.location.hash = next
    window.scrollTo(0, 0)
  }, [])

  const openPuzzleMode = useCallback((mode: PuzzleMode, daily?: boolean) => {
    setPuzzleLaunch((prev) => ({ mode, daily, nonce: (prev?.nonce ?? 0) + 1 }))
    go('puzzles')
  }, [go])

  const commandItems = useMemo<CommandItem[]>(() => [
    { id: 'home', label: 'Home Dashboard', description: 'Daily puzzle, streaks, quick review & recent games', category: 'Workspace', keywords: 'dashboard daily streak', icon: COMMAND_ICONS.House, run: () => go('home') },
    { id: 'play-bots', label: 'Play Bots & Maia Neural AI', description: '9 personality bots + 5 Maia human-style bots (1100–1900)', category: 'Play', keywords: 'bot maia neural stockfish scout play', icon: COMMAND_ICONS.Gamepad2, run: () => go('play') },
    { id: 'play-friend', label: 'Play a Friend Online', description: 'Create a shareable live invite link with clocks & free review', category: 'Play', keywords: 'multiplayer invite link webrtc friend', icon: COMMAND_ICONS.Link2, run: () => go('play') },
    { id: 'analysis', label: 'Analysis Board & Move Map', description: 'Stockfish 18, Maia Move Map, Blindfold, Voice & Multi-Chapter Studies', category: 'Analysis & Review', keywords: 'engine stockfish blindfold voice chapters studies move map', icon: COMMAND_ICONS.ScanLine, run: () => go('analysis') },
    { id: 'review', label: 'Game Review & AI Coach', description: 'Positional coach, tactical rays, Ask Coach chat & 9:16 video clips', category: 'Analysis & Review', keywords: 'coach review accuracy blunder brilliant clip', icon: COMMAND_ICONS.ChartNoAxesColumnIncreasing, run: () => go('review') },
    { id: 'rated', label: 'Rated Puzzles (2,545 Real CC0)', description: 'Filter by 12 motifs & 62 opening families with Elo progression', category: 'Training', keywords: 'tactics puzzles elo opening filter', icon: COMMAND_ICONS.Crosshair, run: () => openPuzzleMode('rated') },
    { id: 'woodpecker', label: 'Woodpecker Method Cycles', description: 'Repeat fixed tactical packs across faster cycles for instant recognition', category: 'Training', keywords: 'woodpecker cycle speed tactics', icon: COMMAND_ICONS.Layers, run: () => openPuzzleMode('woodpecker') },
    { id: 'rush', label: 'Puzzle Rush (3m / 5m / Survival)', description: 'Escalating multi-move tactics with 3 strikes', category: 'Training', keywords: 'rush blitz survival', icon: COMMAND_ICONS.Flame, run: () => openPuzzleMode('rush') },
    { id: 'guess-gm', label: 'Guess the Grandmaster Move', description: 'Play inside 12 masterpieces by Morphy, Fischer, Kasparov & Carlsen', category: 'Training', keywords: 'gm master opera immortal kasparov fischer', icon: COMMAND_ICONS.Crown, run: () => openPuzzleMode('guessGm') },
    { id: 'memory', label: 'Memory Board Visualization', description: 'Memorize real positions and reconstruct them from memory', category: 'Training', keywords: 'memory visualization blindfold', icon: COMMAND_ICONS.Eye, run: () => openPuzzleMode('memory') },
    { id: 'drills', label: 'Endgame & Checkmate Drills', description: '15 essential checkmates and pawn/rook endgames vs. Stockfish', category: 'Training', keywords: 'endgame lucena philidor mate drill', icon: COMMAND_ICONS.GraduationCap, run: () => openPuzzleMode('drills') },
    { id: 'learn', label: 'Learn Academy Hub', description: '6 guided training tracks with unified XP & completion rings', category: 'Training', keywords: 'academy tracks xp curriculum', icon: COMMAND_ICONS.GraduationCap, run: () => go('learn') },
    { id: 'openings', label: 'Openings, Personal Tree & Opponent Scout', description: 'W/D/L OpeningTree, Leak Alerts, Opening Traps & Repertoire Recall', category: 'Training', keywords: 'opening tree scout leak traps repertoire', icon: COMMAND_ICONS.GitBranch, run: () => go('openings') },
    { id: 'stats', label: '6-Pillar Player DNA & Scouting Report', description: 'Batch scout 20 games, DNA radar PNG, thrown leads & tilt analysis', category: 'Analysis & Review', keywords: 'dna radar scouting stats tilt thrown leads', icon: COMMAND_ICONS.Activity, run: () => go('stats') },
    { id: 'library', label: 'Game Library & Import', description: 'Import Chess.com, Lichess, or PGN collections locally', category: 'Workspace', keywords: 'import chesscom lichess pgn games', icon: COMMAND_ICONS.LibraryBig, run: () => go('library') },
    { id: 'watch', label: 'Watch Live Broadcasts', description: 'Follow live Lichess tournament rounds & analyze any board', category: 'Workspace', keywords: 'broadcast tournament live tv', icon: COMMAND_ICONS.Radio, run: () => go('watch') },
    { id: 'theme', label: preferences.theme === 'light' ? 'Switch to Dark Mode' : 'Switch to Light Mode', description: 'Toggle obsidian dark or clean daylight palette', category: 'Workspace', keywords: 'dark light theme color', icon: preferences.theme === 'light' ? COMMAND_ICONS.Moon : COMMAND_ICONS.Sun, run: () => void savePreferences({ ...preferences, theme: preferences.theme === 'light' ? 'dark' : 'light' }).catch(() => {}) },
    { id: 'settings', label: 'Studio & Board Settings', description: '8 board themes (Walnut, Marble), 4 piece sets, sound & backup', category: 'Workspace', keywords: 'preferences walnut marble pieces sound backup', icon: COMMAND_ICONS.Settings2, run: () => setDialog('settings') },
  ], [go, openPuzzleMode, preferences])

  const onPositionChange = useCallback((study: Study, cursor: string, gameId?: string) => setPosition({ study, cursor, gameId }), [])
  const open = useCallback((study: Study, cursor?: string, gameId?: string) => {
    setLaunch({ study, cursor, gameId })
    go('analysis')
  }, [go])
  const playPosition = useCallback((fen: string, chess960: boolean) => {
    setPlayLaunch({ fen, chess960 })
    go('play')
  }, [go])
  const clearPlayLaunch = useCallback(() => setPlayLaunch(undefined), [])

  function resumePlay() {
    clearPlayLaunch()
    setResumeRequest((request) => request + 1)
    go('play')
  }

  function recordFor(study: Study) {
    const source = data.games.find((game) => game.id === position.gameId)
    const created = createLibraryGame(study)
    const saved = data.games.find((game) => game.id === created.id)
    if (source && studySignature(source.study) === studySignature(study)) return { ...source, study }
    return saved ? { ...saved, study } : created
  }

  function selectReview(game: LibraryGame, trainingNode?: string) {
    setReviewTarget(game)
    setTrainingLaunch(trainingNode ? { nodeId: trainingNode } : undefined)
    go('review')
  }

  const currentReview = page === 'review' ? reviewTarget ?? (position.study.nodes.root.children.length ? recordFor(position.study) : data.games[0]) : undefined
  const currentSignature = currentReview && studySignature(currentReview.study)
  const savedReview = currentReview && data.reviews.find((entry) => entry.gameId === currentReview.id && entry.signature === currentSignature)
  const archiveGame = currentReview?.source === 'chesscom' && data.games.find((game) => game.id === currentReview.id)
  const chessComAccuracy = archiveGame && studySignature(archiveGame.study) === currentSignature ? archiveGame.chessComAccuracy : currentReview?.chessComAccuracy
  const reviewStates = useMemo(() => {
    const states: Record<string, 'queued' | 'running' | 'reviewed' | 'failed'> = {}
    for (const item of data.jobs) states[item.gameId] = item.status
    for (const item of data.reviews) states[item.gameId] = 'reviewed'
    if (runningJob) states[runningJob] = 'running'
    return states
  }, [data.jobs, data.reviews, runningJob])

  function navLink({ key, name, icon: Icon }: (typeof destinations)[number]) {
    return <a key={key} href={`#${key}`} title={name} aria-current={page === key ? 'page' : undefined} onClick={(event) => {
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
      event.preventDefault()
      go(key)
    }}><Icon size={19} strokeWidth={1.85} aria-hidden="true" /><span>{name}</span></a>
  }

  return (
    <BoardDisplayContext value={boardDisplay}>
      <header className="site-header studio-header">
        <div className="site-bar">
          <a className="wordmark" href="#home" onClick={(event) => {
            if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
            event.preventDefault()
            go('home')
          }}><span className="brand-mark"><ChessKnight size={21} strokeWidth={1.75} aria-hidden="true" /></span><span>Chess Studio</span></a>
          <button type="button" className="sidebar-quick-jump" aria-label="Quick Jump (Ctrl+K)" onClick={() => setDialog('command')}>
            <span><Search size={14} aria-hidden="true" /> Quick jump…</span>
            <kbd>Ctrl K</kbd>
          </button>
          <nav className="studio-nav" aria-label="Studio navigation">
            {navigationGroups.map(({ name, entries }) => (
              <div className="studio-nav-group" key={name}>
                <div className="studio-nav-label" aria-hidden="true">{name}</div>
                {entries.map(navLink)}
              </div>
            ))}
          </nav>
          <div className="header-tools">
            <button type="button" className="shell-tool" aria-label={preferences.theme === 'light' ? 'Switch to dark mode' : 'Switch to light mode'} title="Toggle dark / light mode"
              onClick={() => void savePreferences({ ...preferences, theme: preferences.theme === 'light' ? 'dark' : 'light' }).catch(() => {})}>
              {preferences.theme === 'light' ? <Moon size={18} /> : <Sun size={18} />}<span>{preferences.theme === 'light' ? 'Dark mode' : 'Light mode'}</span>
            </button>
            <button type="button" className="shell-tool header-keyboard" aria-label="Keyboard shortcuts" title="Keyboard shortcuts" onClick={() => setDialog('shortcuts')}><Keyboard size={18} /><span>Shortcuts</span></button>
            <button type="button" className="shell-tool" aria-label="Studio settings" title="Studio settings" onClick={() => setDialog('settings')}><Settings2 size={18} /><span>Settings</span></button>
            <span className="local-label" title={`Your workspace is stored in this browser. ${storage}`}><LockKeyhole size={14} /><span>{storage}</span></span>
          </div>
        </div>
      </header>
      <div className="mobile-dock" onKeyDown={(event) => {
        if (event.key === 'Escape' && moreOpen) { setMoreOpen(false); moreButton.current?.focus() }
      }}>
        {moreOpen && <button type="button" className="mobile-more-scrim" aria-label="Close navigation" tabIndex={-1} onClick={() => { setMoreOpen(false); moreButton.current?.focus() }} />}
        <nav className="mobile-primary" aria-label="Primary navigation">
          {mobilePrimary.map(navLink)}
          <button type="button" ref={moreButton} aria-expanded={moreOpen} aria-controls="mobile-more" data-current={!primaryPages.includes(page)}
            onClick={() => setMoreOpen(!moreOpen)}><Ellipsis size={21} aria-hidden="true" /><span>More</span></button>
        </nav>
        <nav id="mobile-more" className="mobile-more" aria-label="More destinations" hidden={!moreOpen}>{mobileSecondary.map(navLink)}</nav>
      </div>

      <div className="studio-content">
      {error && <p className="workspace-alert form-error" role="alert">{error}</p>}
      {page === 'home' && <Home activeGame={activeGame} hasStudy={hasStudyContent(position.study)} sound={preferences.sound}
        linkedAccounts={preferences.linkedAccounts}
        games={data.games} puzzles={data.puzzles} reviews={data.reviews} reviewStates={reviewStates}
        puzzleStats={data.puzzleStats} rushBests={data.rushBests} drills={data.drills} activity={data.activity}
        onNavigate={go} onResumeGame={resumePlay} onReview={selectReview} onTrain={selectReview}
        onSolveDaily={async (puzzle, clean) => { await recordRatedPuzzleResult(puzzle, clean, true) }}
        onSaveLinkedAccounts={async (linkedAccounts) => { await savePreferences({ ...preferences, linkedAccounts }) }}
        onImportedGames={async (imported) => { await addLibraryGames(imported, autoReview) }}
        onOpenPosition={(study) => open(study)}
        onOpenPuzzleMode={(mode, daily) => {
          setPuzzleLaunch((prev) => ({ mode, daily, nonce: (prev?.nonce ?? 0) + 1 }))
          go('puzzles')
        }}
        onExample={() => { setLaunch({ example: true }); go('analysis') }} />}
      <div hidden={page !== 'analysis'}>
        <Analysis active={page === 'analysis'} launch={launch} sound={preferences.sound} games={data.games} studies={data.studies}
          onSaveMultiStudy={async (book) => { await saveMultiChapterStudy(book) }} onDeleteMultiStudy={async (id) => { await deleteMultiChapterStudy(id) }}
          onPositionChange={onPositionChange} onStorageChange={setStorage}
          onSave={async (study) => { await saveStudyGame(recordFor(study)) }}
          onReview={(study) => selectReview(recordFor(study))} onExplore={() => go('openings')}
          onFindSimilar={(fen, gameId) => setSimilar({ fen, gameId })} onPlayPosition={playPosition} onBoardAppearance={() => setDialog('settings')} />
      </div>
      <Suspense fallback={<main className="workspace"><p role="status" className="field-hint">Opening {destinations.find(({ key }) => key === page)?.name.toLowerCase()}…</p></main>}>
      {page === 'review' && (currentReview ? (
        <Review key={`${currentReview.id}|${currentSignature}`} gameId={currentReview.id} study={currentReview.study} myColor={currentReview.myColor} report={savedReview?.report} chessComAccuracy={chessComAccuracy}
          sound={preferences.sound} trainingLaunch={trainingLaunch} mistakeTags={data.mistakeTags}
          onSaveMistakeTag={async (entry) => { await saveMistakeTag(entry) }} onDeleteMistakeTag={async (id) => { await deleteMistakeTag(id) }}
          onComplete={async (report) => { await storeReview(currentReview, report); void recordDailyActivity('reviews').catch(() => {}) }} onOpenAnalysis={(study, cursor) => open(study, cursor, currentReview.id)}
          onFindSimilar={(fen) => setSimilar({ fen, gameId: currentReview.id })} onPlayPosition={playPosition} onTrainResult={(move, grade) => recordGuidedPractice(currentReview, move, grade)} />
      ) : (
        <main className="workspace feature-workspace review-landing"><div className="workspace-heading"><div><h1>Game review</h1></div></div>
          <QuickReviewBar
            linkedAccounts={preferences.linkedAccounts}
            onSaveLinkedAccounts={async (linkedAccounts) => { await savePreferences({ ...preferences, linkedAccounts }) }}
            onImportedGames={async (imported) => { await addLibraryGames(imported, autoReview) }}
            onReviewGame={selectReview}
            onOpenPosition={(study) => open(study)}
          />
          <section className="panel feature-empty"><span className="large-panel-icon"><ChartNoAxesColumnIncreasing size={28} aria-hidden="true" /></span><h2>Choose a game to review</h2><p>Open one of your games or explore the turning points in Morphy’s Opera Game.</p><div className="analysis-game-actions"><button className="button primary" type="button" onClick={() => go('library')}>Open game library</button><button className="button secondary" type="button" onClick={() => selectReview(createLibraryGame(importPgn(examplePgn)[0]))}>Review the Opera Game</button><button className="button quiet"  type="button" onClick={() => go('analysis')}>Open analysis board</button></div></section>
        </main>
      ))}
      {page === 'library' && <Library games={data.games} autoReview={autoReview} reviewStates={reviewStates}
        onAutoReview={(enabled) => {
          setAutoReviewChoice(enabled)
          void savePreferences({ ...preferences, autoReview: enabled }).catch(() => {
            setAutoReviewChoice((current) => current === enabled ? undefined : current)
            setError('Could not save the background review preference.')
          })
        }}
        onImport={(games) => addLibraryGames(games, autoReview)} onUpdate={async (game) => { await updateGameMetadata(game) }}
        onOpen={(game) => open(game.study, undefined, game.id)} onReview={selectReview} />}
      {showPuzzles && <div hidden={page !== 'puzzles'}><Puzzles puzzles={data.puzzles} games={data.games} reviews={data.reviews} sound={preferences.sound}
        puzzleStats={data.puzzleStats} rushBests={data.rushBests} drills={data.drills} woodpeckerSets={data.woodpeckerSets} launchRequest={puzzleLaunch}
        onGrade={async (id, grade) => { await recordPuzzle(id, grade); if (grade === 'solved') void recordDailyActivity('puzzles').catch(() => {}) }}
        onRatedResult={recordRatedPuzzleResult} onRushBest={recordRushBest} onDrillComplete={recordDrillCompletion}
        onSaveWoodpecker={async (set) => { await saveWoodpeckerSet(set) }} onDeleteWoodpecker={async (id) => { await deleteWoodpeckerSet(id) }}
        onOpen={open} onReview={selectReview} onLibrary={() => go('library')} sprintBest={data.sprintBest} onSprintBest={recordSprintBest} /></div>}
      {page === 'learn' && <Learn drills={data.drills} puzzleStats={data.puzzleStats} rushBests={data.rushBests}
        woodpeckerSets={data.woodpeckerSets} activity={data.activity}
        onOpenPuzzleMode={(mode) => { setPuzzleLaunch((prev) => ({ mode, nonce: (prev?.nonce ?? 0) + 1 })); go('puzzles') }}
        onOpenOpenings={() => go('openings')} onOpenAnalysis={() => go('analysis')} />}
      {page === 'openings' && <Openings games={data.games} study={position.study} cursor={position.cursor} drills={data.drills} sound={preferences.sound} onLessonComplete={recordDrillCompletion} onOpen={open} />}
      {showPlay && <div hidden={page !== 'play'}><Play active={page === 'play'} analysisFen={activeAnalysisFen} analysisChess960={isChess960(position.study.headers.Variant)} sound={preferences.sound} games={data.games}
        launchPosition={playLaunch} friendInvite={friendInvite} defaultPlayerName={preferences.linkedAccounts?.chesscom || preferences.linkedAccounts?.lichess}
        resumeRequest={resumeRequest} onLaunchConsumed={clearPlayLaunch} onFriendInviteConsumed={() => setFriendInvite(undefined)}
        onMatchActivity={setActiveGame} onOpen={open} onSave={saveComputerGame}
        onReview={(study, myColor) => selectReview(createLibraryGame(study, { myColor }))} onBoardAppearance={() => setDialog('settings')} /></div>}
      {page === 'stats' && <Stats games={data.games} reviews={data.reviews} puzzles={data.puzzles} mistakeTags={data.mistakeTags}
        puzzleStats={data.puzzleStats} drills={data.drills} activity={data.activity}
        playerName={preferences.linkedAccounts?.chesscom || preferences.linkedAccounts?.lichess}
        onLibrary={() => go('library')} onPlayPosition={playPosition}
        onStartWorkout={() => { setPuzzleLaunch((prev) => ({ mode: data.puzzles.length ? 'practice' : 'rated', nonce: (prev?.nonce ?? 0) + 1 })); go('puzzles') }}
        onStoreReview={async (game, report) => { await storeReview(game, report); void recordDailyActivity('reviews').catch(() => {}) }} />}
      {showWatch && <div hidden={page !== 'watch'}><Watch active={page === 'watch'} onOpen={(game, cursor) => open(game.study, cursor, game.id)}
        onSave={async (game) => { await saveStudyGame(game) }} /></div>}
      </Suspense>
      </div>

      {dialog === 'settings' && <PreferencesDialog preferences={{ ...preferences, autoReview }} onSave={async (value) => { await savePreferences(value) }} onRestored={(workspace) => { if (workspace) setLaunch({ workspace }) }} onClose={() => setDialog(undefined)} />}
      {dialog === 'shortcuts' && <Shortcuts onClose={() => setDialog(undefined)} />}
      {dialog === 'command' && <CommandPalette items={commandItems} onClose={() => setDialog(undefined)} />}
      {similar && (page === 'analysis' || page === 'review') && <Suspense fallback={null}>
        <SimilarPositions {...similar} games={data.games} onClose={() => setSimilar(undefined)}
          onLibrary={() => go('library')} onOpen={(game, cursor) => open(game.study, cursor, game.id)} />
      </Suspense>}
    </BoardDisplayContext>
  )
}
