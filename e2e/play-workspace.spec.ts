import { expect, test } from '@playwright/test'

test('shows the live Stockfish best move on the board and preserves assistance on resume', async ({ page }) => {
  await page.goto('/#play')
  await page.getByRole('radio', { name: 'Challenge', exact: true }).check()
  await page.locator('.bot-options summary').click()
  await page.getByRole('combobox', { name: 'Start from' }).selectOption('custom')
  await page.getByLabel('Starting FEN').fill('6k1/5ppp/8/8/8/8/5PPP/4R1K1 w - - 0 1')
  await page.getByRole('button', { name: 'Start game', exact: true }).click()

  const engine = page.getByRole('region', { name: 'Live analysis' })
  const toggle = engine.getByRole('switch', { name: 'Live analysis' })
  const bestMove = engine.getByRole('group', { name: 'Best move' })
  const suggestion = page.locator('.play-board marker[id$="-e1-e8"]')
  await page.setViewportSize({ width: 390, height: 844 })
  await page.getByRole('button', { name: 'Live analysis', exact: true }).click()
  await expect(toggle).toBeFocused()
  await expect(toggle).toHaveAttribute('aria-checked', 'false')
  await expect(suggestion).toHaveCount(0)
  await toggle.click()
  await expect(bestMove.getByText('Re8#', { exact: true })).toBeVisible({ timeout: 20000 })
  await expect(suggestion).toHaveCount(1)
  await expect(page.getByRole('button', { name: /Live analysis Best Re8#/ })).toBeVisible()

  await page.reload()
  await expect(toggle).toHaveAttribute('aria-checked', 'true')
  await expect(suggestion).toHaveCount(1, { timeout: 20000 })
  await toggle.click()
  await expect(engine.getByText('Re8#', { exact: true })).toHaveCount(0)
  await expect(suggestion).toHaveCount(0)
  const draft = await page.evaluate(() => JSON.parse(localStorage.getItem('chess-studio-bot-match') ?? 'null'))
  expect(draft.assisted).toBe(true)

  await page.locator('#play-square-e1').click()
  await page.locator('#play-square-e8').click()
  await expect(page.getByRole('button', { name: 'Review game', exact: true })).toBeEnabled()
  await expect(engine).toHaveCount(0)
})

test('keeps compact board controls, captures, and move history together on mobile', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/#play')
  await page.getByRole('radio', { name: 'Pip 400', exact: true }).check()
  await page.locator('.bot-options summary').click()
  await page.getByRole('combobox', { name: 'Start from' }).selectOption('custom')
  await page.getByLabel('Starting FEN').fill('4k3/8/8/3p4/4P3/8/8/4K3 w - - 0 1')
  await page.getByRole('button', { name: 'Start game', exact: true }).click()
  await page.locator('#play-square-e4').click()
  await page.locator('#play-square-d5').click()

  await expect(page.getByRole('group', { name: 'White captured pawn' })).toBeVisible()
  await expect(page.locator('.play-material')).toHaveText('+1')
  await expect(page.getByRole('status').filter({ hasText: 'Your turn' })).toBeVisible({ timeout: 20000 })
  await page.getByRole('button', { name: 'First move' }).click()
  await expect(page.locator('#play-square-e4 [data-piece]')).toHaveAttribute('data-piece', 'wP')
  await expect(page.locator('#play-square-d5 [data-piece]')).toHaveAttribute('data-piece', 'bP')
  await expect(page.getByRole('group', { name: 'White captured pawn' })).toHaveCount(0)
  await page.keyboard.press('End')
  await expect(page.locator('#play-square-d5 [data-piece]')).toHaveAttribute('data-piece', 'wP')

  await page.getByRole('button', { name: 'Flip board' }).click()
  await expect(page.getByRole('button', { name: 'Flip board' })).toHaveAttribute('aria-pressed', 'true')
  await expect(page.locator('.play-player-row').first()).toHaveAccessibleName('Your side')
  await page.getByRole('button', { name: 'Focus mode' }).click()
  await expect(page.getByRole('complementary', { name: 'Game details' })).toBeHidden()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('complementary', { name: 'Game details' })).toBeVisible()
  await page.getByRole('button', { name: 'Set up a new game' }).click()
  await expect(page.getByRole('heading', { name: 'Set up your next game' })).toBeInViewport()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390)
})

test('auto-queen takes effect on the board and persists across a reload', async ({ page }) => {
  await page.goto('/#play')
  await page.getByRole('button', { name: 'Board settings' }).click()
  const settings = page.getByRole('dialog', { name: 'Board settings' })
  await settings.getByRole('checkbox', { name: /Auto-queen/ }).check()
  await settings.getByRole('checkbox', { name: /Show legal move markers/ }).uncheck()
  await settings.getByRole('button', { name: 'Done' }).click()
  await page.locator('.bot-options summary').click()
  await page.getByRole('combobox', { name: 'Start from' }).selectOption('custom')
  await page.getByLabel('Starting FEN').fill('7k/P7/8/8/8/8/8/K7 w - - 0 1')
  await page.getByRole('button', { name: 'Start game', exact: true }).click()
  await page.locator('#play-square-a7').click()
  await expect(page.locator('.play-board .legal-target')).toHaveCount(0)
  await page.locator('#play-square-a8').click()
  await expect(page.locator('#play-square-a8 [data-piece]')).toHaveAttribute('data-piece', 'wQ')

  await page.reload()
  await page.getByRole('button', { name: 'Board settings' }).click()
  await expect(settings.getByRole('checkbox', { name: /Auto-queen/ })).toBeChecked()
})

test('queues, cancels, and plays a legal premove after the real bot reply', async ({ page }) => {
  let allowEngineStart = () => {}
  const engineGate = new Promise<void>((resolve) => { allowEngineStart = resolve })
  await page.route('**/engine/*.js', async (route) => {
    await engineGate
    await route.continue()
  })
  try {
    await page.goto('/#play')
    await page.getByRole('button', { name: 'Board settings' }).click()
    const settings = page.getByRole('dialog', { name: 'Board settings' })
    await settings.getByRole('checkbox', { name: /Enable premoves/ }).check()
    await settings.getByRole('button', { name: 'Done' }).click()
    await page.getByRole('button', { name: 'Start game', exact: true }).click()
    await page.locator('#play-square-e2').click()
    await page.locator('#play-square-e4').click()
    await expect(page.getByRole('status').filter({ hasText: 'is thinking' })).toBeVisible()

    const queueKnight = async () => {
      await page.locator('#play-square-g1').click()
      await page.locator('#play-square-f3').click()
      await expect(page.getByRole('status').filter({ hasText: 'Queued g1' })).toBeVisible()
    }
    await queueKnight()
    await page.getByRole('button', { name: 'Cancel premove' }).click()
    await expect(page.getByRole('status').filter({ hasText: 'Queued g1' })).toHaveCount(0)
    await queueKnight()
    allowEngineStart()

    await expect(page.locator('#play-square-f3 [data-piece]')).toHaveAttribute('data-piece', 'wN', { timeout: 20000 })
    await expect(page.getByRole('status').filter({ hasText: 'Queued g1' })).toHaveCount(0)
  } finally {
    allowEngineStart()
  }
})
