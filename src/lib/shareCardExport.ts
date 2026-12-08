import type { Color, PieceSymbol } from 'chess.js'
import { openPosition } from './chess960'
import { moveKinds, winPercent, type MoveKind, type ReviewReport } from './review'
import { continuation, type Study } from './study'
import { estimateGameRating } from './tacticalMotifs'

const UNICODE_PIECES: Record<`${Color}${PieceSymbol}`, string> = {
  wk: '♔', wq: '♕', wr: '♖', wb: '♗', wn: '♘', wp: '♙',
  bk: '♚', bq: '♛', br: '♜', bb: '♝', bn: '♞', bp: '♟',
}

const CARD_GRADES: Array<{ kind: MoveKind; glyph: string; color: string }> = [
  { kind: 'Brilliant', glyph: '!!', color: '#26c2a3' },
  { kind: 'Great', glyph: '!', color: '#5c8bb0' },
  { kind: 'Best', glyph: '★', color: '#81b64c' },
  { kind: 'Inaccuracy', glyph: '?!', color: '#f7c631' },
  { kind: 'Mistake', glyph: '?', color: '#ffa459' },
  { kind: 'Miss', glyph: '×', color: '#ff7769' },
  { kind: 'Blunder', glyph: '??', color: '#fa412d' },
]

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath()
  ctx.moveTo(x + r, y)
  ctx.arcTo(x + w, y, x + w, y + h, r)
  ctx.arcTo(x + w, y + h, x, y + h, r)
  ctx.arcTo(x, y + h, x, y, r)
  ctx.arcTo(x, y, x + w, y, r)
  ctx.closePath()
}

