import { expect, test } from '@playwright/test'

test('app loads under the /true-library/ base path', async ({ page }) => {
  await page.goto('./')
  await expect(page.getByRole('heading', { name: 'True Library' })).toBeVisible()
})
