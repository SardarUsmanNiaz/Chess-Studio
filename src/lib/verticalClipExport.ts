import { scoreLabel } from '../engine/uci'
import { openPosition } from './chess960'
import { analyzeGameCharacter } from './gameCharacter'
import { formatReviewedMove, winPercent, type ReviewedPly, type ReviewReport } from './review'
import { reviewFeedback } from './reviewFeedback'
import type { Study } from './study'

const UNICODE_PIECE: Record<string, string> = {
  wp: '♙', wn: '♘', wb: '♗', wr: '♖', wq: '♕', wk: '♔',
  bp: '♟', bn: '♞', bb: '♝', br: '♜', bq: '♛', bk: '♚',
}

function drawBoardFrame(
  ctx: CanvasRenderingContext2D,
  fen: string,
  boardX: number,
  boardY: number,
  boardSize: number,
  flipped: boolean,
  highlight?: [string, string],
  arrow?: { from: string; to: string; color: string },
) {
  const sq = boardSize / 8
  const board = openPosition(fen)
  const grid = board.board()
  const files = 'abcdefgh'

  for (let r = 0; r < 8; r++) {
    for (let f = 0; f < 8; f++) {
      const dispRow = flipped ? 7 - r : r
      const dispCol = flipped ? 7 - f : f
      const x = boardX + dispCol * sq
      const y = boardY + dispRow * sq
      const isLight = (r + f) % 2 === 0
      ctx.fillStyle = isLight ? '#ebecd0' : '#739552'
      ctx.fillRect(x, y, sq, sq)

      const sqName = `${files[f]}${8 - r}`
      if (highlight && (highlight[0] === sqName || highlight[1] === sqName)) {
        ctx.fillStyle = 'rgba(245, 246, 130, 0.56)'
        ctx.fillRect(x, y, sq, sq)
      }

      const cell = grid[r][f]
      if (cell) {
        const glyph = UNICODE_PIECE[`${cell.color}${cell.type}`]
        ctx.font = `700 ${Math.round(sq * 0.78)}px "Segoe UI Symbol", "Apple Symbols", serif`
        ctx.textAlign = 'center'
        ctx.textBaseline = 'middle'
        ctx.fillStyle = cell.color === 'w' ? '#ffffff' : '#181715'
        ctx.strokeStyle = cell.color === 'w' ? '#1f1d1a' : '#f5f4f0'
        ctx.lineWidth = cell.color === 'w' ? 3 : 1.2
        ctx.strokeText(glyph, x + sq / 2, y + sq / 2 + 4)
        ctx.fillText(glyph, x + sq / 2, y + sq / 2 + 4)
      }
    }
  }

  if (arrow) {
    const center = (sqName: string) => {
      const f = files.indexOf(sqName[0])
      const r = 8 - Number(sqName[1])
      const dc = flipped ? 7 - f : f
      const dr = flipped ? 7 - r : r
      return [boardX + (dc + 0.5) * sq, boardY + (dr + 0.5) * sq] as const
    }
    const [x1, y1] = center(arrow.from)
    const [x2, y2] = center(arrow.to)
    const angle = Math.atan2(y2 - y1, x2 - x1)
    ctx.strokeStyle = arrow.color
    ctx.fillStyle = arrow.color
    ctx.lineWidth = 14
    ctx.lineCap = 'round'
    ctx.beginPath()
    ctx.moveTo(x1, y1)
    ctx.lineTo(x2 - Math.cos(angle) * 26, y2 - Math.sin(angle) * 26)
    ctx.stroke()

    ctx.beginPath()
    ctx.moveTo(x2, y2)
    ctx.lineTo(x2 - Math.cos(angle - 0.5) * 34, y2 - Math.sin(angle - 0.5) * 34)
    ctx.lineTo(x2 - Math.cos(angle + 0.5) * 34, y2 - Math.sin(angle + 0.5) * 34)
    ctx.closePath()
    ctx.fill()
  }
}

function wrapText(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, maxWidth: number, lineHeight: number) {
  const words = text.split(' ')
  let line = ''
  let cy = y
  let drawn = 0
  for (const word of words) {
    const test = line ? `${line} ${word}` : word
    if (ctx.measureText(test).width > maxWidth && line) {
      ctx.fillText(line, x, cy)
      line = word
      cy += lineHeight
      drawn++
      if (drawn >= 3) break
    } else {
      line = test
    }
  }
  if (line && drawn < 3) ctx.fillText(line, x, cy)
}