export async function exportReviewShareCard(
  study: Study,
  report: ReviewReport,
  options: { flipped?: boolean } = {},
): Promise<Blob> {
  const W = 1080
  const H = 1260
  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = H
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Canvas 2D is unavailable in this browser.')

  const flipped = options.flipped ?? false
  const whiteName = study.headers.White && study.headers.White !== '?' ? study.headers.White : 'White'
  const blackName = study.headers.Black && study.headers.Black !== '?' ? study.headers.Black : 'Black'
  const whiteAcc = report.accuracy.w !== null ? `${report.accuracy.w.toFixed(1)}%` : '—'
  const blackAcc = report.accuracy.b !== null ? `${report.accuracy.b.toFixed(1)}%` : '—'
  const whiteElo = estimateGameRating(report.accuracy.w, report.plies, 'w')
  const blackElo = estimateGameRating(report.accuracy.b, report.plies, 'b')

  // Background
  ctx.fillStyle = '#181715'
  ctx.fillRect(0, 0, W, H)

  // Emerald top accent stripe
  const grad = ctx.createLinearGradient(0, 0, W, 0)
  grad.addColorStop(0, '#81b64c')
  grad.addColorStop(0.5, '#26c2a3')
  grad.addColorStop(1, '#81b64c')
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, W, 10)

  // Top Header
  ctx.fillStyle = '#81b64c'
  ctx.font = '800 22px system-ui, -apple-system, sans-serif'
  ctx.textAlign = 'left'
  ctx.textBaseline = 'top'
  ctx.fillText('CHESS STUDIO · GAME REVIEW', 54, 42)

  ctx.fillStyle = '#9b9890'
  ctx.font = '600 20px system-ui, -apple-system, sans-serif'
  ctx.textAlign = 'right'
  ctx.fillText(`Stockfish 18 · Depth ${report.depth}`, W - 54, 44)

  // Matchup & Opening
  ctx.fillStyle = '#f4f3ef'
  ctx.font = '800 40px system-ui, -apple-system, sans-serif'
  ctx.textAlign = 'left'
  const matchup = `${whiteName} vs ${blackName}`
  ctx.fillText(matchup.length > 34 ? `${matchup.slice(0, 33)}…` : matchup, 54, 88)

  ctx.fillStyle = '#a5a29a'
  ctx.font = '600 22px system-ui, -apple-system, sans-serif'
  const subtitle = [
    study.result !== '*' ? `Result: ${study.result}` : undefined,
    report.opening ? `${report.opening.eco} · ${report.opening.name}` : undefined,
  ].filter(Boolean).join('   •   ') || `${Math.ceil(report.plies.length / 2)} moves reviewed`
  ctx.fillText(subtitle.length > 64 ? `${subtitle.slice(0, 63)}…` : subtitle, 54, 142)

  // Dual Player Accuracy & Rating Cards
  const cardY = 196
  const cardW = 474
  const cardH = 162
  const players = [
    { x: 54, name: whiteName, side: 'WHITE', acc: whiteAcc, elo: whiteElo, dot: '#f5f2eb', bar: '#81b64c', pct: report.accuracy.w ?? 0 },
    { x: 552, name: blackName, side: 'BLACK', acc: blackAcc, elo: blackElo, dot: '#32302c', bar: '#5c8bb0', pct: report.accuracy.b ?? 0 },
  ]
  for (const p of players) {
    roundRect(ctx, p.x, cardY, cardW, cardH, 16)
    ctx.fillStyle = '#24221f'
    ctx.fill()
    ctx.strokeStyle = 'rgba(255,255,255,0.09)'
    ctx.lineWidth = 2
    ctx.stroke()

    ctx.beginPath()
    ctx.arc(p.x + 32, cardY + 34, 9, 0, Math.PI * 2)
    ctx.fillStyle = p.dot
    ctx.fill()
    ctx.strokeStyle = '#999'
    ctx.lineWidth = 1.5
    ctx.stroke()

    ctx.fillStyle = '#e7e5df'
    ctx.font = '700 22px system-ui, sans-serif'
    ctx.textAlign = 'left'
    ctx.fillText(p.name.length > 18 ? `${p.name.slice(0, 17)}…` : p.name, p.x + 52, cardY + 22)

    ctx.fillStyle = '#8b8880'
    ctx.font = '700 15px system-ui, sans-serif'
    ctx.textAlign = 'right'
    ctx.fillText(p.side, p.x + cardW - 24, cardY + 26)

    ctx.fillStyle = '#ffffff'
    ctx.font = '800 54px system-ui, sans-serif'
    ctx.textAlign = 'left'
    ctx.fillText(p.acc, p.x + 24, cardY + 62)

    if (p.elo !== null) {
      roundRect(ctx, p.x + cardW - 166, cardY + 72, 142, 44, 10)
      ctx.fillStyle = 'rgba(129, 182, 76, 0.16)'
      ctx.fill()
      ctx.strokeStyle = 'rgba(129, 182, 76, 0.45)'
      ctx.lineWidth = 1.5
      ctx.stroke()
      ctx.fillStyle = '#a3d96c'
      ctx.font = '800 22px system-ui, sans-serif'
      ctx.textAlign = 'center'
      ctx.fillText(`Est. ${p.elo}`, p.x + cardW - 95, cardY + 82)
    }

    // Accuracy progress track
    roundRect(ctx, p.x + 24, cardY + 132, cardW - 48, 10, 5)
    ctx.fillStyle = '#181715'
    ctx.fill()
    if (p.pct > 0) {
      roundRect(ctx, p.x + 24, cardY + 132, Math.max(12, ((cardW - 48) * p.pct) / 100), 10, 5)
      ctx.fillStyle = p.bar
      ctx.fill()
    }
  }

  // Middle Row: Final Position MiniBoard (left) + Move Classification Scorecard (right)
  const midY = 388
  const boardSize = 392
  const bx = 54
  const by = midY
  const nodes = continuation(study, 'root')
  const lastNode = nodes.at(-1) ?? study.nodes.root
  const chess = openPosition(lastNode.fen, lastNode.chess960)
  const board = chess.board()
  const sq = boardSize / 8

  roundRect(ctx, bx - 4, by - 4, boardSize + 8, boardSize + 8, 12)
  ctx.fillStyle = '#2d2b28'
  ctx.fill()

  ctx.save()
  roundRect(ctx, bx, by, boardSize, boardSize, 10)
  ctx.clip()
  for (let r = 0; r < 8; r++) {
    for (let f = 0; f < 8; f++) {
      const dr = flipped ? 7 - r : r
      const df = flipped ? 7 - f : f
      const x = bx + df * sq
      const y = by + dr * sq
      ctx.fillStyle = (r + f) % 2 === 0 ? '#ebecd0' : '#739552'
      ctx.fillRect(x, y, sq, sq)
      const piece = board[r][f]
      if (piece) {
        const glyph = UNICODE_PIECES[`${piece.color}${piece.type}`]
        ctx.font = `${Math.round(sq * 0.76)}px "Segoe UI Symbol", "Apple Symbols", serif`
        ctx.textAlign = 'center'
        ctx.textBaseline = 'middle'
        ctx.fillStyle = piece.color === 'w' ? '#ffffff' : '#181715'
        ctx.strokeStyle = piece.color === 'w' ? '#1c201d' : '#f0ece0'
        ctx.lineWidth = piece.color === 'w' ? 2.2 : 0.7
        if (piece.color === 'w') ctx.strokeText(glyph, x + sq / 2, y + sq / 2 + 2)
        ctx.fillText(glyph, x + sq / 2, y + sq / 2 + 2)
      }
    }
  }
  ctx.restore()

  // Move Classification Scorecard
  const scX = 478
  const scW = 548
  const scH = boardSize
  roundRect(ctx, scX, midY, scW, scH, 16)
  ctx.fillStyle = '#24221f'
  ctx.fill()
  ctx.strokeStyle = 'rgba(255,255,255,0.09)'
  ctx.lineWidth = 2
  ctx.stroke()

  const counts = {
    w: Object.fromEntries(moveKinds.map((k) => [k, 0])) as Record<MoveKind, number>,
    b: Object.fromEntries(moveKinds.map((k) => [k, 0])) as Record<MoveKind, number>,
  }
  for (const ply of report.plies) counts[ply.color][ply.kind]++

  ctx.textBaseline = 'middle'
  ctx.fillStyle = '#8b8880'
  ctx.font = '700 16px system-ui, sans-serif'
  ctx.textAlign = 'center'
  ctx.fillText('WHITE', scX + 74, midY + 28)
  ctx.fillText('MOVE QUALITY', scX + scW / 2, midY + 28)
  ctx.fillText('BLACK', scX + scW - 74, midY + 28)

  CARD_GRADES.forEach((item, idx) => {
    const ry = midY + 72 + idx * 46
    ctx.strokeStyle = 'rgba(255,255,255,0.06)'
    ctx.beginPath()
    ctx.moveTo(scX + 18, ry - 23)
    ctx.lineTo(scX + scW - 18, ry - 23)
    ctx.stroke()

    const wCount = counts.w[item.kind]
    const bCount = counts.b[item.kind]

    ctx.font = '800 24px system-ui, sans-serif'
    ctx.textAlign = 'center'
    ctx.fillStyle = wCount > 0 ? item.color : '#595751'
    ctx.fillText(String(wCount), scX + 74, ry)

    ctx.fillStyle = bCount > 0 ? item.color : '#595751'
    ctx.fillText(String(bCount), scX + scW - 74, ry)

    // Badge circle + label
    ctx.beginPath()
    ctx.arc(scX + scW / 2 - 58, ry, 14, 0, Math.PI * 2)
    ctx.fillStyle = item.color
    ctx.fill()
    ctx.fillStyle = '#181715'
    ctx.font = '900 13px system-ui, sans-serif'
    ctx.textAlign = 'center'
    ctx.fillText(item.glyph, scX + scW / 2 - 58, ry + 1)

    ctx.fillStyle = '#e7e5df'
    ctx.font = '700 20px system-ui, sans-serif'
    ctx.textAlign = 'left'
    ctx.fillText(item.kind, scX + scW / 2 - 34, ry)
  })

  // Evaluation Advantage Graph
  const graphY = 812
  const graphW = W - 108
  const graphH = 314
  roundRect(ctx, 54, graphY, graphW, graphH, 16)
  ctx.fillStyle = '#24221f'
  ctx.fill()
  ctx.strokeStyle = 'rgba(255,255,255,0.09)'
  ctx.lineWidth = 2
  ctx.stroke()

  ctx.fillStyle = '#9b9890'
  ctx.font = '700 17px system-ui, sans-serif'
  ctx.textAlign = 'left'
  ctx.textBaseline = 'top'
  ctx.fillText('ADVANTAGE GRAPH', 78, graphY + 20)

  const plotX = 78
  const plotY = graphY + 56
  const plotW = graphW - 48
  const plotH = graphH - 80
  ctx.fillStyle = '#171614'
  ctx.fillRect(plotX, plotY, plotW, plotH)

  const points = [report.startScore, ...report.plies.map((ply) => ply.afterScore)].map((score) => winPercent(score, 'w') / 100)
  if (points.length >= 2) {
    ctx.beginPath()
    ctx.moveTo(plotX, plotY + plotH)
    points.forEach((share, idx) => {
      const px = plotX + (idx / (points.length - 1)) * plotW
      const py = plotY + (1 - share) * plotH
      ctx.lineTo(px, py)
    })
    ctx.lineTo(plotX + plotW, plotY + plotH)
    ctx.closePath()
    ctx.fillStyle = 'rgba(244, 240, 228, 0.85)'
    ctx.fill()

    // Center 50% line
    ctx.strokeStyle = 'rgba(129, 182, 76, 0.55)'
    ctx.lineWidth = 2
    ctx.setLineDash([6, 6])
    ctx.beginPath()
    ctx.moveTo(plotX, plotY + plotH / 2)
    ctx.lineTo(plotX + plotW, plotY + plotH / 2)
    ctx.stroke()
    ctx.setLineDash([])
  }

  // Footer
  ctx.fillStyle = '#8b8880'
  ctx.font = '600 20px system-ui, sans-serif'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText('Reviewed 100% free & locally with Stockfish 18 on Chess Studio', W / 2, H - 56)

  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob)
      else reject(new Error('Could not generate the PNG share card.'))
    }, 'image/png')
  })
}
