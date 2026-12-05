import { expect, type Page, test } from '@playwright/test'

/**
 * Stack + Play (build-plan step 9, UX spec §4 and §10) against a fake Spotify Web API.
 * The demo library supplies the records; the fake answers /me/player like the real one, so these
 * tests drive the real RemoteSpotifyPlayer. Spotify is polled every 5 s, hence the long waits.
 */

const POLL = { timeout: 15_000 }
const TRACKS = 6 // side A = tracks 1–3, side B starts at track 4

interface Fake {
  awake: boolean
  playing: boolean
  context: string | null
  track: number
  progress: number
  calls: string[]
  /**
   * How the fake misbehaves on player commands (#59, #45): `text-200` does the command but answers
   * 200 with a text body; `restricted-pause` answers 403 "Restriction violated" to pause after
   * pausing anyway; `premium` refuses every command with 403 PREMIUM_REQUIRED.
   */
  quirk?: 'text-200' | 'restricted-pause' | 'premium'
}

async function fakeSpotify(page: Page, fake: Fake) {
  const device = {
    id: 'phone1',
    name: 'Boris’s phone',
    type: 'Smartphone',
    is_active: true,
    is_restricted: false,
  }
  const trackUri = (ctx: string, i: number) => `spotify:track:${ctx.split(':')[2]}-${i}`
  await page.route('https://api.spotify.com/v1/**', async (route) => {
    const req = route.request()
    const url = new URL(req.url())
    const path = url.pathname.replace('/v1', '')
    const method = req.method()
    fake.calls.push(`${method} ${path}`)
    const json = (body: unknown, status = 200) =>
      route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) })
    const none = () => route.fulfill({ status: 204, body: '' })
    const asleep = () =>
      json(
        {
          error: {
            status: 404,
            message: 'Player command failed: No active device found',
            reason: 'NO_ACTIVE_DEVICE',
          },
        },
        404,
      )

    if (path === '/me') return json({ id: 'boris', display_name: 'Boris', uri: 'spotify:user:boris' })
    if (path === '/me/player/devices') return json({ devices: fake.awake ? [device] : [] })
    const albumTracks = path.match(/^\/albums\/([^/]+)\/tracks$/)
    if (albumTracks) {
      const ctx = `spotify:album:${albumTracks[1]}`
      return json({
        items: Array.from({ length: TRACKS }, (_, i) => ({
          id: `${albumTracks[1]}-${i}`,
          uri: trackUri(ctx, i),
          name: `Song ${i + 1}`,
          duration_ms: 180_000,
          track_number: i + 1,
          disc_number: 1,
          artists: [{ id: 'x', name: 'Demo', uri: 'spotify:artist:x' }],
        })),
        total: TRACKS,
        limit: 50,
        offset: 0,
        next: null,
      })
    }
    // Followed playlists: since Feb 2026 Spotify lists items only for playlists you own.
    if (/^\/playlists\/[^/]+\/items$/.test(path))
      return json({ error: { status: 403, message: 'Forbidden' } }, 403)
    if (path === '/me/player' && method === 'GET') {
      if (!fake.awake || !fake.context) return none()
      return json({
        device,
        is_playing: fake.playing,
        progress_ms: fake.progress,
        context: { uri: fake.context, type: 'album' },
        item: {
          id: 't',
          uri: trackUri(fake.context, fake.track),
          name: `Song ${fake.track + 1}`,
          duration_ms: 180_000,
          track_number: fake.track + 1,
          disc_number: 1,
          artists: [{ id: 'x', name: 'Demo', uri: 'spotify:artist:x' }],
          album: { uri: fake.context },
        },
      })
    }
    if (!fake.awake) return asleep()
    const done = () =>
      fake.quirk === 'text-200'
        ? route.fulfill({ status: 200, contentType: 'text/plain', body: 'OK' })
        : none()
    if (fake.quirk === 'premium' && path.startsWith('/me/player/'))
      return json(
        {
          error: {
            status: 403,
            message: 'Player command failed: Premium required',
            reason: 'PREMIUM_REQUIRED',
          },
        },
        403,
      )
    if (path === '/me/player/play') {
      const body = req.postData() ? JSON.parse(req.postData() as string) : null
      if (body?.context_uri) {
        fake.context = body.context_uri
        const offset = body.offset?.uri as string | undefined
        fake.track = offset ? Number(offset.split('-').pop()) : 0
        fake.progress = 0
      }
      fake.playing = true
      return done()
    }
    if (path === '/me/player/pause') {
      fake.playing = false
      if (fake.quirk === 'restricted-pause')
        return json(
          {
            error: { status: 403, message: 'Player command failed: Restriction violated', reason: 'UNKNOWN' },
          },
          403,
        )
      return done()
    }
    if (path === '/me/player/next') {
      fake.track = Math.min(TRACKS - 1, fake.track + 1)
      return done()
    }
    if (path === '/me/player') return none() // transfer
    return json({ error: { status: 404, message: `fake: ${method} ${path}` } }, 404)
  })
}

