import { expect, test } from '@playwright/test'

test('exercises Home streak/daily puzzle, Rated Puzzles, Puzzle Rush, Endgame Drills, Explorer, and Neo pieces', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByLabel('Daily goals and streak')).toBeVisible()
  await expect(page.getByRole('button', { name: /Daily puzzle/ })).toBeVisible()

  // Jump straight to Daily puzzle from Home
  await page.getByRole('button', { name: /Daily puzzle/ }).click()
  await expect(page.getByRole('group', { name: 'Rated puzzle chessboard' })).toBeVisible()
  await expect(page.getByText('Puzzle rating')).toBeVisible()

  // Switch to Puzzle Rush and start Survival mode
  await page.getByRole('button', { name: 'Puzzle Rush', exact: true }).click()
  await page.getByRole('button', { name: /Survival/ }).click()
  await page.getByRole('button', { name: 'Start Survival Rush' }).click()
  await expect(page.getByRole('group', { name: 'Puzzle Rush chessboard' })).toBeVisible()
  await expect(page.getByLabel('3 lives remaining')).toBeVisible()
  await page.getByRole('button', { name: 'End run', exact: true }).click()
  await expect(page.getByRole('region', { name: 'Puzzle Rush complete' })).toBeVisible()

  // Switch to Endgame drills and launch Two Rooks Roller
  await page.getByRole('button', { name: 'Endgame drills', exact: true }).click()
  await page.getByRole('button', { name: /Two Rooks Roller/ }).click()
  await expect(page.getByRole('group', { name: 'Endgame drill chessboard' })).toBeVisible()

  // Check Opening Explorer tab and Neo piece set in Analysis
  await page.getByRole('link', { name: 'Analysis', exact: true }).click()
  await page.getByRole('button', { name: 'Explorer', exact: true }).click()
  await expect(page.getByRole('region', { name: 'Opening explorer' })).toBeVisible()
  await page.getByRole('button', { name: 'Board appearance', exact: true }).click()
  const settings = page.getByRole('dialog', { name: 'Studio settings' })
  await settings.getByLabel('Piece set').selectOption('neo')
  await settings.getByRole('button', { name: 'Save settings' }).click()
  await expect(page.locator('#study-square-e1 svg')).toBeVisible()

  // Check Bot 3-Crown ladder & style tags in Play
  await page.getByRole('link', { name: 'Play', exact: true }).click()
  await expect(page.getByText(/0 \/ 27 crowns/)).toBeVisible()
  await page.getByRole('radio', { name: 'Ember 1700', exact: true }).check()
  await expect(page.getByText('Aggressive Gambit', { exact: true })).toBeVisible()
})
