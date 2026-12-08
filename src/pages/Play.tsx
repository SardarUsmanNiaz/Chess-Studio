import { useEffect, useEffectEvent, useId, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { DEFAULT_POSITION, type Color } from 'chess.js'
import { ArrowLeftRight, BookOpen, BookmarkPlus, Bot, ChartNoAxesColumnIncreasing, ChessKnight, Clock3, Flag, Lightbulb, Link2, ListTree, MessageCircle, MessageCircleOff, Plus, RotateCcw, Trophy, Users, X } from 'lucide-react'
import { BotAvatar } from '../components/BotAvatar'
import { BotSetup } from '../components/BotSetup'
import { StudyBoard } from '../components/Board'
import { EvalBar } from '../components/EnginePanel'
import { LiveAnalysisLink, LivePositionAnalysis } from '../components/LivePositionAnalysis'
import { MoveList } from '../components/MoveList'
import { PassAndPlay } from '../components/PassAndPlay'
import { PlayFriendOnline } from '../components/PlayFriendOnline'
import { BoardControls, MatchPlayer, PlayBoardSettingsDialog, loadPlayBoardSettings, playNavigation, rememberPlayBoardSettings } from '../components/PlayBoardControls'
import { chooseMaiaBotMove } from '../engine/maia'
import { engineMove } from '../engine/runtime'
import { liveMatchSettings } from '../engine/service'
import { variationSan } from '../engine/uci'
import { useStockfish } from '../engine/useStockfish'
import {
  adaptiveOpponent, botRecords, clockRemaining, createBotMatch, matchResultLabel, matchStudioStudy, TIME_CONTROLS,
  opposite, playBotMatchMove, previousBotTurn, resignBotMatch, takeBackBotMatch, turnOf, updateBotMatchClock,
  type BotMatch, type BotMatchSetup,
} from '../lib/botMatch'
import { computeBotCrowns, pickBookMove, pickBotBanter, type BanterTrigger } from '../lib/botPersonalities'
import { createLibraryGame, type LibraryGame } from '../lib/library'
import type { FriendInvite } from '../lib/onlineFriend'
import { findOpening } from '../lib/openings'
import { collectPlayedMaterial, enqueuePremove, resolvePremove, shiftPremove, type Premove } from '../lib/playTools'
import { playChessSound } from '../lib/audio'
import { pieceNames } from '../lib/position'
import { detectFork, detectHangingAfterMove } from '../lib/tacticalMotifs'
import { moveSound } from '../lib/preferences'
import {
  hasSavedBotMatch, loadSavedBotMatch, rememberBotMatch, rememberPlaySetup, saveFinishedBotMatch,
  watchBotMatchOwnership, type SetupSide,
} from '../lib/savedBotMatch'
import { createStudy, pathTo, type MoveInput, type Study } from '../lib/study'
import './play.css'

const preview = createStudy()
const clockNow = () => Math.floor(performance.now())

export function Play({ analysisFen, analysisChess960, active, sound, games, launchPosition, friendInvite, defaultPlayerName, resumeRequest, onLaunchConsumed, onFriendInviteConsumed, onMatchActivity, onBoardAppearance, onSave, onOpen, onReview }: {
  analysisFen: string; analysisChess960?: boolean; active: boolean; sound: boolean; games: LibraryGame[]
  launchPosition?: { fen: string; chess960: boolean }
  friendInvite?: FriendInvite
  defaultPlayerName?: string
  resumeRequest: number
  onLaunchConsumed?: () => void
  onFriendInviteConsumed?: () => void
  onMatchActivity?: (active: boolean) => void
  onBoardAppearance?: () => void
  onSave: (study: Study, human: Color) => Promise<void>
  onOpen: (study: Study, cursor?: string) => void
  onReview: (study: Study, human: Color) => void
}) {
  const [playMode, setPlayMode] = useState<'bot' | 'friend' | 'pass'>(() => friendInvite ? 'friend' : 'bot')
  const [match, setMatch] = useState(() => loadSavedBotMatch(clockNow()))
  const analysisId = useId()
  const [draftOwner] = useState(() => crypto.randomUUID())
  const claimedMatch = useRef<string>(undefined)
  const lastCheckpoint = useRef<{ match: BotMatch; accepted: boolean }>(undefined)
  const [draftMoved, setDraftMoved] = useState(false)
  const [view, setView] = useState<string>()
  const [hintAt, setHintAt] = useState<string>()
  const [setupOpen, setSetupOpen] = useState(false)
  const [starting, setStarting] = useState(false)
  const [flip, setFlip] = useState(false)
  const [focus, setFocus] = useState(false)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [boardSettings, setBoardSettings] = useState(loadPlayBoardSettings)
  const [banterMuted, setBanterMuted] = useState(false)
  const [dismissedOverlay, setDismissedOverlay] = useState<string>()
  const [queuedMoves, setQueuedMoves] = useState<Premove[]>([])
  const [premoveNotice, setPremoveNotice] = useState('')
  const [retry, setRetry] = useState(0)
  const [formError, setFormError] = useState('')
  const [engineError, setEngineError] = useState('')
  const [note, setNote] = useState<{ game: string; text: string; error: boolean }>()
  const boardRegion = useRef<HTMLElement>(null)
  const focusBoard = useRef(false)
  const completed = useMemo(() => match?.end ? createLibraryGame(matchStudioStudy(match), { myColor: match.human }) : undefined, [match])
  const updatedGames = useMemo(() => completed ? [completed, ...games] : games, [completed, games])
  const records = useMemo(() => botRecords(updatedGames), [updatedGames])
  const crownSummary = useMemo(() => computeBotCrowns(updatedGames), [updatedGames])
  const scout = useMemo(() => adaptiveOpponent(updatedGames), [updatedGames])
  const { study: matchStudy, id: matchId, key: matchKey, clock, bot, chess960 } = match ?? {}
  const current = matchStudy ?? preview
  const node = current.nodes[view ?? match?.id ?? 'root']
  const opening = useMemo(() => !match?.chess960 && match && findOpening(match.study, node.id), [match, node.id])
  const route = useMemo(() => matchStudy && matchId ? pathTo(matchStudy, matchId) : [], [matchStudy, matchId])
  const lastIndex = Math.max(0, route.length - 1)
  const viewIndex = view ? Math.max(0, route.findIndex((entry) => entry.id === view)) : lastIndex
  const material = useMemo(() => collectPlayedMaterial(route.slice(0, viewIndex + 1)), [route, viewIndex])
  const moves = useMemo(() => route.slice(1).map((entry) => entry.id.split('/').at(-1)!), [route])
  const rootFen = route[0]?.fen
  const analysisHistory = useMemo(() => rootFen ? { fen: rootFen, moves: moves.slice(0, viewIndex) } : undefined, [rootFen, moves, viewIndex])
  const turn = match ? turnOf(match) : 'w'
  const end = match && matchResultLabel(match)
  const isEngineTurn = !draftMoved && !!match && !end && turn !== match.human
  const matchActive = !!match && !end
  const setupVisible = !match || setupOpen
  const isFocused = focus && matchActive && !setupVisible
  const flipped = (match?.human === 'b') !== flip
  const topColor = flipped ? 'w' : 'b'
  const practice = match?.mode === 'practice'
  const livePosition = !draftMoved && !starting && !view && !!match && !end
  const hintRequested = livePosition && hintAt === matchId
  const liveAnalysis = match?.liveAnalysis ?? (practice && !!match?.evaluation)
  const analysisEnabled = active && matchActive && !draftMoved && !starting && !setupVisible && (liveAnalysis || hintRequested)
  const analysis = useStockfish(node.fen, liveMatchSettings, analysisEnabled, chess960, analysisHistory)
  const line = analysis.lines[0]
  const hintMove = hintRequested && line?.moves[0]
  const bestMove = liveAnalysis ? line?.moves[0] : hintMove || undefined
  const coachNote = useMemo(() => {
    if (!match || !practice || end || route.length < 2) return undefined
    const lastHuman = [...route].reverse().find((entry) => entry.color === match.human && entry.parent)
    if (!lastHuman || !lastHuman.parent) return undefined
    const before = match.study.nodes[lastHuman.parent]
    const uci = lastHuman.id.split('/').at(-1)
    if (!before || !uci) return undefined
    const hung = detectHangingAfterMove(before.fen, uci, match.chess960)
    if (hung) return { tone: 'warn' as const, text: `Watch out — ${lastHuman.san} leaves your ${pieceNames[hung.piece]} on ${hung.square} undefended.` }
    const fork = detectFork(before.fen, uci, match.chess960)
    if (fork) return { tone: 'good' as const, text: `Nice tactic! ${lastHuman.san} creates a fork on ${fork.square}.` }
    return undefined
  }, [match, practice, end, route])

  useLayoutEffect(() => {
    if (!match || draftMoved) return
    const persist = () => {
      const result = rememberBotMatch(match, clockNow(), draftOwner, claimedMatch.current !== match.key)
      if (result === true) claimedMatch.current = match.key
      return result !== false
    }
    if (lastCheckpoint.current?.match !== match) {
      lastCheckpoint.current = { match, accepted: persist() }
    }
    if (!lastCheckpoint.current.accepted) { setDraftMoved(true); return }
    if (match.end) return
    const onOwnershipLost = () => setDraftMoved(true)
    const unwatch = watchBotMatchOwnership(draftOwner, onOwnershipLost)
    if (!match.clock) return unwatch
    const checkpoint = () => {
      if (!persist()) onOwnershipLost()
    }
    const onVisibility = () => { if (document.hidden) checkpoint() }
    const timer = window.setInterval(checkpoint, 1000)
    window.addEventListener('pagehide', checkpoint)
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      unwatch()
      window.clearInterval(timer)
      window.removeEventListener('pagehide', checkpoint)
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [match, draftOwner, draftMoved])

  useEffect(() => onMatchActivity?.(draftMoved ? hasSavedBotMatch() : matchActive), [matchActive, draftMoved, onMatchActivity])
  useEffect(() => {
    if (!friendInvite) return
    setPlayMode('friend')
  }, [friendInvite])

  useEffect(() => {
    if (!launchPosition) return
    setPlayMode('bot')
    setSetupOpen(true)
    setFocus(false)
  }, [launchPosition])

  useEffect(() => {
    if (!resumeRequest) return
    setPlayMode('bot')
    if (draftMoved) {
      continueHere()
      return
    }
    setSetupOpen(false)
    setView(undefined)
  }, [resumeRequest])

  useEffect(() => {
    if (!active || !match || draftMoved) return
    function shortcuts(event: KeyboardEvent) {
      if (event.defaultPrevented || event.altKey || event.metaKey || event.ctrlKey || document.querySelector('dialog[open]') ||
        (event.target instanceof Element && event.target.closest('input, select, textarea, [contenteditable=true]'))) return
      if (event.key === 'Escape') {
        if (queuedMoves.length) setQueuedMoves([])
        else if (isFocused) setFocus(false)
      }
      const key = playNavigation.findIndex(({ key }) => key === event.key)
      if (key === -1) return
      event.preventDefault()
      navigate([0, viewIndex - 1, viewIndex + 1, lastIndex][key])
    }
    window.addEventListener('keydown', shortcuts)
    return () => window.removeEventListener('keydown', shortcuts)
  }, [active, match, route, viewIndex, lastIndex, queuedMoves.length, isFocused, draftMoved])

  useEffect(() => {
    if (!match || !focusBoard.current) return
    focusBoard.current = false
    const board = boardRegion.current
    board?.focus({ preventScroll: true })
    if (window.scrollY && board && board.getBoundingClientRect().top < 90) window.scrollTo({ top: 0, behavior: 'instant' })
  }, [match])

  useEffect(() => {
    if (!match?.clock || match.end || draftMoved) return
    let timer: number
    function expire() {
      const now = clockNow()
      const remaining = match ? clockRemaining(match, turn, now) : 0
      if (remaining > 0) timer = window.setTimeout(expire, remaining)
      else setMatch((current) => current && current === match ? updateBotMatchClock(current, now) : current)
    }
    expire()
    return () => window.clearTimeout(timer)
  }, [match, turn, draftMoved])

  function commit(game: BotMatch, move: MoveInput) {
    const next = playBotMatchMove(game, move, clockNow())
    setMatch((current) => current === game ? next : current)
    if (next.id !== game.id) {
      const san = next.study.nodes[next.id].san
      moveSound(sound, { san })
      if (next.end) playChessSound(sound, 'gameEnd')
    }
  }

  const commitReply = useEffectEvent((key: string, id: string, move: MoveInput) => {
    if (match?.key === key && match.id === id && !match.end && !draftMoved) commit(match, move)
  })

  useEffect(() => {
    if (!queuedMoves.length || !match) return
    if (match.end) { setQueuedMoves([]); return }
    if (!livePosition || isEngineTurn) return
    const { next, rest } = shiftPremove(queuedMoves)
    if (!next) return
    const move = resolvePremove(node, next, boardSettings.autoQueen)
    if (move) {
      setQueuedMoves(rest)
      commit(match, move)
    } else {
      setQueuedMoves([])
      setPremoveNotice('Premove canceled after the reply.')
    }
  }, [queuedMoves, match, node, boardSettings.autoQueen, livePosition, isEngineTurn, sound])

  useEffect(() => {
    if (!match || !matchKey || !matchId || !matchStudy || !rootFen || !bot || !isEngineTurn || starting || (!active && !clock)) return
    if (clock && clockRemaining(match, turn, clockNow()) === 0) return
    const controller = new AbortController()
    setEngineError('')
    const bookMove = rootFen === DEFAULT_POSITION ? pickBookMove(bot.name, moves, matchStudy.nodes[matchId].fen, chess960) : undefined
    if (bookMove) {
      const delay = window.setTimeout(() => {
        if (!controller.signal.aborted) commitReply(matchKey, matchId, bookMove)
      }, 360)
      return () => { controller.abort(); window.clearTimeout(delay) }
    }
    const pendingMove = bot.strength.mode === 'maia'
      ? chooseMaiaBotMove(matchStudy.nodes[matchId].fen, bot.strength.elo, controller.signal, chess960)
      : engineMove(matchStudy.nodes[matchId].fen, bot.strength, controller.signal, { fen: rootFen, moves }, chess960)
    void pendingMove.then((move) => {
      if (!controller.signal.aborted) commitReply(matchKey, matchId, move)
    }).catch((error: unknown) => {
      if (!controller.signal.aborted) setEngineError(error instanceof Error ? error.message : 'Stockfish paused unexpectedly.')
    })
    return () => controller.abort()
  }, [active, matchKey, matchId, matchStudy, rootFen, bot, chess960, clock, turn, isEngineTurn, moves, retry, starting])

  useEffect(() => {
    if (!match?.end || draftMoved || !lastCheckpoint.current?.accepted) return
    let subscribed = true
    void saveFinishedBotMatch(match, onSave).then(() => {
      if (subscribed) setNote({ game: match.key, text: 'Game saved.', error: false })
    }).catch(() => {
      if (subscribed) setNote({ game: match.key, text: 'Could not save the game.', error: true })
    })
    return () => { subscribed = false }
  }, [match, onSave, draftMoved])

  function continueHere() {
    claimedMatch.current = undefined
    lastCheckpoint.current = undefined
    setMatch(loadSavedBotMatch(clockNow()))
    setDraftMoved(false)
    setSetupOpen(false)
    setSettingsOpen(false)
    setView(undefined)
    setHintAt(undefined)
    setFlip(false)
    setFocus(false)
    setQueuedMoves([])
    setPremoveNotice('')
    setFormError('')
    setEngineError('')
    setNote(undefined)
  }

  async function start(options: BotMatchSetup, side?: SetupSide) {
    try {
      if (!options.fen.trim()) throw new Error('Enter a starting FEN in Options.')
      const game = createBotMatch(options, crypto.randomUUID(), clockNow())
      if (match && !match.end && match.id !== 'root') {
        setStarting(true)
        setFormError('')
        try {
          await onSave(matchStudioStudy(match), match.human)
        } catch {
          setFormError('Could not save the current game. It is still open.')
          return
        } finally {
          setStarting(false)
        }
      }
      if (side) rememberPlaySetup({
        bot: game.bot.name, mode: game.mode, side, control: game.control, chess960: !!game.chess960, evaluation: game.evaluation,
      })
      focusBoard.current = true
      setMatch(game.clock ? { ...game, clock: { ...game.clock, since: clockNow() } } : game)
      setView(undefined)
      setHintAt(undefined)
      setSetupOpen(false)
      setFlip(false)
      setFocus(false)
      setQueuedMoves([])
      setPremoveNotice('')
      setFormError('')
      setEngineError('')
      setNote(undefined)
      playChessSound(sound, 'gameStart')
      if (launchPosition) onLaunchConsumed?.()
    } catch (error) {
      setFormError(error instanceof Error ? error.message : 'Check the starting position.')
    }
  }

  function restart(switchSides: boolean) {
    if (!match) return
    start({
      fen: match.study.nodes.root.fen,
      bot: match.bot.name === 'Scout' ? scout : match.bot, human: switchSides ? opposite(match.human) : match.human,
      mode: match.mode, control: match.control, evaluation: match.evaluation, chess960: match.chess960,
    })
  }

  function save(game: BotMatch) {
    const saving = game.end ? saveFinishedBotMatch(game, onSave) : onSave(matchStudioStudy(game), game.human)
    void saving
      .then(() => setNote({ game: game.key, text: 'Game saved.', error: false }))
      .catch(() => setNote({ game: game.key, text: 'Could not save the game.', error: true }))
  }

  function selectMove(id: string) {
    setHintAt(undefined)
    setPremoveNotice('')
    setQueuedMoves([])
    setView(id === match?.id ? undefined : id)
  }

  function navigate(index: number) {
    const destination = route[Math.max(0, Math.min(index, lastIndex))]
    if (destination && destination.id !== node.id) selectMove(destination.id)
  }

  const status = match && (end ?? (isEngineTurn ? engineError ? `${match.bot.name} paused` : `${match.bot.name} is thinking` : 'Your turn'))
  const banterText = useMemo(() => {
    if (!match || banterMuted) return undefined
    let trigger: BanterTrigger = 'start'
    if (match.end) {
      const humanResult = match.human === 'w' ? '1-0' : '0-1'
      trigger = match.end.result === '1/2-1/2' ? 'draw' : match.end.result === humanResult ? 'loss' : 'win'
    } else if (route.length > 1) {
      const lastSan = route.at(-1)?.san ?? ''
      if (lastSan.includes('+') || lastSan.includes('#')) trigger = 'check'
      else if (lastSan.startsWith('O-O')) trigger = 'castle'
      else if (lastSan.includes('x')) trigger = 'capture'
      else return undefined
    }
    return pickBotBanter(match.bot.name, trigger, route.length)
  }, [match, banterMuted, route])

  if (draftMoved) return (
    <main className="workspace feature-workspace play-workspace">
      <div className="workspace-heading play-heading"><div><h1>Play the computer</h1><p role="status">This game moved to another tab.</p></div>
        <button type="button" className="button primary" onClick={continueHere}><ChessKnight size={18} /> {hasSavedBotMatch() ? 'Continue here' : 'Return to setup'}</button>
      </div>
    </main>
  )

  return (
    <main className="workspace feature-workspace play-workspace">
      <div className="workspace-heading play-heading" data-match={playMode === 'bot' && !!match}>
        <div><h1>{playMode === 'friend' ? 'Play a friend' : playMode === 'pass' ? 'Pass & play' : 'Play the computer'}</h1>{playMode === 'bot' && match ? <div className="play-match-meta">
          <span><Clock3 size={14} aria-hidden="true" />{TIME_CONTROLS[match.control].label}</span>
          <span>{match.chess960 ? 'Chess960' : 'Standard chess'}</span>
          {match.assisted && <span className="play-assistance">Assisted</span>}
        </div> : <p>{playMode === 'friend' ? 'Share an invite link to play live online with synced clocks and free Game Review.' : playMode === 'pass' ? 'Play over the board with a friend on one screen.' : 'Choose your opponent and set the pace.'}</p>}</div>
        <div className="play-heading-actions" style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <div className="play-mode-switch" role="group" aria-label="Play mode">
            <button type="button" aria-pressed={playMode === 'bot'} onClick={() => setPlayMode('bot')}><Bot size={15} /> vs. Computer</button>
            <button type="button" aria-pressed={playMode === 'friend'} onClick={() => setPlayMode('friend')}><Link2 size={15} /> Play a Friend</button>
            <button type="button" aria-pressed={playMode === 'pass'} onClick={() => setPlayMode('pass')}><Users size={15} /> Pass &amp; Play (2P)</button>
          </div>
          {playMode === 'bot' && match && <button type="button" className="button secondary play-setup-toggle" aria-label={setupOpen ? 'Back to game' : 'Set up a new game'}
            title={setupOpen ? 'Back to game' : 'Set up a new game'} aria-expanded={setupOpen} aria-controls="play-new-game-setup" disabled={starting} onClick={() => {
            if (setupOpen && launchPosition) onLaunchConsumed?.()
            setSetupOpen(!setupOpen)
            setFocus(false)
          }}>{setupOpen ? <ListTree size={19} /> : <Plus size={19} />} <span>{setupOpen ? 'Back to game' : 'Set up a new game'}</span></button>}
        </div>
      </div>
      {playMode === 'friend' ? (
        <PlayFriendOnline
          sound={sound}
          defaultName={defaultPlayerName}
          incomingInvite={friendInvite}
          onInviteConsumed={onFriendInviteConsumed}
          onSave={onSave}
          onReview={onReview}
        />
      ) : playMode === 'pass' ? (
        <PassAndPlay sound={sound} onSave={onSave} onReview={onReview} />
      ) : (
      <div className="workspace-grid play-grid" data-playing={!!match} data-focused={isFocused} data-setup={setupVisible}>
        <section className="board-workbench play-board" aria-label="Practice game" ref={boardRegion} tabIndex={-1}>
          {match ? <MatchPlayer key={topColor} match={match} color={topColor} material={material} /> : <div className="play-preview-head"><ChessKnight size={18} /> Board preview</div>}
          {match && !setupVisible && !isFocused && (banterText || banterMuted) && (
            <div className="play-banter-bar">
              {!banterMuted && banterText && <p className="play-banter-bubble"><strong>{match.bot.name}:</strong> “{banterText}”</p>}
              <button type="button" className="icon-button play-banter-toggle" aria-label={banterMuted ? 'Unmute bot chat' : 'Mute bot chat'} title={banterMuted ? 'Unmute bot chat' : 'Mute bot chat'} onClick={() => setBanterMuted((m) => !m)}>
                {banterMuted ? <MessageCircleOff size={15} /> : <MessageCircle size={15} />}
              </button>
            </div>
          )}
          <div className={liveAnalysis && !end ? 'play-board-position board-layout' : 'play-board-position'}>
            {liveAnalysis && !end && <EvalBar score={line?.score} flipped={flipped} />}
            <StudyBoard id="play" label="Computer practice board" node={node} flipped={flipped} autoQueen={boardSettings.autoQueen}
              showLegalMoves={boardSettings.showLegalMoves} queuedMoves={queuedMoves}
              premove={livePosition && isEngineTurn && boardSettings.premoves && !engineError ? { color: match.human, onQueue: (move) => {
                setPremoveNotice('')
                setQueuedMoves((current) => enqueuePremove(current, move))
              }, onClear: () => setQueuedMoves([]) } : undefined}
              interactive={livePosition && !isEngineTurn && !queuedMoves.length} bestMove={bestMove} play={(move) => {
                if (!match || !livePosition || isEngineTurn) return
                setHintAt(undefined)
                setNote(undefined)
                setPremoveNotice('')
                commit(match, move)
              }} />
            {match && end && !setupVisible && dismissedOverlay !== match.key && (
              <div className="play-result-overlay" role="dialog" aria-label="Game result summary">
                <div className="play-result-card">
                  <button type="button" className="icon-button play-result-close" aria-label="Dismiss result overlay" onClick={() => setDismissedOverlay(match.key)}>
                    <X size={16} />
                  </button>
                  <span className="play-result-trophy" data-win={end.startsWith('You win')}><Trophy size={26} /></span>
                  <h3>{end}</h3>
                  <p className="play-result-score">{match.end?.result}</p>
                  <div className="play-result-versus">
                    <div><BotAvatar name="You" size={46} /><span>You</span></div>
                    <b>vs</b>
                    <div><BotAvatar name={match.bot.name} size={46} /><span>{match.bot.name}</span></div>
                  </div>
                  <div className="play-result-actions">
                    <button type="button" className="button primary" disabled={route.length < 2} onClick={() => onReview(matchStudioStudy(match), match.human)}>
                      <ChartNoAxesColumnIncreasing size={17} /> Game Review
                    </button>
                    <div className="play-result-secondary">
                      <button type="button" className="button secondary" onClick={() => restart(false)}><RotateCcw size={15} /> Rematch</button>
                      <button type="button" className="button secondary" onClick={() => restart(true)}><ArrowLeftRight size={15} /> Switch</button>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
          {match && <MatchPlayer key={opposite(topColor)} match={match} color={opposite(topColor)} material={material} />}
          {matchActive && !setupVisible && !isFocused && <LiveAnalysisLink target={analysisId} best={liveAnalysis ? line : undefined} fen={node.fen} chess960={chess960} />}
          <BoardControls cursor={viewIndex} end={lastIndex} flipped={flipped} focused={isFocused} allowFocus={matchActive && !setupVisible}
            onNavigate={navigate} onFlip={() => setFlip(!flip)} onFocus={() => setFocus(!focus)} onSettings={() => setSettingsOpen(true)} />
          {match && <div className="play-board-actions">
            <div className="play-status">
              <div className="turn-status">{!end && <span className={`play-player-dot ${turn}`} aria-hidden="true" />}<strong role="status">{status}</strong></div>
              {view && <button className="button quiet" type="button" onClick={() => navigate(lastIndex)}>Return to game</button>}
            </div>
            {!end && practice && <>
              <button type="button" className="button secondary" disabled={!livePosition || isEngineTurn || (!!hintRequested && analysis.status !== 'error')}
                onClick={() => {
                  if (hintRequested) analysis.retry()
                  setHintAt(match.id)
                  if (!match.assisted) setMatch({ ...match, assisted: true })
                }}><Lightbulb size={16} /> {hintRequested && analysis.status === 'error' ? 'Retry hint' : 'Hint'}</button>
              {previousBotTurn(match) && <button type="button" className="button secondary" onClick={() => {
                setMatch(takeBackBotMatch(match, clockNow()))
                setView(undefined)
                setHintAt(undefined)
                setNote(undefined)
                setQueuedMoves([])
                setPremoveNotice('')
              }}><RotateCcw size={16} /> Take back move</button>}
            </>}
            {!end && <button type="button" className="button quiet play-resign" onClick={() => {
              if (window.confirm('Resign this game?')) setMatch(resignBotMatch(match, clockNow()))
            }}><Flag size={15} /> Resign</button>}
            {hintRequested && <p className="field-hint play-hint" role="status">
              {hintMove ? `Try ${variationSan(node.fen, [hintMove], match.chess960)[0].san}.` : analysis.status === 'error' ? analysis.error : 'Looking for a move…'}
            </p>}
            {queuedMoves.length > 0 && <div className="play-premove"><span role="status">Queued {queuedMoves.map((m) => `${m.from}–${m.to}`).join(', ')}</span>
              <button type="button" className="icon-button" aria-label="Cancel premove" title="Cancel premove" onClick={() => setQueuedMoves([])}><X size={16} /></button>
            </div>}
            {premoveNotice && <p className="field-hint play-hint" role="status">{premoveNotice}</p>}
            {coachNote && <div className="play-coach-tip" data-tone={coachNote.tone} role="status">
              <BotAvatar name="Coach" size={32} />
              <span><strong>Coach:</strong> {coachNote.text}</span>
              {coachNote.tone === 'warn' && previousBotTurn(match) && (
                <button type="button" className="button secondary play-coach-undo" onClick={() => {
                  setMatch(takeBackBotMatch(match, clockNow()))
                  setView(undefined)
                  setHintAt(undefined)
                  setQueuedMoves([])
                }}>Undo</button>
              )}
            </div>}
          </div>}
        </section>
        <aside className="analysis-sidebar play-sidebar" hidden={isFocused} aria-label={setupVisible ? 'Game setup' : 'Game details'}>
          {match && !end && !setupVisible && <LivePositionAnalysis
            id={analysisId} fen={node.fen} chess960={chess960} engine={analysis} human={match.human} enabled={liveAnalysis}
            assisted={match.assisted} reviewing={!!view} onToggle={() => setMatch((current) => current?.key === match.key && !current.end
              ? { ...current, liveAnalysis: !liveAnalysis, assisted: current.assisted || !liveAnalysis } : current)} />}
          {match && end && <section className="panel play-finish" aria-labelledby="play-finish-title">
            <p>Game over <span>{match.end?.result}</span></p>
            <h2 id="play-finish-title">{end}</h2>
            <div className="play-finish-actions">
              <button type="button" className="button primary" disabled={route.length < 2} onClick={() => onReview(matchStudioStudy(match), match.human)}>
                <ChartNoAxesColumnIncreasing size={17} /> Review game
              </button>
              <button type="button" className="button secondary" onClick={() => restart(false)}><RotateCcw size={15} /> Rematch</button>
              <button type="button" className="button secondary" onClick={() => restart(true)}><ArrowLeftRight size={16} /> Switch sides</button>
            </div>
            {route.length < 2 && <p className="field-hint">Play at least one move to review a game.</p>}
          </section>}
          {engineError && !end && <div className="form-error" role="alert">{engineError} <button type="button" className="text-button" onClick={() => setRetry((value) => value + 1)}>Retry engine</button></div>}
          {match && !setupVisible && route.length === 1 && !end && <section className="panel play-notation-empty" aria-labelledby="play-turn-log">
            <ListTree size={19} aria-hidden="true" /><div><h2 id="play-turn-log">Game notation</h2><p>Moves will appear here as you play.</p></div>
          </section>}
          {opening && !setupVisible && <div className="panel play-opening">
            <span className="panel-icon"><BookOpen size={17} aria-hidden="true" /></span>
            <div><small>Opening · {opening.eco}</small><strong>{opening.name}</strong></div>
          </div>}
          {match && !setupVisible && route.length > 1 &&
            <MoveList study={matchStudioStudy(match)} cursor={view ?? match.id} onSelect={selectMove} onExample={() => {}} />}
          {match && route.length > 1 &&
            <div className="analysis-game-actions">
              {(practice || end) && <button type="button" className="button secondary" onClick={() => {
                if (!end && !match.assisted) setMatch({ ...match, assisted: true })
                onOpen(matchStudioStudy(match), view ?? match.id)
              }}>Open in analysis</button>}
              {(!end || (note?.game === match.key && note.error)) && <button type="button" className="button secondary" onClick={() => save(match)}>
                <BookmarkPlus size={16} /> Save game
              </button>}
            </div>}
          {match && note?.game === match.key && <p className="field-hint" role="status">{note.text}
            {note.error && end && route.length < 2 && <> <button type="button" className="text-button" onClick={() => save(match)}>Retry save</button></>}
          </p>}
          <div id="play-new-game-setup" hidden={!setupVisible}>
            <BotSetup match={match} analysisFen={analysisFen} analysisChess960={analysisChess960} launchPosition={launchPosition}
              scout={scout} records={records} crowns={crownSummary.byBot} earnedCrowns={crownSummary.earned} maxCrowns={crownSummary.max}
              error={formError} starting={starting} onStart={start} />
          </div>
        </aside>
      </div>
      )}
      {settingsOpen && <PlayBoardSettingsDialog settings={boardSettings} onClose={() => setSettingsOpen(false)} onAppearance={onBoardAppearance && (() => {
        setSettingsOpen(false)
        onBoardAppearance()
      })} onChange={(settings) => {
        setBoardSettings(settings)
        rememberPlayBoardSettings(settings)
        if (!settings.premoves) setQueuedMoves([])
      }} />}
    </main>
  )
}
