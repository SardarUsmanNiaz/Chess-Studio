import type { MoveInput } from './study'
import { openPosition } from './chess960'

const SPOKEN_NUMBERS: Record<string, string> = {
  one: '1', won: '1', two: '2', to: '2', too: '2', three: '3', tree: '3',
  four: '4', for: '4', five: '5', six: '6', seven: '7', eight: '8', ate: '8',
}

const SPOKEN_FILES: Record<string, string> = {
  alpha: 'a', eh: 'a', aye: 'a', bravo: 'b', bee: 'b', be: 'b',
  charlie: 'c', see: 'c', sea: 'c', delta: 'd', dee: 'd',
  echo: 'e', foxtrot: 'f', eff: 'f', golf: 'g', gee: 'g', hotel: 'h', aitch: 'h',
}

const SPOKEN_PIECES: Record<string, string> = {
  king: 'K', queen: 'Q', rook: 'R', castle: 'R', bishop: 'B',
  knight: 'N', night: 'N', horse: 'N', pawn: '',
}

/**
 * Parses a spoken chess move transcript (e.g. "knight f3", "castles kingside",
 * "bishop takes c6", "e4", "e8 queen") into a legal chess.js MoveInput for `fen`.
 */
export function parseSpokenMove(
  transcript: string,
  fen: string,
  chess960 = false,
): { move: MoveInput; san: string } | undefined {
  const raw = transcript.toLowerCase().replace(/[^a-z0-9\s-]/g, ' ').replace(/\s+/g, ' ').trim()
  if (!raw) return undefined

  const board = openPosition(fen, chess960)
  const turn = board.turn()
  const legal = board.board().flat().flatMap((cell) =>
    cell && cell.color === turn ? board.moves({ square: cell.square, verbose: true }) : [],
  )
  if (!legal.length) return undefined

  // 1. Castling phrases
  if (/(castle|castles|castling).*(queen|long|o o o|0 0 0)|(queen|long)\s*side\s*castle/.test(raw)) {
    const m = legal.find((item) => item.san.startsWith('O-O-O'))
    if (m) return { move: { from: m.from, to: m.to }, san: m.san }
  }
  if (/(castle|castles|castling)/.test(raw)) {
    const m = legal.find((item) => item.san === 'O-O' || item.san === 'O-O+' || item.san === 'O-O#')
    if (m) return { move: { from: m.from, to: m.to }, san: m.san }
  }

  // 2. Tokenize and normalize spoken words
  const tokens = raw.split(' ')
  let pieceLetter = ''
  let wantsCapture = false
  let promotion: 'q' | 'r' | 'b' | 'n' | undefined
  const squares: string[] = []
  let disambigFile: string | undefined

  for (let i = 0; i < tokens.length; i++) {
    const tok = tokens[i]
    if (tok === 'takes' || tok === 'captures' || tok === 'capture' || tok === 'x') {
      wantsCapture = true
      continue
    }
    if (tok === 'promotes' || tok === 'promote' || tok === 'equals') continue
    if (tok === 'check' || tok === 'checkmate' || tok === 'mate' || tok === 'move' || tok === 'play') continue

    // Direct square like "e4", "f3", "c6"
    if (/^[a-h][1-8]$/.test(tok)) {
      squares.push(tok)
      continue
    }

    // Promotion piece spoken AFTER a target square
    if (squares.length > 0 && (tok === 'queen' || tok === 'rook' || tok === 'bishop' || tok === 'knight' || tok === 'night')) {
      promotion = tok === 'queen' ? 'q' : tok === 'rook' ? 'r' : tok === 'bishop' ? 'b' : 'n'
      continue
    }

    // Piece name before target square
    if (!pieceLetter && tok in SPOKEN_PIECES) {
      pieceLetter = SPOKEN_PIECES[tok]
      continue
    }

    // Split square like "e 4" or "echo four"
    const fileChar = /^[a-h]$/.test(tok) ? tok : SPOKEN_FILES[tok]
    if (fileChar) {
      const next = tokens[i + 1]
      const rankChar = next && (/^[1-8]$/.test(next) ? next : SPOKEN_NUMBERS[next])
      if (rankChar) {
        squares.push(`${fileChar}${rankChar}`)
        i++
        continue
      }
      if (!disambigFile) disambigFile = fileChar
    }
  }

  // Direct from-to coordinate pair (e.g. "e2 to e4" -> ["e2", "e4"])
  if (squares.length >= 2) {
    const from = squares[0]
    const to = squares[squares.length - 1]
    const match = legal.find((m) => m.from === from && m.to === to && (!promotion || m.promotion === promotion))
    if (match) {
      return {
        move: { from: match.from, to: match.to, ...(match.promotion ? { promotion: promotion ?? 'q' } : {}) },
        san: match.san,
      }
    }
  }

  // Destination square + optional piece + optional disambiguation
  const targetSq = squares.at(-1)
  if (targetSq) {
    const wantedPiece = pieceLetter ? pieceLetter.toLowerCase() : 'p'
    let candidates = legal.filter((m) => m.to === targetSq && m.piece === wantedPiece)
    if (!candidates.length && !pieceLetter) {
      candidates = legal.filter((m) => m.to === targetSq)
    }
    if (disambigFile && candidates.length > 1) {
      const narrowed = candidates.filter((m) => m.from[0] === disambigFile)
      if (narrowed.length) candidates = narrowed
    }
    if (wantsCapture && candidates.length > 1) {
      const cap = candidates.filter((m) => Boolean(m.captured))
      if (cap.length) candidates = cap
    }
    if (promotion) {
      const promo = candidates.filter((m) => m.promotion === promotion)
      if (promo.length) candidates = promo
    }
    const chosen = candidates[0]
    if (chosen) {
      return {
        move: { from: chosen.from, to: chosen.to, ...(chosen.promotion ? { promotion: promotion ?? 'q' } : {}) },
        san: chosen.san,
      }
    }
  }

  // Fallback: direct SAN match against cleaned transcript
  const compact = raw.replace(/\s+/g, '')
  const direct = legal.find((m) => m.san.replace(/[+#]/g, '').toLowerCase() === compact)
  if (direct) {
    return {
      move: { from: direct.from, to: direct.to, ...(direct.promotion ? { promotion: direct.promotion } : {}) },
      san: direct.san,
    }
  }

  return undefined
}

export function isVoiceInputSupported(): boolean {
  if (typeof window === 'undefined') return false
  const win = window as unknown as { SpeechRecognition?: unknown; webkitSpeechRecognition?: unknown }
  return Boolean(win.SpeechRecognition || win.webkitSpeechRecognition)
}

export function startVoiceListener(
  onTranscript: (text: string) => void,
  onState?: (listening: boolean, error?: string) => void,
): () => void {
  const win = window as unknown as {
    SpeechRecognition?: new () => {
      continuous: boolean
      interimResults: boolean
      lang: string
      onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null
      onerror: ((e: { error?: string }) => void) | null
      onend: (() => void) | null
      start: () => void
      stop: () => void
    }
    webkitSpeechRecognition?: new () => {
      continuous: boolean
      interimResults: boolean
      lang: string
      onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null
      onerror: ((e: { error?: string }) => void) | null
      onend: (() => void) | null
      start: () => void
      stop: () => void
    }
  }
  const Ctor = win.SpeechRecognition || win.webkitSpeechRecognition
  if (!Ctor) {
    onState?.(false, 'Voice recognition is not supported in this browser.')
    return () => {}
  }
  const recognition = new Ctor()
  recognition.continuous = false
  recognition.interimResults = false
  recognition.lang = 'en-US'
  recognition.onresult = (event) => {
    const last = event.results[event.results.length - 1]
    const text = last?.[0]?.transcript?.trim()
    if (text) onTranscript(text)
  }
  recognition.onerror = (event) => {
    onState?.(false, event.error === 'not-allowed' ? 'Microphone permission denied.' : `Voice error: ${event.error ?? 'unknown'}`)
  }
  recognition.onend = () => onState?.(false)
  try {
    recognition.start()
    onState?.(true)
  } catch {
    onState?.(false, 'Could not start microphone listener.')
  }
  return () => {
    try { recognition.stop() } catch { /* ignore */ }
  }
}
