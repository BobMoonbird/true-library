import { expect, type Page, test } from '@playwright/test'

// Find (UX spec §9) against the ?demo library, which also fakes a Spotify account: the 24 demo
// records, 12 more saved albums, 3 playlists, and catalog-only albums for search.

const counts = (page: Page, text: string) => expect(page.getByText(text)).toBeVisible()

/** Mark a record removed straight in IndexedDB (the remove UI belongs to the shelving step). */
async function removeInDb(page: Page, id: string) {
  await page.evaluate(
    (recordId) =>
      new Promise<void>((resolve, reject) => {
        const open = indexedDB.open('true-library')
        open.onerror = () => reject(open.error)
        open.onsuccess = () => {
          const tx = open.result.transaction('records', 'readwrite')
          const store = tx.objectStore('records')
          const get = store.get(recordId)
          get.onsuccess = () =>
            store.put({ ...get.result, status: 'removed', shelf_id: null, updated_at: Date.now() })
          tx.oncomplete = () => {
            open.result.close()
            resolve()
          }
          tx.onerror = () => reject(tx.error)
        }
      }),
    id,
  )
}

test('search Spotify: library hits link to their place, new ones go on the table', async ({ page }) => {
  await page.goto('./?demo=reset#/find')
  await expect(page.getByRole('heading', { name: 'Find albums' })).toBeVisible()
  await page.getByRole('searchbox', { name: 'Search Spotify' }).fill('radiohead')

  const inRainbows = page.locator('[data-result="spotify:album:demo004"]')
  await expect(inRainbows.getByRole('button', { name: 'Late Night' })).toBeVisible()

  const kidA = page.locator('[data-result="spotify:album:demoxkida"]')
  await kidA.getByRole('button', { name: '+ Add to collection' }).click()
  await expect(page.getByText('Kid A is in New in collection')).toBeVisible()
  await expect(kidA.getByRole('button', { name: 'New in collection' })).toBeVisible()

  await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Room' }).click()
  await counts(page, '25 records · 4 shelves · 5 new in collection')

  // Saved in (demo) Spotify too, so a resync keeps it. (No reload: the URL still has ?demo=reset.)
  await page.goto('./#/find?tab=saved')
  await expect(page.locator('[data-saved="spotify:album:demoxkida"]')).toContainText('in library')
})

test('saved on Spotify: pick two, put them on the table', async ({ page }) => {
  await page.goto('./?demo=reset#/room')
  await counts(page, '24 records · 4 shelves · 4 new in collection')
  await page.goto('./#/find?tab=saved')
  await expect(page.getByText('Saved on Spotify · 39 (15 not in your room)')).toBeVisible()
  await expect(page.locator('[data-saved="spotify:album:demo000"]')).toContainText('in library')
  await expect(page.getByRole('button', { name: 'Add to collection' })).toBeDisabled()

  await page.getByRole('checkbox', { name: 'Heaven or Las Vegas by Cocteau Twins' }).check()
  await page.getByRole('checkbox', { name: /Road trip ’24/ }).check()
  await expect(page.getByText('2 selected')).toBeVisible()
  await page.getByRole('button', { name: 'Add 2 to collection' }).click()

  await expect(page).toHaveURL(/#\/room/)
  await expect(page.getByText('2 records are in New in collection')).toBeVisible()
  await counts(page, '26 records · 4 shelves · 6 new in collection')
})

test('saved on Spotify: select all, then undo', async ({ page }) => {
  await page.goto('./?demo=reset#/room')
  await counts(page, '24 records · 4 shelves · 4 new in collection')
  await page.goto('./#/find?tab=saved')
  await page.getByRole('button', { name: 'Select all' }).click()
  await page.getByRole('button', { name: 'Add 15 to collection' }).click()
  await counts(page, '39 records · 4 shelves · 19 new in collection')
  await page.getByRole('button', { name: 'Undo' }).click()
  await counts(page, '24 records · 4 shelves · 4 new in collection')
})

test('removed records are listed under Saved on Spotify and can be restored', async ({ page }) => {
  await page.goto('./?demo=reset#/room')
  await counts(page, '24 records · 4 shelves · 4 new in collection')
  await removeInDb(page, 'spotify:album:demo001')
  await page.goto('./#/find?tab=saved')

  const removed = page.getByRole('region', { name: 'Removed from your library' })
  await expect(removed.getByText('Removed from your library · 1')).toBeVisible()
  await expect(page.locator('[data-saved="spotify:album:demo001"]')).toHaveCount(0)
  await removed.getByRole('button', { name: 'Restore' }).click()
  await expect(page.getByText('Kind of Blue is back in New in collection')).toBeVisible()
  await expect(removed).toHaveCount(0)

  await page.goto('./#/room')
  await counts(page, '24 records · 4 shelves · 5 new in collection')
})

test('signed out: Find asks to sign in with Spotify', async ({ page }) => {
  await page.goto('./#/find?tab=saved')
  await expect(page.getByRole('heading', { name: 'Bring in your Spotify library' })).toBeVisible()
  await page.getByRole('tab', { name: 'Search Spotify' }).click()
  await expect(page.getByText('Sign in with Spotify to search for albums and playlists.')).toBeVisible()
})
