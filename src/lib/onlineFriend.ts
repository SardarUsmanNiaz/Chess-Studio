import type { Color } from 'chess.js'

export const FRIEND_HASH_PREFIX = '#friend='

export type FriendPaceKey = 'untimed' | '1+0' | '3+0' | '3+2' | '5+0' | '5+3' | '10+0' | '15+10'

export const FRIEND_PACES: Record<FriendPaceKey, { label: string; short: string; initialMs: number; incrementMs: number }> = {
  untimed: { label: 'Untimed', short: '∞', initialMs: 0, incrementMs: 0 },
  '1+0': { label: '1 min', short: '1+0', initialMs: 60_000, incrementMs: 0 },
  '3+0': { label: '3 min', short: '3+0', initialMs: 180_000, incrementMs: 0 },
  '3+2': { label: '3 | 2', short: '3+2', initialMs: 180_000, incrementMs: 2_000 },
  '5+0': { label: '5 min', short: '5+0', initialMs: 300_000, incrementMs: 0 },
  '5+3': { label: '5 | 3', short: '5+3', initialMs: 300_000, incrementMs: 3_000 },
  '10+0': { label: '10 min', short: '10+0', initialMs: 600_000, incrementMs: 0 },
  '15+10': { label: '15 | 10', short: '15+10', initialMs: 900_000, incrementMs: 10_000 },
}

export type FriendInvite = {
  roomId: string
  pace: FriendPaceKey
  hostColor: Color
  hostName: string
}

export type TransportMode = 'connecting' | 'local' | 'webrtc' | 'relay'

export type FriendWireMessage =
  | { id: string; sender: string; kind: 'join'; name: string }
  | { id: string; sender: string; kind: 'welcome'; name: string; hostColor: Color; pace: FriendPaceKey; startedAt: number }
  | { id: string; sender: string; kind: 'move'; uci: string; clockMs: number; ply: number }
  | { id: string; sender: string; kind: 'chat'; text: string; at: number }
  | { id: string; sender: string; kind: 'draw-offer' }
  | { id: string; sender: string; kind: 'draw-reply'; accept: boolean }
  | { id: string; sender: string; kind: 'resign' }
  | { id: string; sender: string; kind: 'timeout'; loser: Color }
  | { id: string; sender: string; kind: 'rematch-offer' }
  | { id: string; sender: string; kind: 'rematch-accept'; nextHostColor: Color }
  | { id: string; sender: string; kind: 'leave' }
  | { id: string; sender: string; kind: 'rtc-offer'; sdp: string }
  | { id: string; sender: string; kind: 'rtc-answer'; sdp: string }

export type FriendWirePayload =
  | { kind: 'join'; name: string }
  | { kind: 'welcome'; name: string; hostColor: Color; pace: FriendPaceKey; startedAt: number }
  | { kind: 'move'; uci: string; clockMs: number; ply: number }
  | { kind: 'chat'; text: string; at: number }
  | { kind: 'draw-offer' }
  | { kind: 'draw-reply'; accept: boolean }
  | { kind: 'resign' }
  | { kind: 'timeout'; loser: Color }
  | { kind: 'rematch-offer' }
  | { kind: 'rematch-accept'; nextHostColor: Color }
  | { kind: 'leave' }

const ROOM_ALPHABET = 'abcdefghjkmnpqrstuvwxyz23456789'

export function generateRoomId(length = 10): string {
  const bytes = new Uint8Array(length)
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(bytes)
  } else {
    for (let i = 0; i < length; i++) bytes[i] = Math.floor(Math.random() * 256)
  }
  let id = ''
  for (const b of bytes) id += ROOM_ALPHABET[b % ROOM_ALPHABET.length]
  return id
}

function encodeName(name: string): string {
  const clean = (name.trim() || 'Player').slice(0, 24)
  const bytes = new TextEncoder().encode(clean)
  let binary = ''
  for (const b of bytes) binary += String.fromCharCode(b)
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '')
}

function decodeName(token: string): string {
  try {
    const normalized = token.replace(/-/g, '+').replace(/_/g, '/')
    const padded = normalized + '='.repeat((4 - (normalized.length % 4)) % 4)
    const binary = atob(padded)
    const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0))
    return new TextDecoder().decode(bytes).trim().slice(0, 24) || 'Friend'
  } catch {
    return 'Friend'
  }
}

export function createFriendInvite(options: {
  pace: FriendPaceKey
  colorChoice: Color | 'random'
  hostName: string
  roomId?: string
}): FriendInvite {
  const hostColor: Color = options.colorChoice === 'random'
    ? (Math.random() < 0.5 ? 'w' : 'b')
    : options.colorChoice
  return {
    roomId: options.roomId ?? generateRoomId(10),
    pace: options.pace,
    hostColor,
    hostName: (options.hostName.trim() || 'Player').slice(0, 24),
  }
}

export function encodeFriendInvite(invite: FriendInvite): string {
  return `${FRIEND_HASH_PREFIX}${invite.roomId}.${invite.pace}.${invite.hostColor}.${encodeName(invite.hostName)}`
}

