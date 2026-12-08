import { expect, test } from '@playwright/test'

const fen = '4k3/6KP/8/8/8/8/7p/8 w - - 0 1'
const lookup = 'https://tablebase.lichess.ovh/standard**'
const fixture = {
  category: 'win',
  moves: [
    { uci: 'h7h8q', category: 'loss' },
    { uci: 'g7g8', category: 'draw' },
    { uci: 'g7h6', category: 'win' },
  ],
}

test('checks an endgame on demand and adds an exact continuation to analysis', async ({ page }) => {
  let requests = 0
  await page.route(lookup, (route) => {
    requests++
    const url = new URL(route.request().url())
    expect(url.searchParams.get('fen')).toBe(fen)
    return route.fulfill({ json: url.pathname.endsWith('/mainline')
      ? { mainline: [{ uci: 'h7h8q' }, { uci: 'e8d7' }] } : fixture })
  })
  await page.goto('/#analysis')
  await page.getByRole('button', { name: 'Import', exact: true }).click()
  await page.getByRole('button', { name: 'FEN', exact: true }).click()
  await page.getByRole('textbox', { name: 'FEN notation' }).fill(fen)
  await page.getByRole('button', { name: 'Load position' }).click()
  const panel = page.getByRole('region', { name: 'Exact endgame' })
  await expect(panel).toBeVisible()
  expect(requests).toBe(0)
  await panel.getByRole('button', { name: 'Check position' }).click()
  await expect(panel.getByText('White can win', { exact: true })).toBeVisible()
  await expect(panel.getByRole('button', { name: 'Kg8 Draw' })).toBeVisible()
  await expect(panel.getByRole('button', { name: 'Kh6 Loss' })).toBeVisible()
  await panel.getByRole('button', { name: 'Play tablebase line' }).click()
  await expect(page.locator('#study-square-h8 [data-piece]')).toHaveAttribute('data-piece', 'wQ')
  await page.getByRole('button', { name: 'Next move', exact: true }).click()
  await expect(page.locator('#study-square-d7 [data-piece]')).toHaveAttribute('data-piece', 'bK')
  expect(requests).toBe(2)
})

test('jumps to the move that turned a tablebase win into a draw on mobile', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 780 })
  await page.route(lookup, (route) => route.fulfill({ json: fixture }))
  await page.goto('/#analysis')
  await page.getByRole('button', { name: 'Import', exact: true }).click()
  await page.getByRole('textbox', { name: 'PGN notation' }).fill(`[SetUp "1"]\n[FEN "${fen}"]\n\n1. Kg8 1/2-1/2`)
  await page.getByRole('button', { name: 'Load game', exact: true }).click()
  await page.getByRole('button', { name: 'Review game', exact: true }).click()
  const panel = page.getByRole('region', { name: 'Tablebase review' })
  await panel.getByRole('button', { name: 'Check endgame' }).click()
  await panel.getByRole('button', { name: /1\. Kg8.*Win to draw/i }).click()
  await expect(page.locator('#review-square-g8 [data-piece]')).toHaveAttribute('data-piece', 'wK')
  await expect(panel.getByText('h8=Q+ keeps the win.')).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390)
})
