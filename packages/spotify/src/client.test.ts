import { HttpResponse, http } from 'msw'
import { setupServer } from 'msw/node'
import { afterAll, afterEach, beforeAll, describe, expect, test } from 'vitest'
import { NoActiveDeviceError, SpotifyClient } from './client'
import { SpotifyHttp } from './http'
import { RemoteSpotifyPlayer, SdkPlayer } from './player'

const API = 'https://api.spotify.com/v1'
const server = setupServer()
beforeAll(() => server.listen({ onUnhandledFrame: 'error' }))
afterEach(() => server.resetHandlers())
afterAll(() => server.close())

const client = () => new SpotifyClient(new SpotifyHttp({ token: async () => 't', sleep: async () => {} }))

/** Serve `items` as Spotify pages of `size`, with absolute `next` links like the real API. */
function paged(path: string, items: unknown[], size = 50) {
  return http.get(`${API}${path}`, ({ request }) => {
    const u = new URL(request.url)
    const offset = Number(u.searchParams.get('offset') ?? 0)
    const limit = Math.min(Number(u.searchParams.get('limit') ?? 20), size)
    const nextOffset = offset + limit
    return HttpResponse.json({
      items: items.slice(offset, nextOffset),
      total: items.length,
      limit,
      offset,
      next: nextOffset < items.length ? `${API}${path}?offset=${nextOffset}&limit=${limit}` : null,
    })
  })
}

const track = (id: string) => ({ id, uri: `spotify:track:${id}`, name: id, duration_ms: 1000, type: 'track' })

describe('SpotifyClient', () => {
  test('pages through saved albums', async () => {
    const albums = Array.from({ length: 120 }, (_, i) => ({
      added_at: '2026-01-01T00:00:00Z',
      album: { id: `a${i}` },
    }))
    server.use(paged('/me/albums', albums))
    const seen: string[] = []
    for await (const p of client().savedAlbums()) seen.push(...p.items.map((i) => i.album.id))
    expect(seen).toHaveLength(120)
    expect(seen[119]).toBe('a119')
  })

  test('playlist tracks come from /items and skip episodes and removed tracks', async () => {
    server.use(
      paged('/playlists/p1/items', [
        { added_at: '', item: track('t1') },
        { added_at: '', item: null },
        { added_at: '', item: { ...track('e1'), type: 'episode' } },
        { added_at: '', item: track('t2') },
      ]),
    )
    expect(await client().playlistTrackUris('p1')).toEqual(['spotify:track:t1', 'spotify:track:t2'])
  })

  test('search asks for albums and playlists, caps the page at 10 and drops null playlists', async () => {
    let seen: URL | null = null
    server.use(
      http.get(`${API}/search`, ({ request }) => {
        seen = new URL(request.url)
        return HttpResponse.json({
          albums: { items: [{ id: 'a1' }], total: 1, limit: 10, offset: 0, next: null },
          playlists: { items: [null, { id: 'p1' }], total: 2, limit: 10, offset: 0, next: null },
        })
      }),
    )
    const res = await client().search('blue', { limit: 50, offset: 10 })
    const u = seen as unknown as URL
    expect(u.searchParams.get('q')).toBe('blue')
    expect(u.searchParams.get('type')).toBe('album,playlist')
    expect(u.searchParams.get('limit')).toBe('10')
    expect(u.searchParams.get('offset')).toBe('10')
    expect(res.albums?.items.map((a) => a.id)).toEqual(['a1'])
    expect(res.playlists?.items.map((p) => p.id)).toEqual(['p1'])
  })

  test('saveToLibrary sends URIs to PUT /me/library in batches of 40', async () => {
    const calls: string[][] = []
    server.use(
      http.put(`${API}/me/library`, ({ request }) => {
        calls.push((new URL(request.url).searchParams.get('uris') ?? '').split(','))
        return new HttpResponse(null, { status: 200 })
      }),
    )
    await client().saveToLibrary(Array.from({ length: 41 }, (_, i) => `spotify:album:a${i}`))
    expect(calls.map((c) => c.length)).toEqual([40, 1])
    expect(calls[1]).toEqual(['spotify:album:a40'])
  })

  test('playbackState is null when nothing is playing (204)', async () => {
    server.use(http.get(`${API}/me/player`, () => new HttpResponse(null, { status: 204 })))
    expect(await client().playbackState()).toBeNull()
  })

  test('play with no active device throws NoActiveDeviceError', async () => {
    server.use(
      http.put(`${API}/me/player/play`, () =>
        HttpResponse.json(
          { error: { status: 404, message: 'No active device', reason: 'NO_ACTIVE_DEVICE' } },
          { status: 404 },
        ),
      ),
    )
    await expect(client().play({ context_uri: 'spotify:album:a' })).rejects.toBeInstanceOf(
      NoActiveDeviceError,
    )
  })
})

