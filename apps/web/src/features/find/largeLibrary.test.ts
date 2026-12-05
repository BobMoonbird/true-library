import { validateLibrary } from '@tl/core'
import { SpotifyClient, SpotifyHttp } from '@tl/spotify'
import { describe, expect, test } from 'vitest'
import type { ImportSource } from '../../data/import'
import { ctx, freshDb } from '../../data/test-helpers'
import { loadCheckpoint, scanWithCheckpoint } from './checkpoint'
import {
  BIG_ALBUMS,
  BIG_PLAYLISTS,
  type FakeSpotify,
  fakeSpotifyApi,
  tooManyRequests,
} from './fixtures/largeLibrary'
import {
  applyScan,
  CHECKPOINT_MAX_AGE_MS,
  PAGE_RETRY_WAITS_MS,
  readSaved,
  type ScanProgress,
} from './library'

const T = Date.UTC(2026, 11, 5)

/** The real client and request queue over a fake api.spotify.com; every sleep is recorded, not waited. */
function realSource(api: FakeSpotify, slept: number[]): ImportSource {
  const sleep = async (ms: number) => {
    slept.push(ms)
  }
  const client = new SpotifyClient(new SpotifyHttp({ token: async () => 'tok', fetch: api.fetch, sleep }))
  // Same paging as features/find/source.ts.
  return {
    savedAlbums: (offset = 0) => client.pages('/me/albums', { limit: 50, offset }),
    playlists: (offset = 0) => client.pages('/me/playlists', { limit: 50, offset }),
  }
}

/** A clock that moves 1 s per reading, so checkpoints (saved at most every 2 s) get written. */
function ticking(start = T) {
  let t = start
  return () => (t += 1000)
}

describe('a 3,000-album library (#48)', () => {
  test('imports through 429s with Retry-After, with steady progress, and lands everything', async () => {
    const tries = new Map<number, number>()
    const api = fakeSpotifyApi({
      respond: (path, offset) => {
        if (path !== '/me/albums') return undefined
        const n = (tries.get(offset) ?? 0) + 1
        tries.set(offset, n)
        // A single 429 on two pages, and one page rate-limited 5 times in a row: more than the
        // request queue's 3 retries, so the scan itself has to wait and read that page again.
        if ((offset === 250 || offset === 1000) && n === 1) return tooManyRequests(7)
        if (offset === 2000 && n <= 5) return tooManyRequests(30)
        return undefined
      },
    })
    const slept: number[] = []
    const progress: ScanProgress[] = []
    const scan = await readSaved(realSource(api, slept), {
      onProgress: (p) => progress.push(p),
      sleep: async (ms) => {
        slept.push(ms)
      },
    })

    expect(scan.albums).toHaveLength(BIG_ALBUMS)
    expect(new Set(scan.albums.map((a) => a.album.uri)).size).toBe(BIG_ALBUMS)
    expect(scan.playlists).toHaveLength(BIG_PLAYLISTS)
    // Tracks are dropped so the scan stays small in memory and in the checkpoint.
    expect(scan.albums.every((a) => a.album.tracks === undefined)).toBe(true)

    // The queue honoured Retry-After; the scan waited once more after the queue gave up.
    expect(slept.filter((ms) => ms === 7000)).toHaveLength(2)
    expect(slept.filter((ms) => ms === 30_000)).toHaveLength(4)
    expect(slept).toContain(PAGE_RETRY_WAITS_MS[0])

    // Progress only moves forward, says when it's waiting, and ends at 3,000 of 3,000.
    const albumSeen = progress.filter((p) => p.phase === 'albums').map((p) => p.seen)
    expect(albumSeen).toEqual([...albumSeen].sort((a, b) => a - b))
    expect(progress.some((p) => p.waitingUntil !== undefined)).toBe(true)
    expect(progress.filter((p) => p.phase === 'albums').at(-1)).toMatchObject({ seen: 3000, total: 3000 })

    const db = freshDb()
    const all = new Set([...scan.albums.map((a) => a.album.uri), ...scan.playlists.map((p) => p.uri)])
    expect(await applyScan(db, scan, ctx(T), all)).toBe(BIG_ALBUMS + BIG_PLAYLISTS)
    expect(await db.records.count()).toBe(BIG_ALBUMS + BIG_PLAYLISTS)
    expect(await db.record_links.count()).toBe(BIG_ALBUMS + BIG_PLAYLISTS)
    const lib = {
      rooms: await db.rooms.toArray(),
      shelves: [],
      separators: [],
      records: await db.records.toArray(),
      stacks: [],
      stack_items: [],
    }
    expect(validateLibrary(lib)).toEqual([])
  }, 30_000)

  test('an interrupted import resumes where it stopped instead of starting over', async () => {
    const db = freshDb()
    let broken = true
    const api = fakeSpotifyApi({
      respond: (path, offset) =>
        broken && path === '/me/albums' && offset === 1500
          ? new Response('{"error":{"status":403,"message":"Forbidden"}}', { status: 403 })
          : undefined,
    })
    const slept: number[] = []
    await expect(
      scanWithCheckpoint(db, realSource(api, slept), () => {}, { now: ticking() }),
    ).rejects.toThrow(/403/)
    const cp = await loadCheckpoint(db, T)
    expect(cp?.phase).toBe('albums')
    expect(cp?.albums).toHaveLength(1500)

    broken = false
    api.log.length = 0
    const progress: ScanProgress[] = []
    const scan = await scanWithCheckpoint(db, realSource(api, slept), (p) => progress.push(p), {
      now: ticking(),
    })
    // The second run starts at album 1,500 and never asks for the first pages again.
    expect(api.log[0]).toBe('/me/albums?offset=1500')
    expect(api.log.filter((l) => l.startsWith('/me/albums'))).toHaveLength(30)
    expect(progress[0]).toMatchObject({ resumed: 1500, seen: 1550, total: 3000 })
    expect(scan.albums).toHaveLength(BIG_ALBUMS)
    expect(new Set(scan.albums.map((a) => a.album.uri)).size).toBe(BIG_ALBUMS)
    expect(scan.playlists).toHaveLength(BIG_PLAYLISTS)
  }, 30_000)

  test('a scan that keeps failing gives up but keeps what it read', async () => {
    const db = freshDb()
    const api = fakeSpotifyApi({
      albums: 200,
      respond: (path, offset) => (path === '/me/albums' && offset === 100 ? tooManyRequests(60) : undefined),
    })
    const waits: number[] = []
    await expect(
      scanWithCheckpoint(db, realSource(api, []), () => {}, {
        now: ticking(),
        sleep: async (ms) => {
          waits.push(ms)
        },
      }),
    ).rejects.toThrow(/429/)
    expect(waits).toEqual(PAGE_RETRY_WAITS_MS)
    expect((await loadCheckpoint(db, T))?.albums).toHaveLength(100)
  })

  test('a day-old checkpoint is thrown away', async () => {
    const db = freshDb()
    const api = fakeSpotifyApi({
      albums: 100,
      respond: (path, offset) =>
        path === '/me/albums' && offset === 50 ? new Response('{}', { status: 403 }) : undefined,
    })
    await expect(scanWithCheckpoint(db, realSource(api, []), () => {}, { now: ticking() })).rejects.toThrow()
    expect(await loadCheckpoint(db, T)).not.toBeNull()
    expect(await loadCheckpoint(db, T + CHECKPOINT_MAX_AGE_MS + 60_000)).toBeNull()
    expect(await loadCheckpoint(db, T)).toBeNull()
  })
})
