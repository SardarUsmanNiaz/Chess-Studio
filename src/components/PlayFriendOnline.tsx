import { useEffect, useMemo, useRef, useState } from 'react'
import type { Color, PieceSymbol } from 'chess.js'
import {
  ArrowDownUp, BookmarkPlus, ChartNoAxesColumnIncreasing, Check, Copy, ExternalLink, Flag,
  Handshake, Link2, MessageSquare, RotateCcw, Send, Shuffle, Trophy, Wifi, X,
} from 'lucide-react'
import { playChessSound } from '../lib/audio'
import { openPosition } from '../lib/chess960'
import {
  buildFriendInviteUrl, createFriendInvite, FRIEND_PACES, FriendTransport, parseFriendInvite,
  type FriendInvite, type FriendPaceKey, type FriendWireMessage, type TransportMode,
} from '../lib/onlineFriend'
import { collectPlayedMaterial, playClockLabel } from '../lib/playTools'
import { moveSound } from '../lib/preferences'
import { addMoves, createStudy, pathTo, type MoveInput, type Study } from '../lib/study'
import { PieceArt, StudyBoard } from './Board'
import { BotAvatar } from './BotAvatar'
import { MoveList } from './MoveList'
import './playFriendOnline.css'

const NAME_STORAGE_KEY = 'chess-studio:friend-display-name'
const QUICK_EMOTES = ['Good luck!', 'Nice move!', 'Well played!', 'Rematch?'] as const

function loadDisplayName(fallback?: string): string {
  try {
    return window.localStorage.getItem(NAME_STORAGE_KEY) || fallback || 'Player'
  } catch {
    return fallback || 'Player'
  }
}

function saveDisplayName(name: string) {
  try { window.localStorage.setItem(NAME_STORAGE_KEY, name.trim().slice(0, 24)) } catch { /* ignore */ }
}

type ChatLine = { id: string; from: 'me' | 'opponent' | 'system'; sender: string; text: string }
type MatchResult = { code: '1-0' | '0-1' | '1/2-1/2'; reason: string }

function FriendSeat({
  color,
  name,
  active,
  clockMs,
  timed,
  captures,
  lead,
  isMe,
}: {
  color: Color
  name: string
  active: boolean
  clockMs: number
  timed: boolean
  captures: PieceSymbol[]
  lead: number
  isMe: boolean
}) {
  const capturedColor: Color = color === 'w' ? 'b' : 'w'
  return (
    <div className="pnp-player-row friend-seat-row" data-active={active}>
      <div className="pnp-player-id">
        <BotAvatar name={isMe ? 'You' : 'Scout'} size={34} />
        <div>
          <div className="friend-seat-name">
            <span className={`play-player-dot ${color}`} aria-hidden="true" />
            <strong>{name}</strong>
            {isMe && <small className="friend-you-tag">You</small>}
          </div>
          {(captures.length > 0 || lead > 0) && (
            <span className="board-material-strip">
              {captures.map((piece, idx) => <PieceArt key={`${piece}-${idx}`} piece={piece} color={capturedColor} />)}
              {lead > 0 && <b className="board-material-lead">+{lead}</b>}
            </span>
          )}
        </div>
      </div>
      {timed && (
        <span className="play-clock" data-running={active} data-low={clockMs <= 15_000}>
          {playClockLabel(clockMs)}
        </span>
      )}
    </div>
  )
}

function transportBadge(mode: TransportMode): { label: string; tone: 'live' | 'wait' } {
  if (mode === 'webrtc') return { label: 'WebRTC P2P', tone: 'live' }
  if (mode === 'local') return { label: 'Live (Local Tab)', tone: 'live' }
  if (mode === 'relay') return { label: 'Live Relay', tone: 'live' }
  return { label: 'Waiting for friend…', tone: 'wait' }
}

