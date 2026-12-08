import { expect, test } from '@playwright/test'

test('explores an independent board while live clocks and the tournament advance', async ({ page }) => {
  const headers = { 'access-control-allow-origin': '*' }
  await page.route('https://lichess.org/api/broadcast/top', (route) => route.fulfill({ headers, json: {
    active: [{ tour: { name: 'Club Championship' }, round: { id: 'roundAb2', name: 'Final', ongoing: true } }],
  } }))
  await page.addInitScript(() => {
    const original = window.fetch.bind(window)
    window.fetch = (input, init) => {
      if (!String(input).includes('/stream/broadcast/round/roundAb2')) return original(input, init)
      return Promise.resolve(new Response(new ReadableStream({
        start(controller) {
          window.addEventListener('broadcast-test-frame', (event) => {
            controller.enqueue(new TextEncoder().encode((event as CustomEvent<string>).detail))
          })
        },
      })))
    }
  })
  const frame = (moves: string) => page.evaluate((pgn) => window.dispatchEvent(new CustomEvent('broadcast-test-frame', { detail: pgn })),
    `[Event "Final"]\n[White "Ana"]\n[Black "Lee"]\n[TimeControl "600+0"]\n[Result "*"]\n\n${moves} *\n\n\n`)
  const initial = '1. e4 {[%clk 0:08:52]} e5 {[%clk 0:08:59]}'
  await page.goto('/#watch')
  await page.getByRole('button', { name: /Club Championship/ }).click()
  await expect(page.getByText('Connected live')).toBeVisible()
  await frame(initial)
  const board = page.getByRole('region', { name: 'Broadcast position' })
  await expect(board.getByRole('timer', { name: 'White clock' })).toHaveAttribute('data-running', 'true')
  await expect(board.getByRole('timer', { name: 'White clock' })).toHaveText('8:51', { timeout: 4000 })
  await frame(initial)
  await expect(board.getByRole('timer', { name: 'White clock' })).not.toHaveText('8:52')
  await expect(board.getByRole('timer', { name: 'Black clock' })).toHaveText('8:59')
  await board.getByRole('button', { name: 'Best next move' }).click()
  await expect(board.getByRole('status').filter({ hasText: 'Stockfish recommends' })).toBeVisible({ timeout: 20000 })
  await expect(page.getByRole('switch', { name: 'Live analysis' })).toHaveAttribute('aria-checked', 'false')
  await board.locator('#broadcast-square-d2').click()
  await board.locator('#broadcast-square-d4').click()
  await expect(board.getByText('Your variation', { exact: true })).toBeVisible()
  await frame(initial + ' 2. Nf3 {[%clk 0:08:34]}')
  await expect(board.getByRole('timer', { name: 'Black clock' })).toHaveAttribute('data-running', 'true')
  await expect(board.locator('#broadcast-square-d4 [data-piece]')).toHaveAttribute('data-piece', 'wP')
  await board.getByRole('button', { name: 'Reset to live' }).click()
  await expect(board.locator('#broadcast-square-f3 [data-piece]')).toHaveAttribute('data-piece', 'wN')
  await expect(board.locator('#broadcast-square-d2 [data-piece]')).toHaveAttribute('data-piece', 'wP')
  await board.getByRole('button', { name: 'Set up position' }).click()
  const editor = page.getByRole('dialog', { name: 'Set up position' })
  await editor.getByLabel('Side to move').selectOption('w')
  await editor.getByRole('button', { name: 'Apply position' }).click()
  await expect(board.getByText('Your variation', { exact: true })).toBeVisible()
  await board.getByRole('button', { name: 'Reset to live' }).click()
  await expect(board.getByRole('button', { name: 'Reset to live' })).toBeDisabled()
})

