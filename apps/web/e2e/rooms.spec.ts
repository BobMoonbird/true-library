import { expect, test } from '@playwright/test'

/** #52 quiet gallery and #53 listening nook (epic #19). */
test.describe('room vibes: gallery and listening nook', () => {
  test('the gallery hangs the face-out sleeve under a track of spotlights', async ({ page }) => {
    await page.goto('./?demo=reset#/room')
    await page.getByRole('button', { name: 'Style' }).first().click()
    await page
      .getByRole('dialog', { name: 'Style' })
      .getByRole('button', { name: /Quiet gallery/ })
      .click()
    await page
      .getByRole('dialog', { name: 'Style' })
      .getByRole('button', { name: /^Spines/ })
      .click()
    await page.keyboard.press('Escape')

    const room = page.locator('[data-room]')
    await expect(room).toHaveAttribute('data-room', 'gallery')
    await expect(page.locator('.tl-wall').first()).toHaveAttribute('data-wallpaper', 'gallery')
    await expect(room).toHaveAttribute('data-layout', 'spines')
    // The face-out record gets a mat (box-shadow outside the art), never anything drawn on the art itself.
    const face = page.locator('[data-drop="shelf"] > [data-record-id]:not([style])').first()
    await expect(face).toHaveCSS('box-shadow', /251, 250, 247/)
    await expect(page.locator('[data-weather]')).toHaveCount(0)
  })

  test('the listening nook has a window with the chosen weather, still under reduced motion', async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.goto('./?demo=reset#/room')
    await page.evaluate(() => localStorage.setItem('tl.weather', 'snow'))
    await page.getByRole('button', { name: 'Style' }).first().click()
    await page
      .getByRole('dialog', { name: 'Style' })
      .getByRole('button', { name: /Listening nook/ })
      .click()
    await page.keyboard.press('Escape')

    const win = page.locator('[data-weather]')
    await expect(win).toHaveAttribute('data-weather', 'snow')
    await expect(win.locator('.tl-w1')).toHaveCSS('animation-name', 'none')
    await page.evaluate(() => localStorage.removeItem('tl.weather'))
  })
})