/** Demo library + a signed-in session (tokens written where the app keeps them). */
async function signedInDemo(page: Page, fake: Fake) {
  await fakeSpotify(page, fake)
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
            value: {
              access_token: 'fake',
              refresh_token: 'fake',
              expires_at: Date.now() + 3_600_000,
              scope: 'user-modify-playback-state',
            },
          })
          tx.oncomplete = () => {
            open.result.close()
            resolve()
          }
        }
      }),
  )
  await page.goto('./#/play')
  await expect(page.getByRole('region', { name: 'Flip through' })).toBeVisible()
}

const newFake = (over: Partial<Fake> = {}): Fake => ({
  awake: true,
  playing: false,
  context: null,
  track: 0,
  progress: 0,
  calls: [],
  ...over,
})

const player = (page: Page) => page.locator('section[data-drop="player"]:visible')

test('a Stack plays in order: the first record starts and leaves the Stack, the next follows when it ends', async ({
  page,
}) => {
  const fake = newFake()
  await signedInDemo(page, fake)
  const flip = page.getByRole('region', { name: 'Flip through' })

  // Blue is first in the crate, then Kind of Blue.
  await expect(flip.getByText('Blue', { exact: true })).toBeVisible()
  await flip.getByRole('button', { name: '+ Stack' }).click()
  await expect(flip.getByRole('button', { name: 'In the stack' })).toBeVisible()
  await flip.getByRole('button', { name: 'Next record' }).click()
  await expect(flip.getByText('Kind of Blue', { exact: true })).toBeVisible()
  await flip.getByRole('button', { name: '+ Stack' }).click()

  await page.getByRole('tab', { name: /Stack/ }).click()
  await expect(page.getByRole('tab', { name: /Stack/ })).toContainText('2')
  await page.getByRole('button', { name: 'Play the stack' }).click()

  await expect.poll(() => fake.context).toBe('spotify:album:demo000')
  await expect(player(page)).toContainText('Joni Mitchell')
  await expect(page.getByRole('tab', { name: /Stack/ })).toContainText('1')

  // The now-playing panel lists the tracks, split into sides.
  const np = page.getByRole('region', { name: 'Now playing' })
  await expect(np.getByText('Side B')).toBeVisible()

  // Spotify reaches the last track, then stops: the next Stack record goes on.
  fake.track = TRACKS - 1
  fake.progress = 170_000
  await expect(np.getByRole('button', { name: /Song 6/ })).toHaveClass(/on/, POLL)
  fake.playing = false
  fake.progress = 0
  await expect.poll(() => fake.context, POLL).toBe('spotify:album:demo001')
  await expect(player(page)).toContainText('Miles Davis', POLL)
  await expect(page.getByRole('tab', { name: /Stack/ })).toContainText('0')
})

test('side B pause: playback stops at the halfway track until you flip the record', async ({ page }) => {
  const fake = newFake()
  await signedInDemo(page, fake)
  await page.getByRole('region', { name: 'Flip through' }).getByRole('button', { name: 'Put it on' }).click()
  await expect(player(page)).toContainText('Joni Mitchell')
  const np = page.getByRole('region', { name: 'Now playing' })
  await expect(np.getByText('Side B')).toBeVisible()

  fake.track = 3 // first track of side B
  await expect(np.getByText('Side A is over. Flip the record to keep going.')).toBeVisible(POLL)
  expect(fake.playing).toBe(false)
  await np.getByRole('button', { name: 'Flip to side B' }).click()
  await expect.poll(() => fake.playing).toBe(true)
  await expect(np.getByText('Side A is over.')).toBeHidden()
})

