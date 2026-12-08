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
  await expect(sheet.getByRole('button', { name: /^CD/ })).toBeEnabled()
  await expect(sheet.getByRole('button', { name: /^Cassette/ })).toBeEnabled()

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

/** A bright 1200×800 test photo, drawn in the page (no binary fixture). */
async function photoBytes(page: Page): Promise<Buffer> {
  const dataUrl = await page.evaluate(() => {
    const c = document.createElement('canvas')
    c.width = 1200
    c.height = 800
    const g = c.getContext('2d')
    if (!g) throw new Error('no canvas')
    g.fillStyle = '#f3e6c8'
    g.fillRect(0, 0, 1200, 800)
    g.fillStyle = '#5a7d9a'
    g.fillRect(700, 100, 300, 400)
    return c.toDataURL('image/png')
  })
  return Buffer.from(dataUrl.split(',')[1] ?? '', 'base64')
}

test('my own photo becomes the wall, stays after a reload, and can be turned off and removed', async ({
  page,
}) => {
  await page.goto('./?demo=reset#/room')
  const sheet = await openStyle(page)
  await sheet
    .getByLabel('Choose a photo for the wall')
    .setInputFiles({ name: 'room.png', mimeType: 'image/png', buffer: await photoBytes(page) })

  const layer = page.locator('.tl-wall .tl-photo-wall img').first()
  await expect(layer).toBeVisible()
  // The picture really decodes (a CSP without blob: leaves a broken image that is still "visible").
  await expect.poll(() => layer.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBe(1200)
  const onSwitch = sheet.getByRole('switch', { name: 'My photo on the wall' })
  await expect(onSwitch).toHaveAttribute('aria-checked', 'true')
  // The bright photo gets a heavy veil, and the room's ink turns pale.
  const dim = Number(
    await page
      .locator('.tl-photo-wall')
      .first()
      .evaluate((el) => getComputedStyle(el).getPropertyValue('--dim')),
  )
  expect(dim).toBeGreaterThanOrEqual(0.7)

  // Framing with the keyboard is stored.
  const frame = sheet.getByRole('button', { name: /Photo position/ })
  await frame.focus()
  await page.keyboard.press('ArrowLeft')
  await expect(layer).not.toHaveCSS('object-position', '50% 50%')

  await page.goto('./#/room')
  await expect(page.locator('.tl-wall .tl-photo-wall img').first()).toBeVisible()

  const again = await openStyle(page)
  await again.getByRole('switch', { name: 'My photo on the wall' }).click()
  await expect(page.locator('.tl-photo-wall')).toHaveCount(0)
  await expect(page.locator('.tl-wall').first()).toHaveAttribute('data-wallpaper', 'living_room')

  await again.getByRole('button', { name: 'Remove photo' }).click()
  await expect(again.getByRole('button', { name: 'Use my own photo…' })).toBeVisible()
})

test('record names can be hidden from the shelves and come back after a reload', async ({ page }) => {
  await page.goto('./?demo=reset#/room')
  const firstRecord = page.locator('[data-shelf] [data-record-id]').first()
  const name = firstRecord.locator('div').last()
  await expect(name).toBeVisible()

  const sheet = await openStyle(page)
  const names = sheet.getByRole('switch', { name: 'Show record names' })
  await expect(names).toHaveAttribute('aria-checked', 'true')
  await names.click()
  await expect(names).toHaveAttribute('aria-checked', 'false')
  await expect(page.locator('html')).toHaveAttribute('data-record-names', 'off')
  await expect(name).toBeHidden()
  // The record keeps its name for screen readers.
  await expect(firstRecord).toHaveAttribute('aria-label', / by /)
  // …and the sleeve stands right on the shelf, with no empty caption row under it.
  const gap = await firstRecord.evaluate((el) => {
    const cubby = el.closest('[data-shelf]') as HTMLElement
    return cubby.getBoundingClientRect().bottom - el.getBoundingClientRect().bottom
  })
  expect(gap).toBeLessThanOrEqual(2)

  await page.goto('./#/room')
  await expect(page.locator('html')).toHaveAttribute('data-record-names', 'off')
  await expect(page.locator('[data-shelf] [data-record-id]').first().locator('div').last()).toBeHidden()
})
