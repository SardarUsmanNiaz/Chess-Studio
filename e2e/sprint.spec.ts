import { expect, test } from '@playwright/test'
import { Chess } from 'chess.js'

test('runs a personal sprint, retries a miss, and keeps a timed best separate from practice', async ({ page }) => {
  const fen = '7k/5Q2/6K1/8/8/8/8/8 w - - 0 1'
  await page.goto('/#library')
  await page.getByRole('button', { name: 'Import games', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: 'Import games' })
  await dialog.getByRole('button', { name: 'PGN file or text' }).click()
  await dialog.getByRole('checkbox', { name: 'Auto-review newly imported games' }).check()
  await dialog.getByLabel('Your username (optional)').fill('Tactician')
  await dialog.getByRole('textbox', { name: 'PGN notation' }).fill(`[White "Tactician"]\n[Black "Training partner"]\n[SetUp "1"]\n[FEN "${fen}"]\n\n1. Qe6 1/2-1/2`)
  await dialog.getByRole('button', { name: 'Add games', exact: true }).click()
  await expect(page.getByText('Reviewed', { exact: true })).toBeVisible({ timeout: 30000 })

  await page.getByRole('link', { name: 'Puzzles', exact: true }).click()
  await page.getByRole('button', { name: 'Tactics sprint', exact: true }).click()
  await page.getByRole('button', { name: 'Start sprint', exact: true }).click()
  await expect(page.getByRole('timer', { name: 'Time remaining' })).toBeVisible()
  await page.locator('#sprint-square-f7').click()
  await page.locator('#sprint-square-e6').click()
  await expect(page.getByRole('heading', { name: 'Sprint complete' })).toBeVisible()
  await page.getByRole('button', { name: 'Position 1 You tried Qe6 Retry' }).click()
  await page.getByRole('button', { name: 'Show solution' }).click()
  const feedback = page.getByRole('status').filter({ hasText: 'Best move' })
  await expect(feedback).toBeVisible()
  const solution = (await feedback.textContent())!.match(/^Best move (.+)\.$/)![1]
  const move = new Chess(fen).move(solution)

  await page.getByRole('button', { name: 'Study best line', exact: true }).click()
  await expect(page.getByRole('link', { name: 'Analysis', exact: true })).toHaveAttribute('aria-current', 'page')
  await page.getByRole('link', { name: 'Puzzles', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Sprint complete' })).toBeVisible()

  await page.getByRole('button', { name: 'New sprint', exact: true }).click()
  await page.locator(`#sprint-square-${move.from}`).click()
  await page.locator(`#sprint-square-${move.to}`).click()
  const summary = page.getByRole('region', { name: 'Sprint complete' })
  await expect(summary.getByText('Personal best', { exact: true }).locator('..').locator('dd')).toHaveText('1')
  await page.getByRole('button', { name: 'Spaced practice', exact: true }).click()
  await expect(page.getByText('1 due', { exact: true })).toBeVisible()

  await page.reload()
  await page.getByRole('button', { name: 'Tactics sprint', exact: true }).click()
  await expect(page.getByText('1 solved', { exact: true })).toBeVisible()
  await page.clock.install()
  await page.getByRole('button', { name: 'Start sprint', exact: true }).click()
  await page.clock.fastForward(180000)
  await expect(page.getByText('Time’s up.', { exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Position 1 Time ran out Retry' })).toBeVisible()
})