test('when Spotify is asleep, the sheet wakes it and then plays the record', async ({ page }) => {
  const fake = newFake({ awake: false })
  await signedInDemo(page, fake)
  await page.getByRole('region', { name: 'Flip through' }).getByRole('button', { name: 'Put it on' }).click()
  const sheet = page.getByRole('dialog', { name: 'Spotify isn’t awake' })
  await expect(sheet).toBeVisible()
  await expect(sheet).toContainText('“Blue”')

  fake.awake = true // the user opened Spotify
  await sheet.getByRole('button', { name: 'Open Spotify and play' }).click()
  await expect(sheet).toBeHidden(POLL)
  await expect.poll(() => fake.context).toBe('spotify:album:demo000')
  await expect(player(page)).toContainText('Joni Mitchell')
})

test('pause and play from the player', async ({ page }) => {
  const fake = newFake()
  await signedInDemo(page, fake)
  await page.getByRole('region', { name: 'Flip through' }).getByRole('button', { name: 'Put it on' }).click()
  await expect(player(page)).toContainText('Joni Mitchell')
  await player(page).getByRole('button', { name: 'Pause' }).click()
  await expect.poll(() => fake.playing).toBe(false)
  await player(page).getByRole('button', { name: 'Play' }).click()
  await expect.poll(() => fake.playing).toBe(true)
})

const errorToast = (page: Page) => page.getByText(/Couldn’t reach Spotify|Spotify didn’t do that/)

test('#59: pause and play work quietly when Spotify answers 200 with a text body, and play resumes', async ({
  page,
}) => {
  const fake = newFake()
  await signedInDemo(page, fake)
  await page.getByRole('region', { name: 'Flip through' }).getByRole('button', { name: 'Put it on' }).click()
  await expect(player(page)).toContainText('Joni Mitchell')
  fake.quirk = 'text-200'
  fake.track = 2
  fake.progress = 60_000

  await player(page).getByRole('button', { name: 'Pause' }).click()
  await expect.poll(() => fake.playing).toBe(false)
  await expect(player(page).getByRole('button', { name: 'Play' })).toBeVisible()
  await player(page).getByRole('button', { name: 'Play' }).click()
  await expect.poll(() => fake.playing).toBe(true)
  await expect(player(page).getByRole('button', { name: 'Pause' })).toBeVisible()
  // Resumed where it was: the record was not put on again from track 1.
  expect(fake.track).toBe(2)
  expect(fake.progress).toBe(60_000)
  await expect(errorToast(page)).toHaveCount(0)
})

test('#59: a pause Spotify refuses because it already paused shows no error', async ({ page }) => {
  const fake = newFake()
  await signedInDemo(page, fake)
  await page.getByRole('region', { name: 'Flip through' }).getByRole('button', { name: 'Put it on' }).click()
  await expect(player(page)).toContainText('Joni Mitchell')
  fake.quirk = 'restricted-pause'
  await player(page).getByRole('button', { name: 'Pause' }).click()
  await expect(player(page).getByRole('button', { name: 'Play' })).toBeVisible()
  await page.waitForTimeout(500)
  await expect(errorToast(page)).toHaveCount(0)
})

test('#45: without Premium, playing says playback needs Premium', async ({ page }) => {
  const fake = newFake({ quirk: 'premium' })
  await signedInDemo(page, fake)
  await page.getByRole('region', { name: 'Flip through' }).getByRole('button', { name: 'Put it on' }).click()
  await expect(page.getByText('Playback needs Spotify Premium.')).toBeVisible()
  expect(fake.context).toBeNull()
})

test('signed out, a record does not play and says why', async ({ page }) => {
  await page.goto('./?demo=reset#/play')
  await page.getByRole('region', { name: 'Flip through' }).getByRole('button', { name: 'Put it on' }).click()
  await expect(page.getByText('Sign in with Spotify to play records')).toBeVisible()
})

