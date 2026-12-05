import type { Paging, Playlist, SavedAlbum, SimplifiedTrack } from '@tl/spotify'

/**
 * A big Spotify account for import tests: 3,000 saved albums and 120 playlists, shaped like
 * Spotify's real /me/albums and /me/playlists responses (each saved album carries its first page
 * of tracks; pages link with absolute `next` URLs). Generated, so it is deterministic and carries
 * no real account data; the size and paging match what Boris's library needs (issue #48).
 */
export const BIG_ALBUMS = 3000
export const BIG_PLAYLISTS = 120

const API = 'https://api.spotify.com/v1'
const DAY = 24 * 60 * 60 * 1000
const NEWEST = Date.UTC(2026, 11, 1)

function track(albumId: string, n: number): SimplifiedTrack {
  return {
    id: `${albumId}t${n}`,
    uri: `spotify:track:${albumId}t${n}`,
    name: `Track ${n}`,
    duration_ms: 180_000 + n * 1_000,
    track_number: n,
    disc_number: 1,
    artists: [{ id: 'ar', name: 'Artist', uri: 'spotify:artist:ar' }],
  }
}

export function bigAlbum(i: number): SavedAlbum {
  const id = `big${String(i).padStart(4, '0')}`
  const tracks = Array.from({ length: 12 }, (_, n) => track(id, n + 1))
  return {
    // Newest saved first, like Spotify.
    added_at: new Date(NEWEST - i * DAY).toISOString(),
    album: {
      id,
      uri: `spotify:album:${id}`,
      name: `Album ${i}`,
      album_type: i % 7 === 0 ? 'compilation' : 'album',
      artists: [{ id: `ar${i % 400}`, name: `Artist ${i % 400}`, uri: `spotify:artist:ar${i % 400}` }],
      images: [640, 300, 64].map((w) => ({ url: `https://i.scdn.co/image/${id}-${w}`, width: w, height: w })),
      release_date: String(1960 + (i % 66)),
      release_date_precision: 'year',
      total_tracks: tracks.length,
      external_ids: { upc: `00${String(i).padStart(10, '0')}` },
      tracks: { items: tracks, next: null, total: tracks.length, limit: 50, offset: 0 },
    },
  }
}

export function bigPlaylist(i: number): Playlist {
  const id = `bigpl${i}`
  return {
    id,
    uri: `spotify:playlist:${id}`,
    name: `Mix ${i}`,
    description: null,
    images: [{ url: `https://mosaic.scdn.co/640/${id}`, width: 640, height: 640 }],
    owner: { id: 'boris', display_name: 'Boris' },
    collaborative: false,
    snapshot_id: `snap${i}`,
  }
}

export interface FakeSpotify {
  fetch: typeof fetch
  /** Every request, as `path?offset=n`. */
  log: string[]
}

/**
 * A fake api.spotify.com for SpotifyHttp. `respond` can answer a request before the library
 * does (return a Response to send it, or undefined to serve the page).
 */
export function fakeSpotifyApi(
  opts: {
    albums?: number
    playlists?: number
    respond?: (path: string, offset: number) => Response | undefined
  } = {},
): FakeSpotify {
  const albums = Array.from({ length: opts.albums ?? BIG_ALBUMS }, (_, i) => bigAlbum(i))
  const playlists = Array.from({ length: opts.playlists ?? BIG_PLAYLISTS }, (_, i) => bigPlaylist(i))
  const log: string[] = []
  const lists: Record<string, unknown[]> = { '/v1/me/albums': albums, '/v1/me/playlists': playlists }

  const fetchFn = async (input: RequestInfo | URL): Promise<Response> => {
    const url = new URL(input instanceof Request ? input.url : String(input))
    const offset = Number(url.searchParams.get('offset') ?? 0)
    const limit = Number(url.searchParams.get('limit') ?? 20)
    log.push(`${url.pathname.replace('/v1', '')}?offset=${offset}`)
    const early = opts.respond?.(url.pathname.replace('/v1', ''), offset)
    if (early) return early
    const all = lists[url.pathname]
    if (!all)
      return new Response(JSON.stringify({ error: { status: 404, message: 'Not found' } }), { status: 404 })
    const next =
      offset + limit < all.length
        ? `${API}${url.pathname.replace('/v1', '')}?offset=${offset + limit}&limit=${limit}`
        : null
    const page: Paging<unknown> = {
      items: all.slice(offset, offset + limit),
      next,
      total: all.length,
      limit,
      offset,
    }
    return new Response(JSON.stringify(page), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    })
  }
  return { fetch: fetchFn as typeof fetch, log }
}

export const tooManyRequests = (seconds: number) =>
  new Response(JSON.stringify({ error: { status: 429, message: 'API rate limit exceeded' } }), {
    status: 429,
    headers: { 'Retry-After': String(seconds) },
  })