describe('RemoteSpotifyPlayer', () => {
  function capturePlayer() {
    const plays: unknown[] = []
    const queued: string[] = []
    server.use(
      http.put(`${API}/me/player/play`, async ({ request }) => {
        plays.push({ body: await request.json(), device: new URL(request.url).searchParams.get('device_id') })
        return new HttpResponse(null, { status: 204 })
      }),
      http.post(`${API}/me/player/queue`, ({ request }) => {
        queued.push(new URL(request.url).searchParams.get('uri') ?? '')
        return new HttpResponse(null, { status: 204 })
      }),
    )
    return { plays, queued }
  }

  test('one album plays by context URI on the chosen device', async () => {
    const { plays } = capturePlayer()
    const p = new RemoteSpotifyPlayer(client(), { deviceId: () => 'phone' })
    await p.play([{ uri: 'spotify:album:a1' }])
    expect(plays).toEqual([{ body: { context_uri: 'spotify:album:a1' }, device: 'phone' }])
  })

  test('a Stack is flattened to tracks; extra tracks are queued; unexpandable playlists are skipped', async () => {
    const { plays, queued } = capturePlayer()
    server.use(
      paged('/albums/a1/tracks', [track('1'), track('2'), track('3')]),
      paged('/albums/a2/tracks', [track('4'), track('5')]),
      http.get(`${API}/playlists/notmine/items`, () =>
        HttpResponse.json({ error: { status: 403, message: 'Forbidden' } }, { status: 403 }),
      ),
    )
    const p = new RemoteSpotifyPlayer(client(), { strategy: { maxUrisPerPlay: 4 } })
    const res = await p.play(
      [
        { uri: 'spotify:album:zz' }, // before startAt: ignored
        { uri: 'spotify:album:a1' },
        { uri: 'spotify:playlist:notmine' },
        { uri: 'spotify:album:a2' },
      ],
      1,
    )
    expect(res.skipped).toEqual(['spotify:playlist:notmine'])
    expect(plays).toEqual([
      {
        body: { uris: ['spotify:track:1', 'spotify:track:2', 'spotify:track:3', 'spotify:track:4'] },
        device: null,
      },
    ])
    expect(queued).toEqual(['spotify:track:5'])
  })

  test('playFrom starts a record at a track; resume sends no body', async () => {
    const bodies: unknown[] = []
    server.use(
      http.put(`${API}/me/player/play`, async ({ request }) => {
        const text = await request.text()
        bodies.push(text ? JSON.parse(text) : null)
        return new HttpResponse(null, { status: 204 })
      }),
    )
    const p = new RemoteSpotifyPlayer(client())
    await p.playFrom('spotify:album:a1', 'spotify:track:3')
    await p.resume()
    expect(bodies).toEqual([{ context_uri: 'spotify:album:a1', offset: { uri: 'spotify:track:3' } }, null])
  })

  test('albumTracks keeps names and lengths, across pages', async () => {
    server.use(paged('/albums/a1/tracks', [track('1'), track('2'), track('3')], 2))
    const tracks = await client().albumTracks('a1')
    expect(tracks.map((t) => [t.uri, t.name, t.duration_ms])).toEqual([
      ['spotify:track:1', '1', 1000],
      ['spotify:track:2', '2', 1000],
      ['spotify:track:3', '3', 1000],
    ])
  })

  test('state$ polls only while subscribed and maps playback state', async () => {
    let calls = 0
    server.use(
      http.get(`${API}/me/player`, () => {
        calls++
        return HttpResponse.json({
          device: {
            id: 'd',
            name: 'Phone',
            type: 'Smartphone',
            is_active: true,
            is_restricted: false,
            volume_percent: 50,
          },
          is_playing: true,
          progress_ms: 10,
          context: { uri: 'spotify:album:a1', type: 'album' },
          item: {
            ...track('1'),
            artists: [{ name: 'Joni' }, { name: 'Friend' }],
            album: { uri: 'spotify:album:a1' },
          },
        })
      }),
    )
    const p = new SdkPlayer(client(), { pollMs: 10_000 })
    expect(p.kind).toBe('sdk')
    const value = await new Promise((resolve) => {
      const off = p.state$.subscribe((v) => {
        off()
        resolve(v)
      })
    })
    expect(value).toMatchObject({
      is_playing: true,
      track_uri: 'spotify:track:1',
      context_uri: 'spotify:album:a1',
      album_uri: 'spotify:album:a1',
      artist_name: 'Joni, Friend',
      device_name: 'Phone',
    })
    expect(calls).toBe(1)
  })
})
