/**
 * Generates crisp branded PNG launch assets (og-image.png, icon-192.png,
 * icon-512.png, apple-touch-icon.png) using Playwright's headless Chromium.
 */
import { chromium } from '@playwright/test'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const publicDir = path.resolve(__dirname, '../public')

function iconHtml(size) {
  return `<!doctype html>
<html>
<body style="margin:0;width:${size}px;height:${size}px;display:grid;place-items:center;background:linear-gradient(135deg,#181715,#24221e);font-family:system-ui,sans-serif;">
  <div style="width:${Math.round(size * 0.84)}px;height:${Math.round(size * 0.84)}px;border-radius:${Math.round(size * 0.22)}px;background:linear-gradient(145deg,#81b64c,#4f8028);display:grid;place-items:center;box-shadow:0 16px 40px rgba(0,0,0,0.45);border:${Math.max(2, Math.round(size * 0.015))}px solid rgba(255,255,255,0.22);">
    <svg viewBox="0 0 24 24" width="${Math.round(size * 0.56)}" height="${Math.round(size * 0.56)}" fill="none" stroke="#ffffff" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
      <path d="M5 20a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v1a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1z"/>
      <path d="M16.5 18c1-2 2.5-5 2.5-9a7 7 0 0 0-7-7H6.635a1 1 0 0 0-.768 1.64L7 5l-2.32 5.802a2 2 0 0 0 .95 2.526l2.87 1.456"/>
      <path d="m15 5 1.425-1.425"/>
      <path d="m17 8 1.53-1.53"/>
      <path d="M9.713 12.185 7 18"/>
    </svg>
  </div>
</body>
</html>`
}

const ogHtml = `<!doctype html>
<html>
<body style="margin:0;width:1200px;height:630px;background:radial-gradient(circle at 80% 30%, rgba(129,182,76,0.28), transparent 45%), linear-gradient(135deg,#141311,#1e1c19);color:#f5f4f0;font-family:Inter,system-ui,-apple-system,sans-serif;display:grid;grid-template-columns:1.25fr 0.75fr;padding:56px 68px;box-sizing:border-box;align-items:center;gap:42px;">
  <div>
    <div style="display:inline-flex;align-items:center;gap:12px;padding:8px 16px;border-radius:999px;background:rgba(129,182,76,0.16);border:1px solid rgba(129,182,76,0.45);color:#a3d96c;font-weight:800;font-size:16px;letter-spacing:0.06em;text-transform:uppercase;">
      100% Free · Local Stockfish 18 · Zero Paywalls
    </div>
    <h1 style="margin:22px 0 14px;font-size:66px;font-weight:900;line-height:1.03;letter-spacing:-0.04em;">Chess Studio</h1>
    <p style="margin:0 0 28px;font-size:24px;color:#b8b5ad;line-height:1.42;max-width:560px;">
      Unlimited Game Review, Positional Coach, 6-Pillar Player DNA, 2,500+ Real Puzzles, Maia Human Bots &amp; OpeningTree — right in your browser.
    </p>
    <div style="display:flex;flex-wrap:wrap;gap:12px;">
      ${['Stockfish 18 WASM', '2,545 Real Puzzles', 'Maia Move Map', 'Woodpecker Cycles', 'Play a Friend'].map((pill) =>
        `<span style="padding:8px 14px;border-radius:10px;background:rgba(255,255,255,0.06);border:1px solid rgba(255,255,255,0.12);font-size:16px;font-weight:700;color:#e8e5dd;">${pill}</span>`
      ).join('')}
    </div>
  </div>
  <div style="display:grid;place-items:center;">
    <div style="width:360px;height:360px;border-radius:18px;overflow:hidden;border:4px solid rgba(129,182,76,0.55);box-shadow:0 28px 70px rgba(0,0,0,0.65);display:grid;grid-template-columns:repeat(8,1fr);grid-template-rows:repeat(8,1fr);">
      ${Array.from({ length: 64 }, (_, i) => {
        const r = Math.floor(i / 8)
        const f = i % 8
        const light = (r + f) % 2 === 0
        const highlight = i === 11 || i === 19
        const bg = highlight ? '#baca44' : light ? '#ebecd0' : '#739552'
        return `<div style="background:${bg};"></div>`
      }).join('')}
    </div>
  </div>
</body>
</html>`

async function main() {
  const browser = await chromium.launch({ channel: 'chrome' })
  try {
    const page = await browser.newPage()

    for (const [filename, size] of [['icon-192.png', 192], ['icon-512.png', 512], ['apple-touch-icon.png', 180]]) {
      await page.setViewportSize({ width: size, height: size })
      await page.setContent(iconHtml(size))
      await page.screenshot({ path: path.join(publicDir, filename) })
      console.log(`Generated public/${filename}`)
    }

    await page.setViewportSize({ width: 1200, height: 630 })
    await page.setContent(ogHtml)
    await page.screenshot({ path: path.join(publicDir, 'og-image.png') })
    console.log('Generated public/og-image.png')
  } finally {
    await browser.close()
  }
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
