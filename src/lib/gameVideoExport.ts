import type { Color, PieceSymbol } from 'chess.js'
import { openPosition } from './chess960'
import type { ReviewReport } from './review'
import { continuation, type Study, type StudyNode } from './study'
import { scoreLabel, type Score } from '../engine/uci'
import { winPercent } from './review'

const UNICODE_PIECES: Record<`${Color}${PieceSymbol}`, string> = {
  wk: '♔', wq: '♕', wr: '♖', wb: '♗', wn: '♘', wp: '♙',
  bk: '♚', bq: '♛', br: '♜', bb: '♝', bn: '♞', bp: '♟',
}

const GRADE_COLORS: Record<string, { bg: string; fg: string; glyph: string }> = {
  Brilliant: { bg: '#26c2a3', fg: '#072a24', glyph: '!!' },
  Great: { bg: '#5c8bb0', fg: '#ffffff', glyph: '!' },
  Book: { bg: '#a88865', fg: '#ffffff', glyph: 'B' },
  Best: { bg: '#81b64c', fg: '#ffffff', glyph: '★' },
  Inaccuracy: { bg: '#f0c15c', fg: '#2b2208', glyph: '?!' },
  Mistake: { bg: '#e58f2a', fg: '#ffffff', glyph: '?' },
  Miss: { bg: '#c06c84', fg: '#ffffff', glyph: '×' },
  Blunder: { bg: '#ca3431', fg: '#ffffff', glyph: '??' },
}

function drawFrame(
  ctx: CanvasRenderingContext2D,
  node: StudyNode,
  headers: Study['headers'],
  flipped: boolean,
  score?: Score,
  grade?: string,
) {
  const W = ctx.canvas.width
  const H = ctx.canvas.height
  const pad = 28
  const evalW = score ? 24 : 0
  const evalGap = score ? 12 : 0
  const headerH = 54
  const footerH = 60
  const boardSize = Math.min(W - pad * 2 - evalW - evalGap, H - headerH - footerH - pad)
  const sq = boardSize / 8
  const bx = Math.round((W - (boardSize + evalW + evalGap)) / 2) + evalW + evalGap
  const by = headerH

  // Background
  ctx.fillStyle = '#15382a'
  ctx.fillRect(0, 0, W, H)

  // Header text
  const whiteName = headers.White && headers.White !== '?' ? headers.White : 'White'
  const blackName = headers.Black && headers.Black !== '?' ? headers.Black : 'Black'
  ctx.fillStyle = '#f5f1e6'
  ctx.font = '700 20px Georgia, serif'
  ctx.textAlign = 'left'
  ctx.textBaseline = 'middle'
  ctx.fillText(`${whiteName} vs ${blackName}`, pad, headerH / 2)
  ctx.fillStyle = '#b9c8bf'
  ctx.font = '600 14px system-ui, sans-serif'
  ctx.textAlign = 'right'
  ctx.fillText('Chess Studio', W - pad, headerH / 2)

  // Eval bar
  if (score) {
    const ex = bx - evalGap - evalW
    const whitePct = winPercent(score, 'w') / 100
    const whiteH = Math.round(boardSize * whitePct)
    ctx.fillStyle = '#1f2622'
    ctx.fillRect(ex, by, evalW, boardSize)
    ctx.fillStyle = '#f4efe2'
    if (flipped) ctx.fillRect(ex, by, evalW, whiteH)
    else ctx.fillRect(ex, by + (boardSize - whiteH), evalW, whiteH)
    ctx.strokeStyle = 'rgba(255,255,255,0.22)'
    ctx.strokeRect(ex, by, evalW, boardSize)
  }

  // Board squares
  const chess = openPosition(node.fen, node.chess960)
  const board = chess.board()
  const files = 'abcdefgh'
  for (let r = 0; r < 8; r++) {
    for (let f = 0; f < 8; f++) {
      const dr = flipped ? 7 - r : r
      const df = flipped ? 7 - f : f
      const x = bx + df * sq
      const y = by + dr * sq
      const isLight = (r + f) % 2 === 0
      const squareName = `${files[f]}${8 - r}`
      ctx.fillStyle = isLight ? '#ece7d5' : '#5f8563'
      ctx.fillRect(x, y, sq, sq)

      if (node.from === squareName || node.to === squareName) {
        ctx.fillStyle = 'rgba(235, 198, 72, 0.45)'
        ctx.fillRect(x, y, sq, sq)
      }

      const piece = board[r][f]
      if (piece) {
        const glyph = UNICODE_PIECES[`${piece.color}${piece.type}`]
        ctx.font = `${Math.round(sq * 0.74)}px "Segoe UI Symbol", "Apple Symbols", serif`
        ctx.textAlign = 'center'
        ctx.textBaseline = 'middle'
        ctx.fillStyle = piece.color === 'w' ? '#ffffff' : '#181b1a'
        ctx.lineWidth = piece.color === 'w' ? 2.2 : 0.8
        ctx.strokeStyle = piece.color === 'w' ? '#1c201d' : '#e6decb'
        if (piece.color === 'w') ctx.strokeText(glyph, x + sq / 2, y + sq / 2 + 2)
        ctx.fillText(glyph, x + sq / 2, y + sq / 2 + 2)
      }

      if (grade && node.to === squareName && GRADE_COLORS[grade]) {
        const meta = GRADE_COLORS[grade]
        const rad = sq * 0.21
        const gx = x + sq - rad - 3
        const gy = y + rad + 3
        ctx.beginPath()
        ctx.arc(gx, gy, rad, 0, Math.PI * 2)
        ctx.fillStyle = meta.bg
        ctx.fill()
        ctx.lineWidth = 2
        ctx.strokeStyle = '#f8f5ea'
        ctx.stroke()
        ctx.fillStyle = meta.fg
        ctx.font = `800 ${Math.round(rad * 1.05)}px system-ui, sans-serif`
        ctx.textAlign = 'center'
        ctx.textBaseline = 'middle'
        ctx.fillText(meta.glyph, gx, gy + 0.5)
      }
    }
  }

  // Footer move caption
  const fy = by + boardSize + footerH / 2
  ctx.fillStyle = '#f5f1e6'
  ctx.font = '700 18px system-ui, sans-serif'
  ctx.textAlign = 'left'
  ctx.textBaseline = 'middle'
  const caption = node.san
    ? `${node.number}${node.color === 'w' ? '.' : '…'} ${node.san}${grade ? ` · ${grade}` : ''}`
    : 'Starting position'
  ctx.fillText(caption, pad, fy)
  if (score) {
    ctx.fillStyle = '#d8e3db'
    ctx.textAlign = 'right'
    ctx.fillText(scoreLabel(score), W - pad, fy)
  }
}

