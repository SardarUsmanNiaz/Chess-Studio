import type { ScoutingReport } from './scoutingReport'

export async function exportDnaCardPng(
  report: ScoutingReport,
  meta: { playerName?: string; puzzleRating: number; avgAccuracy?: number },
): Promise<Blob> {
  const width = 1200
  const height = 675
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Canvas 2D context is unavailable.')

  // Background
  const bg = ctx.createLinearGradient(0, 0, width, height)
  bg.addColorStop(0, '#181715')
  bg.addColorStop(1, '#23211d')
  ctx.fillStyle = bg
  ctx.fillRect(0, 0, width, height)

  // Subtle emerald aura
  const glow = ctx.createRadialGradient(880, 340, 40, 880, 340, 320)
  glow.addColorStop(0, 'rgba(129, 182, 76, 0.24)')
  glow.addColorStop(1, 'rgba(129, 182, 76, 0)')
  ctx.fillStyle = glow
  ctx.fillRect(0, 0, width, height)

  // Border frame
  ctx.strokeStyle = 'rgba(255,255,255,0.1)'
  ctx.lineWidth = 2
  ctx.strokeRect(24, 24, width - 48, height - 48)

  // Brand header
  ctx.fillStyle = '#81b64c'
  ctx.font = '700 18px "Inter", system-ui, sans-serif'
  ctx.fillText('CHESS STUDIO · 6-PILLAR PLAYER DNA', 64, 82)

  ctx.fillStyle = '#f5f4f0'
  ctx.font = '800 44px "Inter", system-ui, sans-serif'
  ctx.fillText(meta.playerName || 'My Scouting Report', 64, 140)

  ctx.fillStyle = '#a3a098'
  ctx.font = '500 20px "Inter", system-ui, sans-serif'
  ctx.fillText(
    `${report.gamesAnalyzed} Stockfish-reviewed games · Puzzle Elo ${meta.puzzleRating}${meta.avgAccuracy !== undefined ? ` · ${meta.avgAccuracy.toFixed(1)}% Avg Accuracy` : ''}`,
    64,
    178,
  )

  // Pillar bars on left
  let y = 240
  for (const item of report.pillars) {
    ctx.fillStyle = '#d8d5cd'
    ctx.font = '600 19px "Inter", system-ui, sans-serif'
    ctx.fillText(item.pillar, 64, y)

    ctx.fillStyle = '#81b64c'
    ctx.font = '800 20px "Inter", system-ui, sans-serif'
    ctx.fillText(`${item.score}`, 206, y)

    ctx.fillStyle = 'rgba(255,255,255,0.08)'
    ctx.fillRect(260, y - 15, 290, 14)

    ctx.fillStyle = item.pillar === report.weakestPillar.pillar ? '#f59e0b' : '#81b64c'
    ctx.fillRect(260, y - 15, Math.round((290 * item.score) / 100), 14)
    y += 54
  }

  // Highlight callouts at bottom-left
  ctx.fillStyle = '#a3a098'
  ctx.font = '600 17px "Inter", system-ui, sans-serif'
  ctx.fillText(`Superpower: ${report.strongestPillar.pillar} (${report.strongestPillar.score}/100)   ·   Focus area: ${report.weakestPillar.pillar} (${report.weakestPillar.score}/100)`, 64, 608)

  // Hexagon Radar Chart on right
  const cx = 880
  const cy = 350
  const maxR = 195
  const n = report.pillars.length

  // Concentric rings
  for (const pct of [0.25, 0.5, 0.75, 1]) {
    ctx.beginPath()
    for (let i = 0; i < n; i++) {
      const angle = (Math.PI * 2 * i) / n - Math.PI / 2
      const x = cx + Math.cos(angle) * maxR * pct
      const py = cy + Math.sin(angle) * maxR * pct
      if (i === 0) ctx.moveTo(x, py)
      else ctx.lineTo(x, py)
    }
    ctx.closePath()
    ctx.strokeStyle = 'rgba(255,255,255,0.14)'
    ctx.lineWidth = 1.2
    ctx.stroke()
  }

  // Spokes + Labels
  ctx.textAlign = 'center'
  for (let i = 0; i < n; i++) {
    const angle = (Math.PI * 2 * i) / n - Math.PI / 2
    ctx.beginPath()
    ctx.moveTo(cx, cy)
    ctx.lineTo(cx + Math.cos(angle) * maxR, cy + Math.sin(angle) * maxR)
    ctx.strokeStyle = 'rgba(255,255,255,0.12)'
    ctx.stroke()

    const lx = cx + Math.cos(angle) * (maxR + 36)
    const ly = cy + Math.sin(angle) * (maxR + 28) + 6
    ctx.fillStyle = '#f5f4f0'
    ctx.font = '700 17px "Inter", system-ui, sans-serif'
    ctx.fillText(report.pillars[i].pillar, lx, ly)
  }

  // Data polygon
  ctx.beginPath()
  for (let i = 0; i < n; i++) {
    const angle = (Math.PI * 2 * i) / n - Math.PI / 2
    const r = (maxR * report.pillars[i].score) / 100
    const x = cx + Math.cos(angle) * r
    const py = cy + Math.sin(angle) * r
    if (i === 0) ctx.moveTo(x, py)
    else ctx.lineTo(x, py)
  }
  ctx.closePath()
  ctx.fillStyle = 'rgba(129, 182, 76, 0.36)'
  ctx.fill()
  ctx.strokeStyle = '#95d05a'
  ctx.lineWidth = 3
  ctx.stroke()

  return await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error('Failed to render DNA PNG.')), 'image/png')
  })
}