export async function exportVerticalMomentClip(
  study: Study,
  report: ReviewReport,
  move: ReviewedPly,
  options: { flipped?: boolean } = {},
): Promise<Blob> {
  if (typeof MediaRecorder === 'undefined') {
    throw new Error('Video recording is not supported in this browser.')
  }
  const width = 1080
  const height = 1920
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Canvas 2D context is unavailable.')

  const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp9')
    ? 'video/webm;codecs=vp9'
    : 'video/webm'

  const stream = canvas.captureStream(24)
  const recorder = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 3_500_000 })
  const chunks: Blob[] = []
  recorder.ondataavailable = (e) => { if (e.data.size > 0) chunks.push(e.data) }
  const finished = new Promise<Blob>((resolve, reject) => {
    recorder.onstop = () => resolve(new Blob(chunks, { type: mimeType }))
    recorder.onerror = () => reject(new Error('Vertical clip recording failed.'))
  })

  const feedback = reviewFeedback(move)
  const character = analyzeGameCharacter(report)
  const whiteName = study.headers.White && study.headers.White !== '?' ? study.headers.White : 'White'
  const blackName = study.headers.Black && study.headers.Black !== '?' ? study.headers.Black : 'Black'

  let bestAfterFen = move.afterFen
  try {
    if (move.best[0]) {
      const b = openPosition(move.beforeFen, move.chess960)
      b.move(move.best[0])
      bestAfterFen = b.fen()
    }
  } catch { /* ignore */ }

  const stages: Array<{
    fen: string
    caption: string
    badge: string
    evalText: string
    winPct: number
    highlight?: [string, string]
    arrow?: { from: string; to: string; color: string }
    durationMs: number
  }> = [
    {
      fen: move.beforeFen,
      caption: `Critical position · ${formatReviewedMove(move)} coming up…`,
      badge: character.archetype,
      evalText: scoreLabel(move.beforeScore),
      winPct: winPercent(move.beforeScore, 'w'),
      durationMs: 1300,
    },
    {
      fen: move.afterFen,
      caption: feedback.explanation,
      badge: `${move.kind.toUpperCase()} · ${formatReviewedMove(move)}`,
      evalText: scoreLabel(move.afterScore),
      winPct: winPercent(move.afterScore, 'w'),
      highlight: [move.playedMove.slice(0, 2), move.playedMove.slice(2, 4)],
      durationMs: 2000,
    },
  ]

  if (move.best[0] && move.best[0] !== move.playedMove) {
    stages.push({
      fen: bestAfterFen,
      caption: `Stockfish best: ${feedback.best?.san ?? move.best[0]} (${scoreLabel(move.bestScore)})`,
      badge: `BEST LINE · ${feedback.best?.san ?? move.best[0]}`,
      evalText: scoreLabel(move.bestScore),
      winPct: winPercent(move.bestScore, 'w'),
      highlight: [move.best[0].slice(0, 2), move.best[0].slice(2, 4)],
      arrow: { from: move.best[0].slice(0, 2), to: move.best[0].slice(2, 4), color: 'rgba(129, 182, 76, 0.92)' },
      durationMs: 1900,
    })
  }

  recorder.start()

  for (const stage of stages) {
    // Background
    const bg = ctx.createLinearGradient(0, 0, 0, height)
    bg.addColorStop(0, '#141311')
    bg.addColorStop(0.5, '#1c1a17')
    bg.addColorStop(1, '#12110f')
    ctx.fillStyle = bg
    ctx.fillRect(0, 0, width, height)

    // Header brand + badge
    ctx.textAlign = 'center'
    ctx.textBaseline = 'alphabetic'
    ctx.fillStyle = '#81b64c'
    ctx.font = '800 30px "Inter", system-ui, sans-serif'
    ctx.fillText('CHESS STUDIO · KEY MOMENT', width / 2, 130)

    ctx.fillStyle = '#f5f4f0'
    ctx.font = '800 52px "Inter", system-ui, sans-serif'
    ctx.fillText(stage.badge, width / 2, 212)

    ctx.fillStyle = '#a3a098'
    ctx.font = '600 30px "Inter", system-ui, sans-serif'
    ctx.fillText(`${whiteName} vs ${blackName}`, width / 2, 272)

    // Eval bar strip above board
    const barX = 60
    const barY = 330
    const barW = 960
    const barH = 34
    ctx.fillStyle = '#2b2926'
    ctx.fillRect(barX, barY, barW, barH)
    ctx.fillStyle = '#f5f4f0'
    ctx.fillRect(barX, barY, Math.round((barW * stage.winPct) / 100), barH)
    ctx.fillStyle = '#81b64c'
    ctx.font = '800 26px "Inter", system-ui, sans-serif'
    ctx.textAlign = 'right'
    ctx.fillText(`Eval ${stage.evalText}`, barX + barW, barY - 14)

    // Board
    drawBoardFrame(ctx, stage.fen, 60, 410, 960, Boolean(options.flipped), stage.highlight, stage.arrow)

    // Bottom coach caption card
    ctx.fillStyle = '#24221e'
    ctx.fillRect(60, 1430, 960, 320)
    ctx.strokeStyle = 'rgba(129, 182, 76, 0.45)'
    ctx.lineWidth = 3
    ctx.strokeRect(60, 1430, 960, 320)

    ctx.textAlign = 'left'
    ctx.fillStyle = '#81b64c'
    ctx.font = '800 28px "Inter", system-ui, sans-serif'
    ctx.fillText('COACH INSIGHT', 100, 1492)

    ctx.fillStyle = '#f5f4f0'
    ctx.font = '600 36px "Inter", system-ui, sans-serif'
    wrapText(ctx, stage.caption, 100, 1554, 880, 50)

    ctx.textAlign = 'center'
    ctx.fillStyle = '#8d8a82'
    ctx.font = '600 26px "Inter", system-ui, sans-serif'
    ctx.fillText('Analyzed locally with Stockfish 18 · Chess Studio', width / 2, 1845)

    await new Promise((r) => window.setTimeout(r, stage.durationMs))
  }

  recorder.stop()
  return await finished
}
