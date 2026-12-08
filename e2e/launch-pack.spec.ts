import { expect, test } from '@playwright/test'
import { addMoves, createStudy } from '../src/lib/study'
import { encodeStudyShare } from '../src/lib/studyShareLink'

test('Home Quick-Review bar launches a PGN directly into Review with interactive What-If board & Scoresheet', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/#home')

  // Paste a short PGN into the Quick Review bar
  const input = page.getByLabel('Paste Lichess game URL, PGN, or FEN')
  await input.fill('1. e4 e5 2. Nf3 Nc6 3. Bc4 Nf6 *')
  await page.getByRole('button', { name: 'Review now' }).click()

  // Should land directly on Game Review with the loaded game
  await expect(page.getByRole('heading', { name: 'Game review', exact: true })).toBeVisible()
  await page.getByLabel('Review depth').selectOption('12')
  await page.getByRole('button', { name: 'Run game review', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Review again', exact: true })).toBeVisible({ timeout: 30000 })
  await expect(page.getByRole('heading', { name: 'Accuracy', exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Share card (PNG)' })).toBeVisible()

  // Switch to Move by move -> 2-column Scoresheet
  await page.getByRole('button', { name: 'Move by move', exact: true }).click()
  await page.getByRole('button', { name: 'All moves', exact: true }).click()
  await expect(page.getByRole('table', { name: 'Algebraic scoresheet' })).toBeVisible()

  // Jump to starting position and play an interactive What-If move (d2 -> d4)
  await page.getByLabel('Go to move').selectOption('0')
  await page.locator('#review-key-d2').click()
  await page.locator('#review-key-d4').click()
  await expect(page.getByText('What-if sideline')).toBeVisible()
  await page.getByRole('button', { name: 'Return to game' }).click()
  await expect(page.getByText('What-if sideline')).toHaveCount(0)
})

test('Openings Traps tab lets players step through Scholar’s Mate Refutation', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/#openings')
  await page.getByRole('button', { name: 'Opening traps' }).click()
  await expect(page.getByText("Scholar's Mate Refutation")).toBeVisible()
  await page.getByRole('button', { name: /Scholar's Mate Refutation/ }).click()

  // Play g7 -> g6 on the lesson board
  await page.locator('#trap-scholars-mate-defense-key-g7').click()
  await page.locator('#trap-scholars-mate-defense-key-g6').click()
  await expect(page.getByText('Step 2 of 2')).toBeVisible()

  // Play g8 -> f6 to finish the trap
  await page.locator('#trap-scholars-mate-defense-key-g8').click()
  await page.locator('#trap-scholars-mate-defense-key-f6').click()
  await expect(page.getByText('Completed', { exact: true })).toBeVisible()
})

test('Play page supports local 2-player Pass & Play mode', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/#play')
  await page.getByRole('button', { name: /Pass & Play/ }).click()
  await expect(page.getByRole('heading', { name: 'Pass & play', exact: true })).toBeVisible()
  const controls = page.getByRole('complementary', { name: 'Pass and play controls' })
  await expect(controls.getByText('White to move')).toBeVisible()

  // Play 1. e4 then 1... e5
  await page.locator('#pass-and-play-key-e2').click()
  await page.locator('#pass-and-play-key-e4').click()
  await expect(controls.getByText('Black to move')).toBeVisible()
  await page.locator('#pass-and-play-key-e7').click()
  await page.locator('#pass-and-play-key-e5').click()
  await expect(controls.getByText('White to move')).toBeVisible()
})

test('Analysis loads #share= study links and toggles Square Control heatmap', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  const { study, cursor } = addMoves(createStudy(), 'root', ['e4', 'c5', 'Nf3'])
  const hash = encodeStudyShare(study, cursor)
  await page.goto(`/${hash}`)

  await expect(page.getByRole('heading', { name: 'Analysis board', exact: true })).toBeVisible()
  await expect(page.getByText('B27 · Sicilian Defense')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Share link' })).toBeVisible()

  // Toggle Square control heatmap
  const heatmap = page.getByLabel('Square control')
  await heatmap.check()
  await expect(heatmap).toBeChecked()
})
