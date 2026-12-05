import { expect, type Page, test } from '@playwright/test'

/** Opens Style from the top bar (desktop) or the tab bar (phone). */
async function openStyle(page: Page) {
  await page.getByRole('button', { name: 'Style' }).first().click()
  return page.getByRole('dialog', { name: 'Style' })
}

test('switching the wallpaper repaints the room and survives a reload', async ({ page }) => {
  await page.goto('./?demo=reset#/room')
  const wall = page.locator('.tl-wall').first()
  await expect(wall).toHaveAttribute('data-wallpaper', 'living_room')

  const sheet = await openStyle(page)
  const lateNight = sheet.getByRole('button', { name: 'Late night' })
  await lateNight.click()
  await expect(lateNight).toHaveAttribute('aria-pressed', 'true')
  await expect(wall).toHaveAttribute('data-wallpaper', 'late_night')

  await page.goto('./#/room')
  await expect(page.locator('.tl-wall').first()).toHaveAttribute('data-wallpaper', 'late_night')
})

test('wood, format and side B pause are stored on the room', async ({ page }) => {
  await page.goto('./?demo=reset#/room')
  const sheet = await openStyle(page)

  await sheet.getByRole('button', { name: /White ash/ }).click()
  await expect(page.locator('html')).toHaveAttribute('data-wood', 'ash')

  await expect(sheet.getByRole('button', { name: /^Vinyl/ })).toHaveAttribute('aria-pressed', 'true')
  await expect(sheet.getByRole('button', { name: /^CD/ })).toBeDisabled()
  await expect(sheet.getByRole('button', { name: /^Cassette/ })).toBeDisabled()

  const sideB = sheet.getByRole('switch', { name: /side B/ })
  await expect(sideB).toHaveAttribute('aria-checked', 'true')
  await sideB.click()
  await expect(sideB).toHaveAttribute('aria-checked', 'false')

  await page.goto('./#/room')
  await expect(page.locator('html')).toHaveAttribute('data-wood', 'ash')
  const again = await openStyle(page)
  await expect(again.getByRole('switch', { name: /side B/ })).toHaveAttribute('aria-checked', 'false')
  await expect(again.getByRole('button', { name: /White ash/ })).toHaveAttribute('aria-pressed', 'true')
})

test('the shelf view is chosen in Style and survives a reload (#58)', async ({ page }) => {
  await page.goto('./?demo=reset#/room')
  const sheet = await openStyle(page)
  await expect(sheet.getByRole('button', { name: /^Covers/ })).toHaveAttribute('aria-pressed', 'true')

  // Keyboard path: Tab to the choice, Enter picks it.
  const spines = sheet.getByRole('button', { name: /^Spines/ })
  await spines.focus()
  await page.keyboard.press('Enter')
  await expect(spines).toHaveAttribute('aria-pressed', 'true')
  await expect(page.locator('[data-shelf] [data-record-id]').first()).toBeVisible()
  await expect(page.locator('[class*="cubby"][class*="spines"]').first()).toBeVisible()

  await page.goto('./#/room')
  await expect(page.locator('[class*="cubby"][class*="spines"]').first()).toBeVisible()
  const again = await openStyle(page)
  await expect(again.getByRole('button', { name: /^Spines/ })).toHaveAttribute('aria-pressed', 'true')
})

test('new materials and the shelf builder are stored on the room (#55)', async ({ page }) => {
  await page.goto('./?demo=reset#/room')
  const html = page.locator('html')
  await expect(html).toHaveAttribute('data-shelf-frame', 'cabinet')
  const sheet = await openStyle(page)

  await sheet.getByRole('button', { name: /Plywood/ }).click()
  await sheet.getByRole('button', { name: /^Brass/ }).click()
  await sheet.getByRole('button', { name: /^Chunky/ }).click()
  await expect(html).toHaveAttribute('data-wood', 'plywood')
  await expect(html).toHaveAttribute('data-shelf-frame', 'brass')
  await expect(html).toHaveAttribute('data-shelf-edge', 'chunky')

  await page.goto('./#/room')
  await expect(html).toHaveAttribute('data-shelf-frame', 'brass')
  await expect(html).toHaveAttribute('data-shelf-edge', 'chunky')
  await expect(html).toHaveAttribute('data-wood', 'plywood')
})

test('Esc closes the Style sheet', async ({ page }) => {
  await page.goto('./?demo=reset#/room')
  const sheet = await openStyle(page)
  await expect(sheet).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(sheet).toBeHidden()
})
