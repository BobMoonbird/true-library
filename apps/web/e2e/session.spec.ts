import { type BrowserContext, expect, type Page, test } from '@playwright/test'

/**
 * Spotify sign-in refresh (#43). Spotify rotates the refresh token, so two tabs refreshing at once
 * must share one refresh; a rejected refresh token shows "Sign in again" and keeps the library.
 */

/** Demo library + tokens that are already past their expiry, so the first API call refreshes. */
async function demoWithExpiredTokens(page: Page) {
  await page.goto('./?demo=reset#/room')
  await expect(page.getByText(/24 records/)).toBeVisible()
  await page.evaluate(
    () =>
      new Promise<void>((resolve, reject) => {
        const open = indexedDB.open('true-library')
        open.onerror = () => reject(open.error)
        open.onsuccess = () => {
          const tx = open.result.transaction('meta', 'readwrite')
          tx.objectStore('meta').put({
            key: 'spotify_tokens',
            value: { access_token: 'A1', refresh_token: 'R1', expires_at: Date.now() - 1000, scope: 's' },
          })
          tx.oncomplete = () => {
            open.result.close()
            resolve()
          }
        }
      }),
  )
}

/** A Spotify that rotates the refresh token on each refresh and rejects an old one. */
async function rotatingSpotify(context: BrowserContext, opts: { reject?: boolean } = {}) {
  const refreshes: string[] = []
  let current = 'R1'
  await context.route('https://accounts.spotify.com/api/token', async (route) => {
    const rt = new URLSearchParams(route.request().postData() ?? '').get('refresh_token') ?? ''
    refreshes.push(rt)
    await new Promise((r) => setTimeout(r, 300)) // let another tab's request start
    if (opts.reject || rt !== current)
      return route.fulfill({
        status: 400,
        contentType: 'application/json',
        body: '{"error":"invalid_grant"}',
      })
    current = `R${refreshes.length + 1}`
    return route.fulfill({
      contentType: 'application/json',
      body: JSON.stringify({ access_token: 'A2', refresh_token: current, expires_in: 3600, scope: 's' }),
    })
  })
  await context.route('https://api.spotify.com/v1/**', (route) =>
    route.fulfill({
      contentType: 'application/json',
      body: JSON.stringify({ id: 'boris', display_name: 'Boris', country: 'NL', images: [] }),
    }),
  )
  return refreshes
}

test('two tabs opening at once share one refresh and both stay signed in', async ({ context, page }) => {
  const refreshes = await rotatingSpotify(context)
  await demoWithExpiredTokens(page)
  const other = await context.newPage()
  // Leave the ?demo=reset address (it would reseed), then open both tabs at once.
  await Promise.all([page.goto('./#/room'), other.goto('./#/room')])
  for (const p of [page, other]) {
    await expect(p.getByTitle('Boris')).toBeVisible()
    await expect(p.getByRole('dialog', { name: 'Spotify signed you out' })).toHaveCount(0)
  }
  // One refresh for both tabs: the second waited for the lock, then used the new tokens.
  expect(refreshes).toEqual(['R1'])
})

test('a rejected refresh token asks to sign in again and keeps the library', async ({ context, page }) => {
  await rotatingSpotify(context, { reject: true })
  await demoWithExpiredTokens(page)
  await page.goto('./#/room')
  const notice = page.getByRole('dialog', { name: 'Spotify signed you out' })
  await expect(notice).toBeVisible()
  await expect(notice.getByRole('button', { name: 'Sign in again' })).toBeVisible()
  await expect(page.getByText(/24 records/)).toBeVisible()
  await notice.getByRole('button', { name: 'Not now' }).click()
  await expect(notice).toHaveCount(0)
  await expect(page.getByRole('banner').getByRole('button', { name: 'Sign in again' })).toBeVisible()
  // Still expired (not "signed out") after a reload.
  await page.reload()
  await expect(page.getByRole('dialog', { name: 'Spotify signed you out' })).toBeVisible()
})
