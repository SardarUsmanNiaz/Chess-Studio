import { expect, test } from '@playwright/test'

test('two friends connect via invite link, play live moves, chat, draw, and open Free Game Review', async ({ context }) => {
  const host = await context.newPage()
  await host.setViewportSize({ width: 1440, height: 900 })
  await host.goto('/#play')

  // Host switches to Play a Friend and creates an invite link
  await host.getByRole('button', { name: 'Play a Friend' }).click()
  await host.getByLabel('Your display name').fill('Alice')
  await host.getByRole('button', { name: '3 min', exact: true }).click()
  await host.getByRole('button', { name: 'Create invite link' }).click()

  const inviteUrl = await host.getByLabel('Shareable invite link').inputValue()
  expect(inviteUrl).toContain('#friend=')

  // Guest opens the invite URL in a second tab
  const guest = await context.newPage()
  await guest.setViewportSize({ width: 1440, height: 900 })
  await guest.goto(inviteUrl)

  // Both tabs connect automatically
  await expect(host.getByText('Your turn')).toBeVisible({ timeout: 10000 })
  await expect(guest.getByText('Alice’s turn')).toBeVisible({ timeout: 10000 })

  // Host (White) plays 1. e4 -> Guest receives it live and gets turn
  await host.locator('#online-friend-key-e2').click()
  await host.locator('#online-friend-key-e4').click()
  await expect(guest.getByText('Your turn')).toBeVisible({ timeout: 5000 })

  // Guest (Black) plays 1... e5 -> Host receives it live
  await guest.locator('#online-friend-key-e7').click()
  await guest.locator('#online-friend-key-e5').click()
  await expect(host.getByText('Your turn')).toBeVisible({ timeout: 5000 })

  // Guest sends quick chat emote -> Host receives it live
  await guest.getByRole('button', { name: 'Good luck!', exact: true }).click()
  await expect(host.getByLabel('Match chat')).toContainText('Good luck!')

  // Host offers draw -> Guest accepts -> Both get Free Game Review CTA
  await host.getByRole('button', { name: 'Offer draw' }).click()
  await expect(guest.getByRole('alert').getByText('Alice offered a draw.')).toBeVisible()
  await guest.getByRole('button', { name: 'Accept', exact: true }).click()

  await expect(host.getByRole('dialog', { name: 'Online match result' })).toContainText('Draw by mutual agreement')
  await expect(guest.getByRole('dialog', { name: 'Online match result' })).toContainText('Draw by mutual agreement')

  // Host clicks Free Game Review and lands directly in Review with the played game
  await host.getByRole('dialog', { name: 'Online match result' }).getByRole('button', { name: 'Free Game Review' }).click()
  await expect(host.getByRole('heading', { name: 'Game review', exact: true })).toBeVisible()
  await expect(host.getByRole('button', { name: 'Run game review', exact: true })).toBeEnabled()
})

test('Rated Puzzles loads the expanded 2,500+ real CC0 puzzle library', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/#puzzles')
  await page.getByRole('button', { name: 'Rated puzzles', exact: true }).click()
  await expect(page.getByRole('button', { name: /All \(2\d{3}\)/ })).toBeVisible({ timeout: 10000 })
})
