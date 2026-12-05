import { expect, test } from '@playwright/test'

// Flip bin drawn as a crate digger (#51): same interaction as before, plus a crate and a divider
// card. Set the layout directly so this doesn't depend on where the layout switch lives.
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('tl-shelf-layout', 'bin'))
})

test('each crate starts with a divider card naming the shelf, and records still open on tap', async ({
  page,
}) => {
  await page.goto('./?demo=reset#/room')
  const crate = page.locator('[data-drop="shelf"]').first()
  const label = crate.locator('xpath=following-sibling::div[1]').getByRole('button').first()
  const name = await label.textContent()

  const divider = crate.locator(':scope > div[aria-hidden="true"]')
  await expect(divider).toHaveCount(1)
  await expect(divider).toContainText((name ?? '').replace('🔒', '').trim(), { ignoreCase: true })

  // The divider sits in front of the sleeves, never on top of them.
  const first = crate.locator('[data-record-id]').first()
  const d = await divider.boundingBox()
  const r = await first.boundingBox()
  expect(d && r && d.x < r.x).toBeTruthy()

  // Sleeves overlap like a fanned bin: only the left part of each one shows.
  await first.click({ position: { x: 12, y: 40 } })
  await expect(page.getByRole('dialog')).toBeVisible()
})
