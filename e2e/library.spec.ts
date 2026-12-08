import { expect, test, type Page } from '@playwright/test'

const firstGame = '[White "Studio-Tester"]\n[Black "First player"]\n[Result "1-0"]\n[TimeControl "600+5"]\n\n1. e4 c5 2. Nf3 d6 1-0'
const secondGame = '[White "Second player"]\n[Black "Studio-Tester"]\n[Result "1/2-1/2"]\n\n1. d4 d5 2. c4 e6 1/2-1/2'

async function openLibrary(page: Page) {
  await page.goto('/')
  await page.getByRole('navigation').getByText(/^(Game )?Library$/i).click()
  await expect(page.getByRole('heading', { name: 'Game library' })).toBeVisible()
}

test('imports a local collection and retains edited tags across reload', async ({ page }) => {
  await openLibrary(page)
  await page.getByRole('button', { name: 'Import games' }).click()
  const importer = page.getByRole('dialog', { name: 'Import games' })
  await importer.getByRole('button', { name: 'PGN file or text' }).click()
  await importer.getByLabel('Your username (optional)').fill('studio-tester')
  await importer.locator('input[type=file]').setInputFiles({ name: 'games.pgn', mimeType: 'application/x-chess-pgn', buffer: Buffer.from(`${firstGame}\n\n${secondGame}`) })
  await expect(importer.getByLabel('PGN notation')).toHaveValue(/First player/)
  await importer.getByRole('button', { name: 'Add games' }).click()
  await expect(page.getByText('Imported 2 games.')).toBeVisible()
  await expect(page.getByRole('region', { name: 'Saved games' }).getByText(/Sicilian Defense/)).toBeVisible()

  await page.getByRole('button', { name: 'Edit tags for Studio-Tester versus First player' }).click()
  const editor = page.getByRole('dialog', { name: 'Edit game details' })
  await editor.getByLabel('Tags', { exact: true }).fill('Tournament, rapid, tournament')
  await editor.getByRole('button', { name: 'Save changes' }).click()
  await expect(page.getByRole('button', { name: 'Tournament', exact: true })).toBeVisible()

  await openLibrary(page)
  await page.getByRole('button', { name: 'Tournament', exact: true }).click()
  await expect(page.getByText('1 of 2 games')).toBeVisible()
  await page.getByRole('button', { name: 'Clear filters' }).click()
  await page.getByLabel('Your color').selectOption('b')
  await expect(page.getByText('Second player', { exact: true })).toBeVisible()
  await expect(page.getByText('First player', { exact: true })).toBeHidden()
})

test('imports recent Chess.com and Lichess games through their public endpoints', async ({ page }) => {
  const headers = { 'access-control-allow-origin': '*' }
  const archive = 'https://api.chess.com/pub/player/studio-tester/games/2026/11'
  await page.route('https://api.chess.com/pub/player/studio-tester/games/archives', (route) => route.fulfill({ headers, json: { archives: [archive] } }))
  await page.route(archive, (route) => route.fulfill({ headers, json: { games: [{ url: 'https://www.chess.com/game/live/23', rules: 'chess', pgn: firstGame, end_time: 1780000000, time_class: 'rapid' }] } }))
  await page.route(/^https:\/\/lichess\.org\/api\/games\/user\/studio-tester\?/, (route) => route.fulfill({ headers, contentType: 'application/x-ndjson', body: JSON.stringify({ id: 'L1ch3558', variant: 'standard', pgn: secondGame, createdAt: 1780000000000 }) }))
  await openLibrary(page)

  await page.getByRole('button', { name: 'Import games' }).click()
  await page.getByLabel('Chess.com username').fill('Studio-Tester')
  await page.getByRole('button', { name: 'Add games' }).click()
  await expect(page.getByText('Imported 1 game.')).toBeVisible()
  await expect(page.getByText('You played White')).toBeVisible()

  await page.getByRole('button', { name: 'Import games' }).click()
  await page.getByRole('button', { name: 'Lichess', exact: true }).click()
  await page.getByLabel('Lichess username').fill('Studio-Tester')
  await page.getByRole('button', { name: 'Add games' }).click()
  await expect(page.getByText('Imported 1 game.')).toBeVisible()
  await expect(page.getByText('You played Black')).toBeVisible()
  await expect(page.getByRole('region', { name: 'Saved games' }).getByText('2 games', { exact: true })).toBeVisible()

  await page.getByRole('listitem').filter({ hasText: 'First player' }).getByRole('button', { name: 'Analyze', exact: true }).click()
  await expect(page.getByText('Saved locally', { exact: true })).toBeVisible()
  await page.reload()
  await page.getByRole('button', { name: 'Save to library', exact: true }).click()
  await expect(page.getByRole('status').filter({ hasText: 'Game saved to your library.' })).toBeVisible()
  await page.getByRole('link', { name: 'Library', exact: true }).click()
  await expect(page.getByRole('region', { name: 'Saved games' }).getByText('2 games', { exact: true })).toBeVisible()
  await expect(page.getByRole('listitem').filter({ hasText: 'First player' })).toHaveCount(1)
})

test('refreshes existing Chess.com games with the exact published accuracy scores', async ({ page }) => {
  const headers = { 'access-control-allow-origin': '*' }
  const endpoint = 'https://api.chess.com/pub/player/studio-tester/games/'
  const archive = `${endpoint}2026/11`
  let accuracies: { white: number; black: number } | undefined
  await page.route(`${endpoint}archives`, (route) => route.fulfill({ headers, json: { archives: [archive] } }))
  await page.route(archive, (route) => route.fulfill({ headers, json: { games: [{
    url: 'https://www.chess.com/game/live/23', rules: 'chess', pgn: firstGame, end_time: 1780000000, accuracies,
  }] } }))
  await openLibrary(page)

  async function importArchive() {
    await page.getByRole('button', { name: 'Import games', exact: true }).click()
    await page.getByLabel('Chess.com username').fill('Studio-Tester')
    await page.getByRole('button', { name: 'Add games', exact: true }).click()
  }

  await importArchive()
  await expect(page.getByText('Imported 1 game.')).toBeVisible()
  await page.getByRole('button', { name: 'Edit tags for Studio-Tester versus First player' }).click()
  await page.getByLabel('Tags', { exact: true }).fill('Club night')
  await page.getByRole('button', { name: 'Save changes' }).click()
  accuracies = { white: 91.7, black: 83.2 }
  await importArchive()
  await expect(page.getByText(/Updated Chess\.com accuracy for 1 game/)).toBeVisible({ timeout: 7000 })
  await page.getByRole('button', { name: 'Cancel', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Club night', exact: true })).toBeVisible()
  await page.reload()
  await page.getByRole('button', { name: 'Review', exact: true }).click()
  await expect(page.getByText('91.7%', { exact: true })).toBeVisible()
  await expect(page.getByText('83.2%', { exact: true })).toBeVisible()
  await page.getByLabel('Review depth').selectOption('12')
  await page.getByRole('button', { name: 'Run game review', exact: true }).click()
  const accuracy = page.getByRole('region', { name: 'Both players’ accuracy and move counts' })
  await expect(accuracy.getByText('91.7%', { exact: true })).toBeVisible({ timeout: 30000 })
  await expect(accuracy.getByText('83.2%', { exact: true })).toBeVisible()
  await expect(accuracy.getByText('Depth 12', { exact: false })).toBeVisible()
})