test('opens a live broadcast round, follows a board result, and saves the position for analysis', async ({ page }) => {
  const headers = { 'access-control-allow-origin': '*' }
  const id = 'roundAb1'
  const board = 'https://lichess.org/broadcast/test-open/round-1/roundAb1/boardAb1'
  await page.route('https://lichess.org/api/broadcast/top', (route) => route.fulfill({ headers, json: {
    active: [{ tour: { name: 'Test Open' }, round: { id, name: 'Round 1', ongoing: true } }],
  } }))
  await page.route(`https://lichess.org/api/stream/broadcast/round/${id}.pgn?clocks=true`, (route) => route.fulfill({
    headers, contentType: 'application/x-chess-pgn',
    body: `[Event "Test Open"]\n[Site "${board}"]\n[White "Asha"]\n[Black "Mateo"]\n[Result "*"]\n\n1. e4 {[%clk 0:08:52]} e5 *\n\n\n[Event "Test Open"]\n[Site "${board}"]\n[White "Asha"]\n[Black "Mateo"]\n[Result "1-0"]\n\n1. e4 {[%clk 0:08:52]} e5 2. Nf3 {[%clk 0:08:42]} 1-0\n\n\n`,
  }))

  await page.goto('/#watch')
  await page.getByRole('button', { name: /Test Open.*Live/ }).click()
  const position = page.getByRole('region', { name: 'Broadcast position' })
  await expect(position.locator('#broadcast-square-f3 [data-piece]')).toHaveAttribute('data-piece', 'wN')
  await expect(position.getByLabel('White clock')).toHaveText('8:42')
  await expect(page.getByRole('region', { name: 'Round boards' }).getByRole('combobox')).toContainText('Asha vs Mateo')
  const liveAnalysis = page.getByRole('region', { name: 'Live analysis' })
  const engineToggle = liveAnalysis.getByRole('switch', { name: 'Live analysis' })
  await engineToggle.click()
  await expect(liveAnalysis.getByText('Black to move', { exact: true })).toBeVisible()
  await expect(position.locator('marker[id*="-arrowhead-"]')).toHaveCount(1, { timeout: 20000 })
  await position.getByRole('button', { name: 'Previous move' }).click()
  await expect(position.locator('#broadcast-square-g1 [data-piece]')).toHaveAttribute('data-piece', 'wN')
  await expect(liveAnalysis.getByText('Earlier position · White to move', { exact: true })).toBeVisible()
  await expect(position.locator('marker[id*="-arrowhead-"]')).toHaveCount(1, { timeout: 20000 })
  await engineToggle.click()
  await expect(position.locator('marker[id*="-arrowhead-"]')).toHaveCount(0)
  await page.getByRole('button', { name: 'Save position', exact: true }).click()
  await expect(page.getByRole('status').filter({ hasText: 'Position saved to your library.' })).toBeVisible()
  await page.getByRole('button', { name: 'Open in analysis', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Analysis board' })).toBeVisible()
  await expect(page.locator('#study-square-g1 [data-piece]')).toHaveAttribute('data-piece', 'wN')
  await expect(page.locator('#study-square-e5 [data-piece]')).toHaveAttribute('data-piece', 'bP')
})

test('finds a similar pawn structure in another saved game and opens its exact position', async ({ page }) => {
  const sample = '[White "Asha"]\n[Black "Mateo"]\n\n1. d4 d5 2. Nf3 Nf6 3. c4 e6 *\n\n[White "Mei"]\n[Black "Noor"]\n\n1. Nf3 d5 2. d4 e6 3. c4 Nf6 4. Nc3 Be7 *'
  await page.goto('/#library')
  await page.getByRole('button', { name: 'Import games' }).click()
  const importer = page.getByRole('dialog', { name: 'Import games' })
  await importer.getByRole('button', { name: 'PGN file or text' }).click()
  await importer.getByLabel('PGN notation').fill(sample)
  await importer.getByRole('button', { name: 'Add games' }).click()
  await page.getByRole('listitem').filter({ hasText: 'Asha' }).getByRole('button', { name: 'Analyze', exact: true }).click()
  await page.getByRole('button', { name: 'Last position' }).click()
  await page.getByRole('button', { name: 'Find similar positions' }).click()
  const matches = page.getByRole('dialog', { name: 'Similar positions' })
  await expect(matches.getByRole('button', { name: /Mei vs Noor.*Same pawn structure/ })).toBeVisible()
  await expect(matches.getByRole('button', { name: /Asha vs Mateo/ })).toHaveCount(0)
  await matches.getByRole('button', { name: /Mei vs Noor/ }).click()
  await expect(page.getByRole('group', { name: 'Analysis chessboard' }).locator('#study-square-f6 [data-piece]')).toHaveAttribute('data-piece', 'bN')
  await expect(page.getByRole('button', { name: 'Nf6', exact: true })).toHaveAttribute('aria-current', 'step')

  await page.getByRole('link', { name: 'Library', exact: true }).click()
  await page.getByRole('listitem').filter({ hasText: 'Asha' }).getByRole('button', { name: 'Review', exact: true }).click()
  await page.getByRole('button', { name: 'Last review position' }).click()
  await page.getByRole('button', { name: 'Find similar positions' }).click()
  await expect(matches.getByRole('button', { name: /Mei vs Noor.*Same pawn structure/ })).toBeVisible()
})