export async function exportGameReplayVideo(
  study: Study,
  options: { flipped?: boolean; report?: ReviewReport; delayMs?: number } = {},
): Promise<Blob> {
  if (typeof document === 'undefined' || typeof MediaRecorder === 'undefined') {
    throw new Error('Video export is not supported in this browser.')
  }
  const frames = continuation(study, 'root')
  if (frames.length < 2) throw new Error('Play or load at least one move before exporting a replay.')

  const canvas = document.createElement('canvas')
  canvas.width = 720
  canvas.height = 760
  const ctx = canvas.getContext('2d')
  if (!ctx || typeof canvas.captureStream !== 'function') {
    throw new Error('Canvas video recording is unavailable in this browser.')
  }

  const stream = canvas.captureStream(24)
  const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp9')
    ? 'video/webm;codecs=vp9'
    : MediaRecorder.isTypeSupported('video/webm')
      ? 'video/webm'
      : ''
  const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream)
  const chunks: BlobPart[] = []
  recorder.ondataavailable = (e) => { if (e.data.size > 0) chunks.push(e.data) }

  const finished = new Promise<Blob>((resolve, reject) => {
    recorder.onerror = () => reject(new Error('Could not record the game replay.'))
    recorder.onstop = () => resolve(new Blob(chunks, { type: mimeType || 'video/webm' }))
  })

  const delay = options.delayMs ?? 600
  recorder.start()

  for (let i = 0; i < frames.length; i++) {
    const node = frames[i]
    const ply = i > 0 ? options.report?.plies[i - 1] : undefined
    const score = ply ? ply.afterScore : options.report?.startScore
    drawFrame(ctx, node, study.headers, !!options.flipped, score, ply?.kind)
    await new Promise((r) => window.setTimeout(r, i === frames.length - 1 ? delay * 2 : delay))
  }

  recorder.stop()
  stream.getTracks().forEach((t) => t.stop())
  return finished
}
