import { expect, test } from '@playwright/test'

test('a fresh install opens an empty room under the /true-library/ base path', async ({ page }) => {
  await page.goto('./')
  await expect(page).toHaveURL(/\/true-library\/#\/room$/)
  await expect(page.getByRole('heading', { name: 'An empty room' })).toBeVisible()
})

test('the demo library fills the shelves and the table', async ({ page }) => {
  await page.goto('./?demo=reset#/room')
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  await expect(page.getByText(/24 records · 4 shelves · 4 on the table/)).toBeVisible()
  await expect(page.locator('[data-drop="shelf"]')).toHaveCount(4)
})

test('the three destinations are reachable', async ({ page }) => {
  await page.goto('./?demo=reset#/room')
  const nav = page.getByRole('navigation', { name: 'Main' })
  await nav.getByRole('link', { name: 'Find' }).click()
  await expect(page).toHaveURL(/#\/find/)
  await expect(page.getByRole('heading', { name: 'Find albums' })).toBeVisible()
  await nav.getByRole('link', { name: 'Play' }).click()
  await expect(page.getByRole('heading', { name: 'Play' })).toBeVisible()
  await nav.getByRole('link', { name: 'Room' }).click()
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
})

test('the shelf layout switch remembers the choice', async ({ page }) => {
  await page.goto('./?demo=reset#/room')
  const spines = page.getByRole('button', { name: 'Spines' })
  await spines.click()
  await expect(spines).toHaveAttribute('aria-pressed', 'true')
  await page.reload()
  await expect(page.getByRole('button', { name: 'Spines' })).toHaveAttribute('aria-pressed', 'true')
})