export function buildFriendInviteUrl(invite: FriendInvite, baseHref?: string): string {
  const base = (baseHref ?? window.location.href).split('#')[0]
  return `${base}${encodeFriendInvite(invite)}`
}

export function parseFriendInvite(hashOrToken: string): FriendInvite | undefined {
  const raw = hashOrToken.startsWith(FRIEND_HASH_PREFIX)
    ? hashOrToken.slice(FRIEND_HASH_PREFIX.length)
    : hashOrToken
  const parts = raw.trim().split('.')
  if (parts.length < 3 || parts.length > 4) return undefined
  const [roomId, paceRaw, colorRaw, nameToken] = parts
  if (!/^[a-z0-9_-]{6,32}$/i.test(roomId)) return undefined
  if (!Object.hasOwn(FRIEND_PACES, paceRaw)) return undefined
  if (colorRaw !== 'w' && colorRaw !== 'b') return undefined
  return {
    roomId,
    pace: paceRaw as FriendPaceKey,
    hostColor: colorRaw,
    hostName: nameToken ? decodeName(nameToken) : 'Host',
  }
}

const STUN_SERVERS: RTCIceServer[] = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
]

function waitForIceGathering(pc: RTCPeerConnection, timeoutMs = 2400): Promise<void> {
  if (pc.iceGatheringState === 'complete') return Promise.resolve()
  return new Promise((resolve) => {
    const timer = window.setTimeout(() => {
      pc.removeEventListener('icegatheringstatechange', onState)
      resolve()
    }, timeoutMs)
    function onState() {
      if (pc.iceGatheringState === 'complete') {
        window.clearTimeout(timer)
        pc.removeEventListener('icegatheringstatechange', onState)
        resolve()
      }
    }
    pc.addEventListener('icegatheringstatechange', onState)
  })
}

const RELAY_ORIGIN = 'https://ntfy.sh'

export type FriendTransportHandlers = {
  onMessage: (message: FriendWireMessage) => void
  onTransportChange: (mode: TransportMode) => void
}

/**
 * Zero-backend hybrid multiplayer transport:
 * 1) Instant BroadcastChannel for tabs on the same device/browser (zero network, instant E2E)
 * 2) Native WebRTC RTCDataChannel signaled over public HTTPS pub/sub (ntfy.sh, credentials: 'omit')
 * 3) Automatic HTTPS pub/sub relay fallback if strict symmetric NAT prevents direct P2P
 */
export class FriendTransport {
  readonly senderId = `${Date.now().toString(36)}-${generateRoomId(6)}`
  private readonly roomId: string
  private readonly role: 'host' | 'guest'
  private readonly handlers: FriendTransportHandlers
  private readonly topicUrl: string
  private readonly seenIds = new Set<string>()
  private bc?: BroadcastChannel
  private pc?: RTCPeerConnection
  private dc?: RTCDataChannel
  private relayAbort?: AbortController
  private mode: TransportMode = 'connecting'
  private closed = false
  private rtcStarted = false

  constructor(roomId: string, role: 'host' | 'guest', handlers: FriendTransportHandlers) {
    this.roomId = roomId
    this.role = role
    this.handlers = handlers
    this.topicUrl = `${RELAY_ORIGIN}/chess-studio-v1-${roomId}`
    this.startBroadcastChannel()
    this.startRelayStream()
  }

  private setMode(next: TransportMode) {
    if (this.closed || this.mode === next) return
    // Prefer local or webrtc over relay once established
    if (this.mode === 'webrtc' && next === 'relay') return
    if (this.mode === 'local' && next === 'relay') return
    this.mode = next
    this.handlers.onTransportChange(next)
  }

  private startBroadcastChannel() {
    if (typeof BroadcastChannel === 'undefined') return
    try {
      const bc = new BroadcastChannel(`chess-studio-friend:${this.roomId}`)
      bc.onmessage = (event) => {
        const msg = event.data as FriendWireMessage | undefined
        if (!msg || typeof msg !== 'object' || msg.sender === this.senderId) return
        this.setMode('local')
        this.handleIncoming(msg, 'local')
      }
      this.bc = bc
    } catch { /* BroadcastChannel unavailable */ }
  }

  private startRelayStream() {
    if (typeof fetch === 'undefined' || typeof AbortController === 'undefined') return
    const controller = new AbortController()
    this.relayAbort = controller

    const run = async () => {
      try {
        const response = await fetch(`${this.topicUrl}/json`, {
          signal: controller.signal,
          credentials: 'omit',
          headers: { Accept: 'application/x-ndjson' },
        })
        if (!response.ok || !response.body) return
        const reader = response.body.pipeThrough(new TextDecoderStream()).getReader()
        let buffer = ''
        while (!this.closed) {
          const { done, value } = await reader.read()
          if (done) break
          buffer += value
          const lines = buffer.split('\n')
          buffer = lines.pop() ?? ''
          for (const line of lines) {
            if (!line.trim()) continue
            try {
              const envelope = JSON.parse(line) as { event?: string; message?: string }
              if (envelope.event !== 'message' || typeof envelope.message !== 'string') continue
              const msg = JSON.parse(envelope.message) as FriendWireMessage
              if (!msg || msg.sender === this.senderId) continue
              this.setMode('relay')
              this.handleIncoming(msg, 'relay')
            } catch { /* ignore non-protocol relay packets */ }
          }
        }
      } catch {
        // Relay offline or aborted — BroadcastChannel or WebRTC may still be active
      }
    }
    void run()
  }