test('the record sheet plays a record and stacks it, with undo', async ({ page }) => {
  const fake = newFake()
  await signedInDemo(page, fake)
  const flip = page.getByRole('region', { name: 'Flip through' })
  const stackTab = page.getByRole('tab', { name: /Stack/ })

  // Tapping the raised record opens its sheet.
  await flip.getByRole('button', { name: 'Blue by Joni Mitchell' }).click()
  const sheet = page.getByRole('dialog', { name: 'Blue' })
  await sheet.getByRole('button', { name: '+ Stack' }).click()
  await expect(stackTab).toContainText('1')
  await expect(sheet.getByRole('button', { name: 'Take off the stack' })).toBeVisible()
  await page.getByRole('button', { name: 'Undo' }).click()
  await expect(stackTab).toContainText('0')

  await sheet.getByRole('button', { name: 'Play now' }).click()
  await expect.poll(() => fake.context).toBe('spotify:album:demo000')
})

/** A followed playlist on the table (written straight to IndexedDB, then the page reloads). */
async function addFollowedPlaylist(page: Page, id: string, title: string) {
  await page.evaluate(
    ({ id, title }) =>
      new Promise<void>((resolve, reject) => {
        const open = indexedDB.open('true-library')
        open.onerror = () => reject(open.error)
        open.onsuccess = () => {
          const tx = open.result.transaction('records', 'readwrite')
          const now = Date.now()
          tx.objectStore('records').put({
            id,
            user_id: 'demo',
            kind: 'mixtape',
            title,
            artist: 'Someone else',
            upc: null,
            isrc_first: null,
            year_original: null,
            cover_url: null,
            added_at: now,
            status: 'saved',
            shelf_id: null,
            position: 'zz',
            notes: null,
            updated_at: now,
          })
          tx.oncomplete = () => {
            open.result.close()
            resolve()
          }
        }
      }),
    { id, title },
  )
  await page.reload()
  await expect(page.getByRole('region', { name: 'Flip through' })).toBeVisible()
}

test('a followed playlist plays without a track list and shows the now-playing track (#42)', async ({
  page,
}) => {
  const fake = newFake()
  await signedInDemo(page, fake)
  const uri = 'spotify:playlist:followed1'
  await addFollowedPlaylist(page, uri, 'Friday Finds')
  const flip = page.getByRole('region', { name: 'Flip through' })
  await flip.getByRole('button', { name: /On the table/ }).click()
  const crateItem = flip.getByRole('button', { name: 'Friday Finds by Someone else' })
  await crateItem.click()
  await expect(crateItem).toHaveAttribute('aria-current', 'true')
  await flip.getByRole('button', { name: 'Put it on' }).click()
  await expect.poll(() => fake.context).toBe(uri)

  const np = page.getByRole('region', { name: 'Now playing' })
  await expect(np.getByText('Spotify doesn’t share this playlist’s tracks.')).toBeVisible()
  await expect(np.getByText(/Now playing: Song 1/)).toBeVisible(POLL)
  await expect(np.getByText(/Side [AB]/)).toHaveCount(0)
  await expect(np.getByRole('list', { name: 'Tracks' })).toHaveCount(0)

  // It follows Spotify as the playlist moves on.
  fake.track = 2
  await expect(np.getByText(/Now playing: Song 3/)).toBeVisible(POLL)
})

test('the no-device sheet says how to wake Spotify on this kind of screen (#44)', async ({ page }) => {
  const fake = newFake({ awake: false })
  await signedInDemo(page, fake)
  await page.getByRole('region', { name: 'Flip through' }).getByRole('button', { name: 'Put it on' }).click()
  const sheet = page.getByRole('dialog', { name: 'Spotify isn’t awake' })
  await expect(sheet).toBeVisible()
  const link = sheet.getByRole('link', { name: /open\.spotify\.com/ })
  if (test.info().project.name === 'desktop') {
    await expect(sheet).toContainText('open Spotify on any device')
    await expect(sheet).toContainText('can’t play in this browser on its own yet')
    await expect(link).toHaveAttribute('href', 'https://open.spotify.com/')
    await expect(link).toHaveAttribute('target', '_blank')
  } else {
    await expect(sheet).toContainText('On a phone, open the Spotify app once.')
    await expect(link).toHaveCount(0)
  }
})

test('the Stack says to keep True Library open while it plays (#47)', async ({ page }) => {
  await page.goto('./?demo=reset#/play')
  const flip = page.getByRole('region', { name: 'Flip through' })
  await page.getByRole('tab', { name: /Stack/ }).click()
  const note = page.getByText('Keep True Library open to play the whole stack.', { exact: false })
  await expect(note).toHaveCount(0)
  await flip.getByRole('button', { name: '+ Stack' }).click()
  await expect(note).toBeVisible()
})
