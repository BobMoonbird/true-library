import { expect, test } from '@playwright/test'

test('the room is lit by the time of day, and a tint never touches the artwork', async ({ page }) => {
  await page.goto('./?demo=reset&light=night&tint=%235a7bd0#/room')
  await expect(page.locator('html')).toHaveAttribute('data-light', 'night')
  const wall = page.locator('[data-room-light] > .tl-wall').first()
  await expect(wall).toBeVisible()
  const layer = await wall.evaluate((el) => getComputedStyle(el, '::after').backgroundImage)
  expect(layer).toContain('radial-gradient')
  // Covers render as served: no filter, blend or overlay from the light.
  const cover = page.locator('img:visible').first()
  await expect(cover).toBeVisible()
  const style = await cover.evaluate((el) => {
    const s = getComputedStyle(el)
    return { filter: s.filter, blend: s.mixBlendMode }
  })
  expect(style).toEqual({ filter: 'none', blend: 'normal' })
})

test('golden hour preview', async ({ page }) => {
  await page.goto('./?demo=reset&light=golden#/room')
  await expect(page.locator('html')).toHaveAttribute('data-light', 'golden')
})