export function PlayFriendOnline({
  sound,
  defaultName,
  incomingInvite,
  onInviteConsumed,
  onSave,
  onReview,
}: {
  sound: boolean
  defaultName?: string
  incomingInvite?: FriendInvite
  onInviteConsumed?: () => void
  onSave: (study: Study, myColor: Color) => Promise<void>
  onReview: (study: Study, myColor: Color) => void
}) {
  const [displayName, setDisplayName] = useState(() => loadDisplayName(defaultName))
  const [pace, setPace] = useState<FriendPaceKey>('5+0')
  const [colorChoice, setColorChoice] = useState<Color | 'random'>('w')
  const [joinInput, setJoinInput] = useState('')
  const [joinError, setJoinError] = useState('')

  // Active room / match state
  const [room, setRoom] = useState<{ invite: FriendInvite; role: 'host' | 'guest' }>()
  const [connected, setConnected] = useState(false)
  const [transportMode, setTransportMode] = useState<TransportMode>('connecting')
  const [opponentName, setOpponentName] = useState('Friend')
  const [hostColor, setHostColor] = useState<Color>('w')
  const [study, setStudy] = useState<Study>(() => createStudy())
  const [cursor, setCursor] = useState('root')
  const [viewCursor, setViewCursor] = useState<string>()
  const [clocks, setClocks] = useState<{ w: number; b: number }>({ w: 300_000, b: 300_000 })
  const [result, setResult] = useState<MatchResult>()
  const [flippedOverride, setFlippedOverride] = useState(false)
  const [copied, setCopied] = useState(false)
  const [savedNotice, setSavedNotice] = useState('')
  const [drawIncoming, setDrawIncoming] = useState(false)
  const [drawOffered, setDrawOffered] = useState(false)
  const [rematchIncoming, setRematchIncoming] = useState(false)
  const [rematchOffered, setRematchOffered] = useState(false)
  const [chat, setChat] = useState<ChatLine[]>([])
  const [chatDraft, setChatDraft] = useState('')

  const transportRef = useRef<FriendTransport | undefined>(undefined)
  const lastTickRef = useRef<number | undefined>(undefined)
  const studyRef = useRef(study)
  const cursorRef = useRef(cursor)
  const resultRef = useRef(result)
  const clocksRef = useRef(clocks)
  const myColorRef = useRef<Color>('w')
  const opponentNameRef = useRef(opponentName)
  const displayNameRef = useRef(displayName)
  const hostColorRef = useRef(hostColor)
  const connectedRef = useRef(connected)
  const autoSavedRef = useRef<string | undefined>(undefined)

  const activePace = room ? FRIEND_PACES[room.invite.pace] : FRIEND_PACES[pace]
  const myColor: Color = room ? (room.role === 'host' ? hostColor : hostColor === 'w' ? 'b' : 'w') : 'w'
  const timed = activePace.initialMs > 0
  const route = useMemo(() => pathTo(study, cursor), [study, cursor])
  const liveNode = study.nodes[cursor] ?? study.nodes.root
  const displayNode = (viewCursor && study.nodes[viewCursor]) || liveNode
  const chess = useMemo(() => openPosition(liveNode.fen, liveNode.chess960), [liveNode.fen, liveNode.chess960])
  const turn = chess.turn()
  const started = route.length > 1
  const material = useMemo(() => collectPlayedMaterial(pathTo(study, displayNode.id)), [study, displayNode.id])
  const flipped = (myColor === 'b') !== flippedOverride
  const topColor: Color = flipped ? 'w' : 'b'
  const bottomColor: Color = flipped ? 'b' : 'w'
  const inviteUrl = room ? buildFriendInviteUrl(room.invite) : ''

  useEffect(() => { studyRef.current = study }, [study])
  useEffect(() => { cursorRef.current = cursor }, [cursor])
  useEffect(() => { resultRef.current = result }, [result])
  useEffect(() => { clocksRef.current = clocks }, [clocks])
  useEffect(() => { myColorRef.current = myColor }, [myColor])
  useEffect(() => { opponentNameRef.current = opponentName }, [opponentName])
  useEffect(() => { displayNameRef.current = displayName }, [displayName])
  useEffect(() => { hostColorRef.current = hostColor }, [hostColor])
  useEffect(() => { connectedRef.current = connected }, [connected])

  function freshStudy(whiteName: string, blackName: string, paceKey: FriendPaceKey) {
    return createStudy(undefined, {
      Event: 'Online Friend Match',
      White: whiteName,
      Black: blackName,
      TimeControl: paceKey === 'untimed' ? '-' : `${FRIEND_PACES[paceKey].initialMs / 1000}+${FRIEND_PACES[paceKey].incrementMs / 1000}`,
    })
  }

  function appendChat(line: Omit<ChatLine, 'id'>) {
    setChat((prev) => [...prev.slice(-39), { ...line, id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}` }])
  }

  function startRoom(invite: FriendInvite, role: 'host' | 'guest') {
    transportRef.current?.close()
    const cleanName = displayName.trim() || 'Player'
    saveDisplayName(cleanName)
    const initialMs = FRIEND_PACES[invite.pace].initialMs
    const opp = role === 'guest' ? invite.hostName : 'Waiting…'
    setHostColor(invite.hostColor)
    setOpponentName(opp)
    setConnected(false)
    setTransportMode('connecting')
    setResult(undefined)
    setDrawIncoming(false)
    setDrawOffered(false)
    setRematchIncoming(false)
    setRematchOffered(false)
    setSavedNotice('')
    setViewCursor(undefined)
    setFlippedOverride(false)
    setChat([])
    autoSavedRef.current = undefined
    const wName = invite.hostColor === 'w' ? (role === 'host' ? cleanName : invite.hostName) : (role === 'guest' ? cleanName : 'Friend')
    const bName = invite.hostColor === 'b' ? (role === 'host' ? cleanName : invite.hostName) : (role === 'guest' ? cleanName : 'Friend')
    setStudy(freshStudy(wName, bName, invite.pace))
    setCursor('root')
    setClocks({ w: initialMs, b: initialMs })
    lastTickRef.current = undefined
    setRoom({ invite, role })
  }

  // Auto-join when opened via #friend=... invite link
  useEffect(() => {
    if (!incomingInvite) return
    startRoom(incomingInvite, 'guest')
    onInviteConsumed?.()
  }, [incomingInvite])

  // Auto-save finished online match to Library so both players have it locally
  useEffect(() => {
    if (!result || !room || route.length < 2) return
    const key = `${room.invite.roomId}|${route.length}|${result.code}`
    if (autoSavedRef.current === key) return
    autoSavedRef.current = key
    void onSave(study, myColor).then(() => setSavedNotice('Saved to your library.')).catch(() => {})
  }, [result, room, route.length, study, myColor, onSave])

  // Manage live hybrid transport lifecycle
  useEffect(() => {
    if (!room) return
    const { invite, role } = room
    const initialMs = FRIEND_PACES[invite.pace].initialMs

    function finishMatch(code: '1-0' | '0-1' | '1/2-1/2', reason: string) {
      if (resultRef.current) return
      const nextStudy: Study = {
        ...studyRef.current,
        result: code,
        headers: { ...studyRef.current.headers, Result: code },
      }
      setStudy(nextStudy)
      setResult({ code, reason })
      setDrawIncoming(false)
      setDrawOffered(false)
      playChessSound(sound, 'gameEnd')
    }

    function resetForRematch(nextHostColor: Color) {
      const me = displayNameRef.current.trim() || 'Player'
      const opp = opponentNameRef.current || 'Friend'
      const wName = nextHostColor === 'w' ? (role === 'host' ? me : opp) : (role === 'host' ? opp : me)
      const bName = nextHostColor === 'b' ? (role === 'host' ? me : opp) : (role === 'host' ? opp : me)
      setHostColor(nextHostColor)
      setStudy(freshStudy(wName, bName, invite.pace))
      setCursor('root')
      setViewCursor(undefined)
      setClocks({ w: initialMs, b: initialMs })
      lastTickRef.current = undefined
      setResult(undefined)
      setDrawIncoming(false)
      setDrawOffered(false)
      setRematchIncoming(false)
      setRematchOffered(false)
      setSavedNotice('')
      autoSavedRef.current = undefined
      playChessSound(sound, 'gameStart')
      appendChat({ from: 'system', sender: 'System', text: 'Rematch started — colors swapped!' })
    }

    const transport = new FriendTransport(invite.roomId, role, {
      onTransportChange: (mode) => setTransportMode(mode),
      onMessage: (msg: FriendWireMessage) => {
        if (msg.kind === 'join' && role === 'host') {
          const guestName = msg.name || 'Friend'
          setOpponentName(guestName)
          setConnected(true)
          const me = displayNameRef.current.trim() || 'Player'
          const curHostColor = hostColorRef.current
          setStudy((prev) => ({
            ...prev,
            headers: {
              ...prev.headers,
              White: curHostColor === 'w' ? me : guestName,
              Black: curHostColor === 'b' ? me : guestName,
            },
          }))
          transport.send({
            kind: 'welcome',
            name: me,
            hostColor: curHostColor,
            pace: invite.pace,
            startedAt: Date.now(),
          })
          playChessSound(sound, 'gameStart')
          appendChat({ from: 'system', sender: 'System', text: `${guestName} joined the match!` })
          return
        }

        if (msg.kind === 'welcome' && role === 'guest') {
          const hostDisplay = msg.name || invite.hostName
          setOpponentName(hostDisplay)
          setHostColor(msg.hostColor)
          setConnected(true)
          const me = displayNameRef.current.trim() || 'Player'
          setStudy((prev) => ({
            ...prev,
            headers: {
              ...prev.headers,
              White: msg.hostColor === 'w' ? hostDisplay : me,
              Black: msg.hostColor === 'b' ? hostDisplay : me,
            },
          }))
          playChessSound(sound, 'gameStart')
          appendChat({ from: 'system', sender: 'System', text: `Connected to ${hostDisplay}!` })
          return
        }

        if (msg.kind === 'move') {
          if (resultRef.current) return
          const curStudy = studyRef.current
          const curCursor = cursorRef.current
          const currentPlyCount = pathTo(curStudy, curCursor).length - 1
          if (msg.ply !== currentPlyCount + 1) return
          try {
            const added = addMoves(curStudy, curCursor, [msg.uci])
            const nextNode = added.study.nodes[added.cursor]
            const moverColor = nextNode.color!
            const nextBoard = openPosition(nextNode.fen, nextNode.chess960)
            setStudy(added.study)
            setCursor(added.cursor)
            setViewCursor(undefined)
            setDrawIncoming(false)
            setDrawOffered(false)
            if (initialMs > 0) {
              setClocks((prev) => ({ ...prev, [moverColor]: msg.clockMs }))
              lastTickRef.current = performance.now()
            }
            if (nextBoard.isCheckmate()) {
              finishMatch(moverColor === 'w' ? '1-0' : '0-1', `Checkmate — ${moverColor === 'w' ? 'White' : 'Black'} wins`)
            } else if (nextBoard.isStalemate()) {
              finishMatch('1/2-1/2', 'Draw by stalemate')
            } else if (nextBoard.isInsufficientMaterial()) {
              finishMatch('1/2-1/2', 'Draw by insufficient material')
            } else if (nextBoard.isThreefoldRepetition() || nextBoard.isDrawByFiftyMoves()) {
              finishMatch('1/2-1/2', 'Draw')
            } else if (nextNode.san) {
              moveSound(sound, { san: nextNode.san })
            }
          } catch { /* ignore out-of-sync illegal move */ }
          return
        }

        if (msg.kind === 'chat') {
          appendChat({ from: 'opponent', sender: opponentNameRef.current || 'Friend', text: msg.text.slice(0, 140) })
          return
        }

        if (msg.kind === 'draw-offer') {
          setDrawIncoming(true)
          appendChat({ from: 'system', sender: 'System', text: `${opponentNameRef.current} offered a draw.` })
          return
        }

        if (msg.kind === 'draw-reply') {
          setDrawOffered(false)
          if (msg.accept) finishMatch('1/2-1/2', 'Draw by mutual agreement')
          else appendChat({ from: 'system', sender: 'System', text: `${opponentNameRef.current} declined the draw offer.` })
          return
        }

        if (msg.kind === 'resign') {
          const oppColor: Color = myColorRef.current === 'w' ? 'b' : 'w'
          finishMatch(oppColor === 'w' ? '0-1' : '1-0', `${opponentNameRef.current} resigned`)
          return
        }

        if (msg.kind === 'timeout') {
          finishMatch(msg.loser === 'w' ? '0-1' : '1-0', `${msg.loser === 'w' ? 'White' : 'Black'} flagged on time`)
          return
        }

        if (msg.kind === 'rematch-offer') {
          setRematchIncoming(true)
          appendChat({ from: 'system', sender: 'System', text: `${opponentNameRef.current} wants a rematch!` })
          return
        }

        if (msg.kind === 'rematch-accept') {
          resetForRematch(msg.nextHostColor)
          return
        }

        if (msg.kind === 'leave') {
          appendChat({ from: 'system', sender: 'System', text: `${opponentNameRef.current} left the room.` })
        }
      },
    })
    transportRef.current = transport

    // Guest periodically pings join until host welcomes (handles guest arriving before or after host SSE connects)
    let joinInterval: number | undefined
    if (role === 'guest') {
      const announce = () => {
        if (!transportRef.current || connectedRef.current) return
        transport.send({ kind: 'join', name: displayNameRef.current.trim() || 'Guest' })
      }
      announce()
      joinInterval = window.setInterval(announce, 2200)
    }

    return () => {
      if (joinInterval) window.clearInterval(joinInterval)
      transport.send({ kind: 'leave' })
      transport.close()
      if (transportRef.current === transport) transportRef.current = undefined
    }
  }, [room, sound])

  // Stop guest join retries once connected? Handled cleanly because host welcome is idempotent,
  // and we can skip resending if already connected. Actually let's stop timer via ref if connected!
  // Wait — even better, let's keep clocks ticking cleanly when connected & started:
  useEffect(() => {
    if (!room || !connected || !timed || !started || result) return
    lastTickRef.current = performance.now()
    const timer = window.setInterval(() => {
      const now = performance.now()
      const elapsed = lastTickRef.current ? now - lastTickRef.current : 100
      lastTickRef.current = now
      setClocks((current) => {
        const remaining = Math.max(0, current[turn] - elapsed)
        if (remaining === 0 && !resultRef.current) {
          const winner: '1-0' | '0-1' = turn === 'w' ? '0-1' : '1-0'
          const finalStudy: Study = {
            ...studyRef.current,
            result: winner,
            headers: { ...studyRef.current.headers, Result: winner },
          }
          setStudy(finalStudy)
          setResult({ code: winner, reason: `${turn === 'w' ? 'White' : 'Black'} flagged on time` })
          playChessSound(sound, 'gameEnd')
          if (turn === myColorRef.current) {
            transportRef.current?.send({ kind: 'timeout', loser: turn })
          }
        }
        return { ...current, [turn]: remaining }
      })
    }, 100)
    return () => window.clearInterval(timer)
  }, [room, connected, timed, started, result, turn, sound])

  function handleLocalMove(input: MoveInput) {
    if (!room || !connected || result || turn !== myColor || viewCursor) return
    try {
      const added = addMoves(study, cursor, [input])
      const nextNode = added.study.nodes[added.cursor]
      const uci = added.cursor.slice(added.cursor.lastIndexOf('/') + 1)
      const nextBoard = openPosition(nextNode.fen, nextNode.chess960)
      const ply = pathTo(added.study, added.cursor).length - 1

      let nextClockMs = clocks[myColor]
      if (timed) {
        const elapsed = started && lastTickRef.current ? performance.now() - lastTickRef.current : 0
        nextClockMs = Math.max(0, clocks[myColor] - elapsed) + (started ? activePace.incrementMs : 0)
        setClocks((prev) => ({ ...prev, [myColor]: nextClockMs }))
        lastTickRef.current = performance.now()
      }

      let nextResult: MatchResult | undefined
      if (nextBoard.isCheckmate()) {
        nextResult = { code: myColor === 'w' ? '1-0' : '0-1', reason: `Checkmate — ${myColor === 'w' ? 'White' : 'Black'} wins` }
      } else if (nextBoard.isStalemate()) {
        nextResult = { code: '1/2-1/2', reason: 'Draw by stalemate' }
      } else if (nextBoard.isInsufficientMaterial()) {
        nextResult = { code: '1/2-1/2', reason: 'Draw by insufficient material' }
      } else if (nextBoard.isThreefoldRepetition() || nextBoard.isDrawByFiftyMoves()) {
        nextResult = { code: '1/2-1/2', reason: 'Draw' }
      }

      const finalStudy: Study = nextResult
        ? { ...added.study, result: nextResult.code, headers: { ...added.study.headers, Result: nextResult.code } }
        : added.study

      setStudy(finalStudy)
      setCursor(added.cursor)
      setDrawIncoming(false)
      setDrawOffered(false)
      transportRef.current?.send({ kind: 'move', uci, clockMs: nextClockMs, ply })

      if (nextResult) {
        setResult(nextResult)
        playChessSound(sound, 'gameEnd')
      } else if (nextNode.san) {
        moveSound(sound, { san: nextNode.san })
      }
    } catch { /* ignore illegal moves */ }
  }

  function handleJoinSubmit(event: React.FormEvent) {
    event.preventDefault()
    setJoinError('')
    const raw = joinInput.trim()
    const hashPart = raw.includes('#friend=') ? raw.slice(raw.indexOf('#friend=')) : raw
    const parsed = parseFriendInvite(hashPart)
    if (!parsed) {
      setJoinError('Paste a valid Chess Studio friend invite link (containing #friend=…).')
      return
    }
    startRoom(parsed, 'guest')
    setJoinInput('')
  }

  async function copyInvite() {
    if (!inviteUrl) return
    try {
      await navigator.clipboard.writeText(inviteUrl)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 2000)
    } catch { /* ignore */ }
  }

  function sendChatMessage(text: string) {
    const clean = text.trim().slice(0, 140)
    if (!clean || !connected) return
    transportRef.current?.send({ kind: 'chat', text: clean, at: Date.now() })
    appendChat({ from: 'me', sender: displayName.trim() || 'You', text: clean })
    setChatDraft('')
  }

  function handleResign() {
    if (!room || result) return
    const code: '1-0' | '0-1' = myColor === 'w' ? '0-1' : '1-0'
    setStudy((prev) => ({ ...prev, result: code, headers: { ...prev.headers, Result: code } }))
    setResult({ code, reason: 'You resigned' })
    playChessSound(sound, 'gameEnd')
    transportRef.current?.send({ kind: 'resign' })
  }

  function handleOfferDraw() {
    if (!room || result || drawOffered) return
    setDrawOffered(true)
    transportRef.current?.send({ kind: 'draw-offer' })
    appendChat({ from: 'system', sender: 'System', text: 'You offered a draw.' })
  }

  function handleDrawReply(accept: boolean) {
    setDrawIncoming(false)
    transportRef.current?.send({ kind: 'draw-reply', accept })
    if (accept) {
      setStudy((prev) => ({ ...prev, result: '1/2-1/2', headers: { ...prev.headers, Result: '1/2-1/2' } }))
      setResult({ code: '1/2-1/2', reason: 'Draw by mutual agreement' })
      playChessSound(sound, 'gameEnd')
    }
  }

  function handleOfferRematch() {
    if (!room || !result || rematchOffered) return
    setRematchOffered(true)
    transportRef.current?.send({ kind: 'rematch-offer' })
    appendChat({ from: 'system', sender: 'System', text: 'Rematch invite sent…' })
  }

  function handleAcceptRematch() {
    if (!room) return
    const nextHostColor: Color = hostColor === 'w' ? 'b' : 'w'
    const initialMs = FRIEND_PACES[room.invite.pace].initialMs
    const me = displayName.trim() || 'Player'
    const opp = opponentName || 'Friend'
    const wName = nextHostColor === 'w' ? (room.role === 'host' ? me : opp) : (room.role === 'host' ? opp : me)
    const bName = nextHostColor === 'b' ? (room.role === 'host' ? me : opp) : (room.role === 'host' ? opp : me)
    setHostColor(nextHostColor)
    setStudy(freshStudy(wName, bName, room.invite.pace))
    setCursor('root')
    setViewCursor(undefined)
    setClocks({ w: initialMs, b: initialMs })
    lastTickRef.current = undefined
    setResult(undefined)
    setDrawIncoming(false)
    setDrawOffered(false)
    setRematchIncoming(false)
    setRematchOffered(false)
    setSavedNotice('')
    autoSavedRef.current = undefined
    transportRef.current?.send({ kind: 'rematch-accept', nextHostColor })
    playChessSound(sound, 'gameStart')
    appendChat({ from: 'system', sender: 'System', text: 'Rematch started — colors swapped!' })
  }

  // ==================== LOBBY VIEW ====================
  if (!room) {
    return (
      <div className="friend-lobby-grid">
        <section className="panel friend-lobby-card" aria-label="Create online friend match">
          <div className="friend-card-head">
            <span className="friend-icon-pill"><Link2 size={18} /></span>
            <div>
              <h2>Create an invite link</h2>
              <p>Zero login, zero server lag — share one link, play live with clocks, and get Free Game Review after.</p>
            </div>
          </div>

          <label className="field">
            <span>Your display name</span>
            <input
              type="text"
              maxLength={24}
              value={displayName}
              placeholder="Your name"
              onChange={(event) => {
                setDisplayName(event.target.value)
                saveDisplayName(event.target.value)
              }}
            />
          </label>

          <div className="friend-field-group">
            <span className="friend-field-label">Time control</span>
            <div className="pnp-pace-pills" role="group" aria-label="Online match time control">
              {(Object.keys(FRIEND_PACES) as FriendPaceKey[]).map((key) => (
                <button key={key} type="button" aria-pressed={pace === key} onClick={() => setPace(key)}>
                  {FRIEND_PACES[key].label}
                </button>
              ))}
            </div>
          </div>

          <div className="friend-field-group">
            <span className="friend-field-label">Play as</span>
            <div className="play-side-picker" role="group" aria-label="Host color choice">
              <button type="button" className="play-side-tile" aria-pressed={colorChoice === 'w'} title="Play as White" onClick={() => setColorChoice('w')}>
                <PieceArt color="w" piece="k" />
              </button>
              <button type="button" className="play-side-tile" aria-pressed={colorChoice === 'random'} title="Random color" onClick={() => setColorChoice('random')}>
                <Shuffle size={18} />
              </button>
              <button type="button" className="play-side-tile" aria-pressed={colorChoice === 'b'} title="Play as Black" onClick={() => setColorChoice('b')}>
                <PieceArt color="b" piece="k" />
              </button>
            </div>
          </div>

          <button
            type="button"
            className="button primary friend-create-btn"
            onClick={() => startRoom(createFriendInvite({ pace, colorChoice, hostName: displayName }), 'host')}
          >
            <Link2 size={17} /> Create invite link
          </button>
        </section>

        <section className="panel friend-lobby-card" aria-label="Join friend invite link">
          <div className="friend-card-head">
            <span className="friend-icon-pill secondary"><Wifi size={18} /></span>
            <div>
              <h2>Join a friend’s game</h2>
              <p>Already have an invite link from a friend? Paste it below or just open the URL directly in your browser.</p>
            </div>
          </div>

          <form className="friend-join-form" onSubmit={handleJoinSubmit}>
            <label className="field">
              <span>Friend invite link</span>
              <input
                type="text"
                placeholder="Paste https://…/#friend=…"
                value={joinInput}
                onChange={(event) => setJoinInput(event.target.value)}
              />
            </label>
            {joinError && <p className="form-error" role="alert">{joinError}</p>}
            <button type="submit" className="button secondary" disabled={!joinInput.trim()}>
              Join match
            </button>
          </form>

          <div className="friend-how-it-works">
            <h3>How it works</h3>
            <ul>
              <li>Direct peer-to-peer WebRTC connection with automatic relay fallback behind strict firewalls.</li>
              <li>Live clocks sync automatically after every move.</li>
              <li>When the match finishes, both players get <strong>1-click Free Stockfish 18 Game Review</strong>.</li>
            </ul>
          </div>
        </section>
      </div>
    )
  }

  // ==================== LIVE MATCH VIEW ====================
  const badge = transportBadge(transportMode)
  const meName = displayName.trim() || 'You'
  const topIsMe = topColor === myColor
  const bottomIsMe = bottomColor === myColor
  const myTurnNow = connected && !result && turn === myColor

  return (
    <div className="friend-match-grid">
      <section className="board-workbench friend-board-col" aria-label="Online friend chessboard">
        <FriendSeat
          color={topColor}
          name={topIsMe ? meName : opponentName}
          active={connected && !result && turn === topColor}
          clockMs={clocks[topColor]}
          timed={timed}
          captures={material.captured[topColor]}
          lead={(topColor === 'w' ? 1 : -1) * material.balance}
          isMe={topIsMe}
        />

        <div className="friend-board-wrap">
          <StudyBoard
            id="online-friend"
            label="Online friend chessboard"
            node={displayNode}
            flipped={flipped}
            interactive={myTurnNow && !viewCursor}
            play={handleLocalMove}
          />
          {result && (
            <div className="play-result-overlay" role="dialog" aria-label="Online match result">
              <div className="play-result-card">
                <span className="play-result-trophy" data-win={
                  (result.code === '1-0' && myColor === 'w') || (result.code === '0-1' && myColor === 'b')
                }><Trophy size={26} /></span>
                <h3>{result.reason}</h3>
                <p className="play-result-score">{result.code}</p>
                <div className="play-result-actions">
                  <button type="button" className="button primary" disabled={route.length < 2} onClick={() => onReview(study, myColor)}>
                    <ChartNoAxesColumnIncreasing size={17} /> Free Game Review
                  </button>
                  <div className="play-result-secondary">
                    {rematchIncoming ? (
                      <button type="button" className="button primary" onClick={handleAcceptRematch}>
                        <RotateCcw size={15} /> Accept rematch
                      </button>
                    ) : (
                      <button type="button" className="button secondary" disabled={rematchOffered} onClick={handleOfferRematch}>
                        <RotateCcw size={15} /> {rematchOffered ? 'Rematch sent…' : 'Rematch'}
                      </button>
                    )}
                    <button type="button" className="button secondary" onClick={() => setRoom(undefined)}>
                      New room
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        <FriendSeat
          color={bottomColor}
          name={bottomIsMe ? meName : opponentName}
          active={connected && !result && turn === bottomColor}
          clockMs={clocks[bottomColor]}
          timed={timed}
          captures={material.captured[bottomColor]}
          lead={(bottomColor === 'w' ? 1 : -1) * material.balance}
          isMe={bottomIsMe}
        />
      </section>

      <aside className="friend-side-col" aria-label="Online match controls">
        {/* Connection & Invite Link Banner */}
        <section className="panel friend-status-panel">
          <div className="friend-status-head">
            <span className="friend-conn-pill" data-tone={connected ? badge.tone : 'wait'}>
              <Wifi size={14} /> {connected ? badge.label : 'Waiting for friend…'}
            </span>
            <span className="friend-pace-badge">{activePace.label}</span>
          </div>

          {!connected && room.role === 'host' && (
            <div className="friend-invite-box">
              <p>Send this invite link to your friend. The game starts the moment they open it:</p>
              <div className="friend-invite-url-row">
                <input type="text" readOnly value={inviteUrl} aria-label="Shareable invite link" onFocus={(e) => e.currentTarget.select()} />
                <button type="button" className="button primary" onClick={() => void copyInvite()}>
                  {copied ? <Check size={15} /> : <Copy size={15} />} {copied ? 'Copied!' : 'Copy link'}
                </button>
              </div>
              <a className="friend-test-tab-link" href={inviteUrl} target="_blank" rel="noopener noreferrer">
                <ExternalLink size={13} /> Open invite in new tab (test solo)
              </a>
            </div>
          )}

          {!connected && room.role === 'guest' && (
            <p className="field-hint" role="status">Connecting to {room.invite.hostName}’s room…</p>
          )}

          {connected && !result && (
            <div className="friend-turn-banner" data-mine={myTurnNow} role="status">
              <span className={`play-player-dot ${turn}`} aria-hidden="true" />
              <strong>{myTurnNow ? 'Your turn' : `${opponentName}’s turn`}</strong>
              {viewCursor && (
                <button type="button" className="text-button" onClick={() => setViewCursor(undefined)}>
                  Back to live
                </button>
              )}
            </div>
          )}

          {drawIncoming && !result && (
            <div className="friend-offer-banner" role="alert">
              <span>{opponentName} offered a draw.</span>
              <div>
                <button type="button" className="button primary" onClick={() => handleDrawReply(true)}>Accept</button>
                <button type="button" className="button quiet" onClick={() => handleDrawReply(false)}><X size={14} /> Decline</button>
              </div>
            </div>
          )}

          {rematchIncoming && result && (
            <div className="friend-offer-banner" role="alert">
              <span>{opponentName} wants a rematch!</span>
              <button type="button" className="button primary" onClick={handleAcceptRematch}>Accept</button>
            </div>
          )}

          <div className="friend-action-bar">
            <button type="button" className="button quiet" onClick={() => setFlippedOverride((f) => !f)}>
              <ArrowDownUp size={15} /> Flip
            </button>
            {connected && !result && (
              <>
                <button type="button" className="button secondary" disabled={!started || drawOffered} onClick={handleOfferDraw}>
                  <Handshake size={15} /> {drawOffered ? 'Draw sent' : 'Offer draw'}
                </button>
                <button type="button" className="button quiet" disabled={!started} onClick={handleResign}>
                  <Flag size={15} /> Resign
                </button>
              </>
            )}
            {result && (
              <>
                <button type="button" className="button primary" disabled={route.length < 2} onClick={() => onReview(study, myColor)}>
                  <ChartNoAxesColumnIncreasing size={15} /> Free Game Review
                </button>
                <button type="button" className="button secondary" disabled={route.length < 2} onClick={() => void onSave(study, myColor).then(() => setSavedNotice('Saved to your library.'))}>
                  <BookmarkPlus size={15} /> Save
                </button>
              </>
            )}
            <button type="button" className="button quiet" onClick={() => setRoom(undefined)}>Leave</button>
          </div>
          {savedNotice && <p className="field-hint" role="status">{savedNotice}</p>}
        </section>

        {/* Move List */}
        <MoveList
          study={study}
          cursor={displayNode.id}
          onSelect={(id) => setViewCursor(id === cursor ? undefined : id)}
          onExample={() => {}}
        />

        {/* Quick Live Chat */}
        <section className="panel friend-chat-panel" aria-label="Match chat">
          <div className="friend-chat-head">
            <MessageSquare size={15} aria-hidden="true" />
            <strong>Match chat</strong>
          </div>
          <div className="friend-chat-log">
            {chat.length === 0 ? (
              <p className="friend-chat-empty">Say hi or tap a quick message below.</p>
            ) : chat.map((entry) => (
              <p key={entry.id} className={`friend-chat-msg is-${entry.from}`}>
                {entry.from !== 'system' && <strong>{entry.sender}: </strong>}
                <span>{entry.text}</span>
              </p>
            ))}
          </div>
          <div className="friend-quick-emotes">
            {QUICK_EMOTES.map((emote) => (
              <button key={emote} type="button" disabled={!connected} onClick={() => sendChatMessage(emote)}>{emote}</button>
            ))}
          </div>
          <form className="friend-chat-form" onSubmit={(event) => { event.preventDefault(); sendChatMessage(chatDraft) }}>
            <input
              type="text"
              maxLength={140}
              placeholder={connected ? 'Type a message…' : 'Chat unlocks when connected'}
              value={chatDraft}
              disabled={!connected}
              onChange={(event) => setChatDraft(event.target.value)}
            />
            <button type="submit" className="icon-button" aria-label="Send message" disabled={!connected || !chatDraft.trim()}>
              <Send size={16} />
            </button>
          </form>
        </section>
      </aside>
    </div>
  )
}