  private publishRelay(msg: FriendWireMessage) {
    if (this.closed || typeof fetch === 'undefined') return
    void fetch(this.topicUrl, {
      method: 'POST',
      credentials: 'omit',
      body: JSON.stringify(msg),
    }).catch(() => {})
  }

  private handleIncoming(msg: FriendWireMessage, via: 'local' | 'relay' | 'webrtc') {
    if (this.closed || !msg.id || this.seenIds.has(msg.id)) return
    this.seenIds.add(msg.id)
    if (this.seenIds.size > 500) {
      const oldest = this.seenIds.values().next().value
      if (oldest) this.seenIds.delete(oldest)
    }

    // Negotiate direct WebRTC DataChannel when communicating over internet relay
    if (via === 'relay' && typeof RTCPeerConnection !== 'undefined') {
      if (msg.kind === 'join' && this.role === 'host' && !this.rtcStarted) {
        void this.initiateWebRtcOffer()
      } else if (msg.kind === 'rtc-offer' && this.role === 'guest') {
        void this.acceptWebRtcOffer(msg.sdp)
        return
      } else if (msg.kind === 'rtc-answer' && this.role === 'host') {
        void this.completeWebRtcAnswer(msg.sdp)
        return
      }
    }

    if (msg.kind === 'rtc-offer' || msg.kind === 'rtc-answer') return
    this.handlers.onMessage(msg)
  }

  private wireDataChannel(dc: RTCDataChannel) {
    this.dc = dc
    dc.onopen = () => {
      this.setMode('webrtc')
      // Once P2P DataChannel is live, close the SSE relay stream to save bandwidth
      this.relayAbort?.abort()
      this.relayAbort = undefined
    }
    dc.onmessage = (event) => {
      try {
        const msg = JSON.parse(String(event.data)) as FriendWireMessage
        if (!msg || msg.sender === this.senderId) return
        this.handleIncoming(msg, 'webrtc')
      } catch { /* ignore malformed packets */ }
    }
  }

  private async initiateWebRtcOffer() {
    if (this.closed || this.rtcStarted) return
    this.rtcStarted = true
    try {
      const pc = new RTCPeerConnection({ iceServers: STUN_SERVERS })
      this.pc = pc
      this.wireDataChannel(pc.createDataChannel('chess-studio', { ordered: true }))
      const offer = await pc.createOffer()
      await pc.setLocalDescription(offer)
      await waitForIceGathering(pc)
      const sdp = pc.localDescription?.sdp
      if (sdp && !this.closed) {
        this.publishRelay({ id: generateRoomId(12), sender: this.senderId, kind: 'rtc-offer', sdp })
      }
    } catch { /* fall back to relay seamlessly */ }
  }

  private async acceptWebRtcOffer(offerSdp: string) {
    if (this.closed || this.rtcStarted) return
    this.rtcStarted = true
    try {
      const pc = new RTCPeerConnection({ iceServers: STUN_SERVERS })
      this.pc = pc
      pc.ondatachannel = (event) => this.wireDataChannel(event.channel)
      await pc.setRemoteDescription({ type: 'offer', sdp: offerSdp })
      const answer = await pc.createAnswer()
      await pc.setLocalDescription(answer)
      await waitForIceGathering(pc)
      const sdp = pc.localDescription?.sdp
      if (sdp && !this.closed) {
        this.publishRelay({ id: generateRoomId(12), sender: this.senderId, kind: 'rtc-answer', sdp })
      }
    } catch { /* fall back to relay seamlessly */ }
  }

  private async completeWebRtcAnswer(answerSdp: string) {
    if (this.closed || !this.pc) return
    try {
      if (this.pc.signalingState === 'have-local-offer') {
        await this.pc.setRemoteDescription({ type: 'answer', sdp: answerSdp })
      }
    } catch { /* ignore duplicate answers */ }
  }

  send(payload: FriendWirePayload) {
    if (this.closed) return
    const msg = { ...payload, id: generateRoomId(12), sender: this.senderId } as FriendWireMessage
    this.seenIds.add(msg.id)

    if (this.dc?.readyState === 'open') {
      try {
        this.dc.send(JSON.stringify(msg))
        return
      } catch { /* fall through to backup transports */ }
    }
    if (this.bc) {
      try { this.bc.postMessage(msg) } catch { /* ignore */ }
    }
    if (this.mode !== 'local') {
      this.publishRelay(msg)
    }
  }

  close() {
    if (this.closed) return
    this.closed = true
    try { this.dc?.close() } catch { /* ignore */ }
    try { this.pc?.close() } catch { /* ignore */ }
    try { this.bc?.close() } catch { /* ignore */ }
    this.relayAbort?.abort()
  }
}
