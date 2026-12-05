import { expect, type Page, test } from '@playwright/test'

/** Opens Style from the top bar (desktop) or the tab bar (phone). */
async function openStyle(page: Page) {
  await page.getByRole('button', { name: 'Style' }).first().click()
  return page.getByRole('dialog', { name: 'Style' })
}

test('picking CD or cassette swaps the player furniture and survives a reload', async ({ page }) => {
  await page.goto('./?demo=reset#/play')
  const html = page.locator('html')
  await expect(html).toHaveAttribute('data-format', 'vinyl')
  const player = page.locator('[data-player]')
  await expect(player).toHaveCount(0)

  const sheet = await openStyle(page)
  const cd = sheet.getByRole('button', { name: /^CD/ })
  await cd.click()
  await expect(cd).toHaveAttribute('aria-pressed', 'true')
  await expect(html).toHaveAttribute('data-format', 'cd')
  await expect(page.locator('[data-player="cd"]').first()).toBeAttached()

  await sheet.getByRole('button', { name: /^Cassette/ }).click()
  await expect(html).toHaveAttribute('data-format', 'cassette')
  await expect(page.locator('[data-player="cassette"]').first()).toBeAttached()

  await page.goto('./#/play')
  await expect(html).toHaveAttribute('data-format', 'cassette')
  await expect(page.locator('[data-player="cassette"]').first()).toBeAttached()
  // the new player is the same drop target as the turntable
  await expect(page.locator('[data-player="cassette"]').first()).toHaveAttribute('data-drop', 'player')
})

test('format never changes the library: same records on the shelves', async ({ page }) => {
  await page.goto('./?demo=reset#/room')
  const records = page.locator('[data-record-id]')
  await expect(records.first()).toBeVisible()
  const before = await records.count()

  const sheet = await openStyle(page)
  await sheet.getByRole('button', { name: /^CD/ }).click()
  await page.keyboard.press('Escape')
  await expect(page.locator('html')).toHaveAttribute('data-format', 'cd')
  await expect(records).toHaveCount(before)
})
