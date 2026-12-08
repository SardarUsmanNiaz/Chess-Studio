import { expect, test } from '@playwright/test'

test.describe('Chess Studio V3 flagship flows', () => {
  test('CC0 Puzzles opening filter, Woodpecker Cycles, Guess the GM, and Memory Board work end-to-end', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 })
    await page.goto('/#puzzles')

    // 1. Rated puzzles loads 2,500+ real CC0 puzzles + opening filter
    await page.getByRole('button', { name: 'Rated puzzles', exact: true }).click()
    await expect(page.getByRole('button', { name: /All \(2\d{3}\)/ })).toBeVisible({ timeout: 10_000 })
    await expect(page.getByLabel('Opening family')).toBeVisible()

    // 2. Woodpecker Method Cycles: create a 20-puzzle set & start Cycle 1
    await page.getByRole('button', { name: 'Woodpecker', exact: true }).click()
    await expect(page.getByRole('heading', { name: 'Woodpecker Method Cycles' })).toBeVisible()
    await page.getByRole('button', { name: '20 puzzles', exact: true }).click()
    await page.getByRole('button', { name: 'Create & start Cycle 1' }).click()
    await expect(page.getByText(/Cycle 1 · #1\/20/)).toBeVisible()

    // 3. Guess the GM Move: load Opera Game masterpiece
    await page.getByRole('button', { name: 'Guess the GM', exact: true }).click()
    await expect(page.getByRole('heading', { name: 'Guess the Grandmaster Move' })).toBeVisible()
    await page.getByRole('button', { name: /The Opera Game/ }).click()
    await expect(page.getByRole('heading', { name: 'The Opera Game' })).toBeVisible()

    // 4. Memory Board visualization lab
    await page.getByRole('button', { name: 'Memory board', exact: true }).click()
    await expect(page.getByRole('heading', { name: 'Memory Board Lab' })).toBeVisible()
    await page.getByRole('button', { name: 'Hide pieces & reconstruct' }).click()
    await expect(page.getByRole('button', { name: 'Check reconstruction' })).toBeVisible()
  })

  test('Learn Academy, OpeningTree, Maia bots, Move Map, Blindfold, and Multi-Chapter Studies render cleanly', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 })

    // 1. Learn Academy Hub + Ctrl+K Quick Jump command palette
    await page.goto('/#learn')
    await expect(page.getByRole('heading', { name: 'Learn Academy' })).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Woodpecker Method Cycles' })).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Guess the Grandmaster Move' })).toBeVisible()
    await page.keyboard.press('Control+k')
    await expect(page.getByRole('dialog', { name: 'Quick Jump command palette' })).toBeVisible()
    await page.keyboard.press('Escape')

    // 2. Openings -> My Tree & Scout (Personal OpeningTree + Opponent Scout)
    await page.goto('/#openings')
    await page.getByRole('button', { name: 'My Tree & Scout' }).click()
    await expect(page.getByRole('button', { name: 'Opponent Scout' })).toBeVisible()

    // 3. Play -> Maia 1500 Neural Human Bot visible in roster
    await page.goto('/#play')
    await expect(page.getByLabel('Maia 1500 1500')).toBeVisible()

    // 4. Analysis -> Maia vs. Stockfish Move Map + Blindfold toggle + Multi-Chapter Studies
    await page.goto('/#analysis')
    await expect(page.getByRole('heading', { name: 'Maia vs. Stockfish Move Map' })).toBeVisible()
    await page.getByRole('button', { name: 'Blindfold' }).click()
    await expect(page.locator('.board-surface[data-blindfold="true"]')).toBeVisible()
    await page.getByRole('button', { name: 'Show' }).click()

    await page.getByRole('button', { name: 'Chapters' }).click()
    await page.getByLabel('New study book name').fill('Sicilian Prep')
    await page.getByRole('button', { name: 'New study' }).click()
    await expect(page.getByText(/Created study "Sicilian Prep"/)).toBeVisible()
  })

  test('Review displays Game Character, Mistake Tags, Ask Coach drawer, and 9:16 Clip button', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 })
    await page.goto('/#review')
    await page.getByRole('button', { name: 'Review the Opera Game' }).click()
    await page.getByRole('button', { name: 'Run game review', exact: true }).click()

    await expect(page.getByRole('heading', { name: 'Accuracy', exact: true })).toBeVisible({ timeout: 30_000 })
    await expect(page.getByLabel('Game character')).toBeVisible()

    // Ask Coach drawer works offline without API key
    await page.getByRole('button', { name: 'Ask Coach' }).first().click()
    await expect(page.getByLabel('Ask AI Coach')).toBeVisible()
    await page.getByRole('button', { name: /What is the main positional plan/ }).click()
    await expect(page.locator('.coach-chat-msg[data-role="assistant"]').first()).toBeVisible()

    // Move by move shows Mistake Tags + 9:16 Clip button
    await page.getByRole('button', { name: 'Start walkthrough' }).click()
    await expect(page.getByRole('button', { name: '9:16 Clip' })).toBeVisible()
  })
})
