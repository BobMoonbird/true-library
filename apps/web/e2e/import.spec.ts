import { expect, type Page, test } from '@playwright/test'

/**
 * A big library import (#48) against a fake Spotify Web API: 3,000 saved albums served slowly,
 * with a rate limit along the way. Reading carries on when you leave Find, shows in the top bar,
 * and an interrupted read (reload) picks up where it stopped.
 */

const ALBUMS = 3000
const PLAYLISTS = 30

function album(i: number) {
  const id = `big${String(i).padStart(4, '0')}`
  return {
    added_at: new Date(Date.UTC(2026, 11, 1) - i * 86_400_000).toISOString(),
    album: {
      id,
      uri: `spotify:album:${id}`,
      name: `Album ${i}`,
      album_type: 'album',
      artists: [{ id: 'ar', name: `Artist ${i % 50}`, uri: 'spotify:artist:ar' }],
      images: [],
      release_date: '1999',
      release_date_precision: 'year',
      total_tracks: 10,
    },
  }
}

function playlist(i: number) {
  return {
    id: `pl${i}`,
    uri: `spotify:playlist:pl${i}`,
    name: `Mix ${i}`,
    description: null,
    images: null,
    owner: { id: 'boris', display_name: 'Boris' },
    collaborative: false,
    snapshot_id: 's',
  }
}

async function fakeSpotify(page: Page, albumOffsets: number[], delayMs: number) {
  let limited = false
  await page.route('https://api.spotify.com/v1/**', async (route) => {
    const url = new URL(route.request().url())
    const path = url.pathname.replace('/v1', '')
    const offset = Number(url.searchParams.get('offset') ?? 0)
    const limit = Number(url.searchParams.get('limit') ?? 20)
    const json = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
      route.fulfill({ status, contentType: 'application/json', headers, body: JSON.stringify(body) })
    if (path === '/me') return json({ id: 'boris', display_name: 'Boris', uri: 'spotify:user:boris' })
    const paged = (total: number, make: (i: number) => unknown) => {
      const items = Array.from({ length: Math.max(0, Math.min(limit, total - offset)) }, (_, k) =>
        make(offset + k),
      )
      const next =
        offset + limit < total
          ? `https://api.spotify.com/v1${path}?offset=${offset + limit}&limit=${limit}`
          : null
      return json({ items, total, limit, offset, next })
    }
    if (path === '/me/albums') {
      albumOffsets.push(offset)
      await new Promise((r) => setTimeout(r, delayMs))
      if (offset === 500 && !limited) {
        limited = true
        return json({ error: { status: 429, message: 'API rate limit exceeded' } }, 429, {
          'Retry-After': '1',
        })
      }
      return paged(ALBUMS, album)
    }
    if (path === '/me/playlists') return paged(PLAYLISTS, playlist)
    return route.fulfill({ status: 204, body: '' })
  })
}

async function signIn(page: Page) {
  await page.goto('./#/room')
  await page.evaluate(
    () =>
      new Promise<void>((resolve, reject) => {
        const open = indexedDB.open('true-library')
        open.onerror = () => reject(open.error)
        open.onsuccess = () => {
          const tx = open.result.transaction('meta', 'readwrite')
          tx.objectStore('meta').put({
            key: 'spotify_tokens',
            value: {
              access_token: 'fake',
              refresh_token: 'fake',
              expires_at: Date.now() + 3_600_000,
              scope: 'user-library-read',
            },
          })
          tx.oncomplete = () => {
            open.result.close()
            resolve()
          }
        }
      }),
  )
}

test('a 3,000-album import shows progress, carries on off-screen and resumes after a reload', async ({
  page,
}) => {
  test.setTimeout(90_000)
  const offsets: number[] = []
  await fakeSpotify(page, offsets, 120)
  await signIn(page)
  await page.goto('./#/find?tab=saved')
  await page.reload()

  await expect(page.getByText('Reading your Spotify library…')).toBeVisible()
  await expect(page.getByText(/of 3,000 albums/)).toBeVisible()
  await expect(page.getByText(/You can leave this screen/)).toBeVisible()

  // Leave Find: the read keeps going and shows in the top bar.
  await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Room' }).click()
  const pill = page.locator('[data-scan-pill]')
  await expect(pill).toBeVisible()
  await expect(pill).toContainText(/of 3,000 albums/)
  await expect.poll(() => Math.max(...offsets), { timeout: 30_000 }).toBeGreaterThanOrEqual(1200)

  // Reload mid-read: the next read starts where the checkpoint left off, not at 0.
  offsets.length = 0
  await page.reload()
  await page.goto('./#/find?tab=saved')
  await expect(page.getByText(/already read/)).toBeVisible({ timeout: 15_000 })
  expect(offsets[0]).toBeGreaterThan(0)
  expect(offsets).not.toContain(0)

  await expect(page.getByText(`Saved on Spotify · ${ALBUMS + PLAYLISTS}`)).toBeVisible({ timeout: 60_000 })
})
