const pieceWord: Record<string, string> = {
  K: 'King',
  Q: 'Queen',
  R: 'Rook',
  B: 'Bishop',
  N: 'Knight',
}

export function isCoachVoiceSupported(): boolean {
  return typeof window !== 'undefined' && 'speechSynthesis' in window && typeof SpeechSynthesisUtterance !== 'undefined'
}

export function formatChessSpeech(text: string): string {
  return text
    .replace(/\bO-O-O([+#])?/g, (_, suffix) => `castles queenside${suffix === '#' ? ' checkmate' : suffix === '+' ? ' check' : ''}`)
    .replace(/\bO-O([+#])?/g, (_, suffix) => `castles kingside${suffix === '#' ? ' checkmate' : suffix === '+' ? ' check' : ''}`)
    .replace(/\b([KQRBN])([a-h1-8])?(x)?([a-h])([1-8])(=([QRBN]))?([+#])?/g, (_, piece: string, disambig: string | undefined, capture: string | undefined, file: string, rank: string, _promo: string | undefined, promoPiece: string | undefined, suffix: string | undefined) => {
      const parts = [pieceWord[piece]]
      if (disambig) parts.push(disambig)
      parts.push(capture ? 'takes' : 'to')
      parts.push(`${file}${rank}`)
      if (promoPiece) parts.push(`promotes to ${pieceWord[promoPiece]}`)
      if (suffix === '#') parts.push('checkmate')
      else if (suffix === '+') parts.push('check')
      return parts.join(' ')
    })
    .replace(/\b([a-h])x([a-h])([1-8])(=([QRBN]))?([+#])?/g, (_, fromFile: string, toFile: string, rank: string, _promo: string | undefined, promoPiece: string | undefined, suffix: string | undefined) => {
      const parts = [fromFile, 'takes', `${toFile}${rank}`]
      if (promoPiece) parts.push(`promotes to ${pieceWord[promoPiece]}`)
      if (suffix === '#') parts.push('checkmate')
      else if (suffix === '+') parts.push('check')
      return parts.join(' ')
    })
    .replace(/\b([a-h])([1-8])=([QRBN])([+#])?/g, (_, file: string, rank: string, promoPiece: string, suffix: string | undefined) => {
      const tail = suffix === '#' ? ' checkmate' : suffix === '+' ? ' check' : ''
      return `${file}${rank} promotes to ${pieceWord[promoPiece]}${tail}`
    })
}

export function stopCoachVoice() {
  if (!isCoachVoiceSupported()) return
  try {
    window.speechSynthesis.cancel()
  } catch { /* ignore */ }
}

export function speakCoachText(text: string) {
  if (!isCoachVoiceSupported() || !text.trim()) return
  try {
    window.speechSynthesis.cancel()
    const utterance = new SpeechSynthesisUtterance(formatChessSpeech(text))
    utterance.rate = 1.03
    utterance.pitch = 1.0
    window.speechSynthesis.speak(utterance)
  } catch { /* ignore */ }
}
