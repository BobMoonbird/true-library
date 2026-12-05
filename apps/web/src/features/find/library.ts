import { byPosition, deletionFor, type LibraryRecord, positionBetween } from '@tl/core'
import { type Album, type Paging, type Playlist, type SavedAlbum, SpotifyApiError } from '@tl/spotify'
import { deviceId, getMeta, type LibraryDB, type WriteContext, writeRows } from '../../data/db'
import {
  ensureRoom,
  type ImportProgress,
  type ImportSource,
  importLibrary,
  resavedAfterRemoval,
} from '../../data/import'
import { fromPlaylist, fromSavedAlbum, newRecord, type SourceFields, spotifyLink } from '../../data/mapping'
import { restoreToLibrary } from '../../data/remove'

/**
 * Find's library logic (UX spec §9). Saved on Spotify is a *selective* import: we read the whole
 * Spotify library once (a scan), the user ticks what belongs in the room, and only those land on
 * the table. Every scan also refreshes known records and ghosts the ones gone from Spotify.
 */

export async function writeContext(db: LibraryDB, now = Date.now()): Promise<WriteContext> {
  const user_id =
    (await getMeta<string>(db, 'user_id')) ?? ((await getMeta<boolean>(db, 'demo')) ? 'demo' : 'me')
  return { user_id, device_id: await deviceId(db), now }
}

/** Everything saved on Spotify, as read by one scan. Kept in memory only (not listening data). */
export interface Scan {
  albums: SavedAlbum[]
  playlists: Playlist[]
}

export type ScanProgress = Pick<ImportProgress, 'seen' | 'total'> & {
  phase: 'albums' | 'playlists'
  /** Spotify asked us to slow down (or the network dropped); reading again at this time. */
  waitingUntil?: number
  /** Items carried over from an interrupted scan. */
  resumed?: number
}

/**
 * A scan in progress, saved so an interrupted one (reload, closed tab, error) picks up where it
 * stopped instead of reading thousands of albums again. Only library contents, like the records.
 */
export interface ScanCheckpoint extends Scan {
  phase: 'albums' | 'playlists'
  started_at: number
}

/** A checkpoint older than this is thrown away: the library has likely moved on. */
export const CHECKPOINT_MAX_AGE_MS = 24 * 60 * 60 * 1000

/** Waits after a page fails for good (the request queue already retried it): 15 s, 30 s, 60 s, 120 s. */
export const PAGE_RETRY_WAITS_MS = [15_000, 30_000, 60_000, 120_000]

/**
 * Only what Find and the importer read. A saved album carries its first 50 tracks, which would
 * make a 3,000-album scan weigh tens of megabytes in memory and in the checkpoint.
 */
export function slimAlbum(s: SavedAlbum): SavedAlbum {
  const { tracks: _tracks, ...album } = s.album
  return { added_at: s.added_at, album }
}

/** Rate limits, 5xx after the queue's own retries, and network drops are worth waiting out. */
function retryable(e: unknown): boolean {
  if (e instanceof SpotifyApiError) return e.status === 429 || e.status >= 500
  return e instanceof TypeError // fetch() rejects with TypeError when the network is gone
}

const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms))

export interface ReadOptions {
  onProgress?: (p: ScanProgress) => void
  /** Carry on from an interrupted scan. */
  resume?: ScanCheckpoint | null
  /** Called after every page with the scan so far; save it to resume later. */
  onCheckpoint?: (c: ScanCheckpoint) => void | Promise<void>
  sleep?: (ms: number) => Promise<void>
  now?: () => number
}

/**
 * Read every saved album and playlist, page by page. A page that still fails after the request
 * queue's retries is read again after a pause (see PAGE_RETRY_WAITS_MS), so a long Retry-After
 * on a big library doesn't throw away what was already read.
 */
export async function readSaved(
  source: ImportSource,
  onProgressOrOpts?: ((p: ScanProgress) => void) | ReadOptions,
): Promise<Scan> {
  const o: ReadOptions =
    typeof onProgressOrOpts === 'function' ? { onProgress: onProgressOrOpts } : (onProgressOrOpts ?? {})
  const sleep = o.sleep ?? wait
  const now = o.now ?? Date.now
  const r = o.resume
  const cp: ScanCheckpoint = {
    phase: r?.phase ?? 'albums',
    started_at: r?.started_at ?? now(),
    albums: r ? [...r.albums] : [],
    playlists: r ? [...r.playlists] : [],
  }
  const carried = cp.albums.length + cp.playlists.length
  const resumed = carried ? { resumed: carried } : {}

  async function readAll<T>(
    phase: 'albums' | 'playlists',
    list: T[],
    pages: (offset: number) => AsyncIterable<Paging<T>>,
    key: (t: T) => string,
    slim: (t: T) => T,
  ) {
    const ids = new Set(list.map(key))
    let total: number | null = null
    for (let failures = 0; ; ) {
      try {
        for await (const page of pages(list.length)) {
          // Spotify lists newest first, so a save during the scan shifts items by one: skip repeats.
          for (const item of page.items)
            if (!ids.has(key(item))) {
              ids.add(key(item))
              list.push(slim(item))
            }
          total = page.total
          failures = 0
          o.onProgress?.({ phase, seen: list.length, total, ...resumed })
          await o.onCheckpoint?.(cp)
        }
        return
      } catch (e) {
        const pause = PAGE_RETRY_WAITS_MS[failures++]
        if (!retryable(e) || pause === undefined) throw e
        o.onProgress?.({ phase, seen: list.length, total, ...resumed, waitingUntil: now() + pause })
        await sleep(pause)
      }
    }
  }

  if (cp.phase === 'albums') {
    await readAll(
      'albums',
      cp.albums,
      (n) => source.savedAlbums(n),
      (s) => s.album.uri,
      slimAlbum,
    )
    cp.phase = 'playlists'
    await o.onCheckpoint?.(cp)
  }
  await readAll(
    'playlists',
    cp.playlists,
    (n) => source.playlists(n),
    (p) => p.uri,
    (p) => p,
  )
  return { albums: cp.albums, playlists: cp.playlists }
}

/** Replays a scan as an import source, so importLibrary does the writing. */
function replay(scan: Scan): ImportSource {
  const page = <T>(items: T[]) => ({ items, next: null, total: items.length, limit: items.length, offset: 0 })
  return {
    async *savedAlbums() {
      yield page(scan.albums)
    },
    async *playlists() {
      yield page(scan.playlists)
    },
  }
}

/**
 * Apply a scan to the library: refresh known records, ghost what left Spotify, and put the
 * selected new arrivals on the table (none by default). Returns how many arrived.
 */
export async function applyScan(
  db: LibraryDB,
  scan: Scan,
  ctx: WriteContext,
  selected: ReadonlySet<string> = new Set(),
): Promise<number> {
  const res = await importLibrary(db, replay(scan), ctx, { mode: 'full', select: (s) => selected.has(s.id) })
  return res.added
}

export type SavedState = 'new' | 'in-library' | 'removed'

export interface SavedItem {
  src: SourceFields
  /** Release year for albums. */
  year: string | null
  state: SavedState
}

/** How each saved item relates to the library (prototype: "in library" rows are greyed out). */
export function classify(scan: Scan, records: ReadonlyMap<string, LibraryRecord>, now: number) {
  const item = (src: SourceFields, year: string | null): SavedItem => {
    const r = records.get(src.id)
    const state: SavedState =
      !r || resavedAfterRemoval(r, src) ? 'new' : r.status === 'removed' ? 'removed' : 'in-library'
    return { src, year, state }
  }
  return {
    albums: scan.albums.map((s) => item(fromSavedAlbum(s), s.album.release_date?.slice(0, 4) || null)),
    mixtapes: scan.playlists.map((p) => item(fromPlaylist(p, now), null)),
  }
}

/** Source fields for a search result. */
export function fromSearch(hit: Album | Playlist, now: number): SourceFields {
  return 'album_type' in hit
    ? fromSavedAlbum({ added_at: new Date(now).toISOString(), album: hit })
    : fromPlaylist(hit, now)
}

export type AddOutcome = { record: LibraryRecord; how: 'created' | 'restored' | 'already' }

/**
 * Put one search result on the table, at the front. A removed record is restored instead; a
 * record already in the library is left where it is.
 */
export async function addToTable(db: LibraryDB, src: SourceFields, ctx: WriteContext): Promise<AddOutcome> {
  const existing = await db.records.get(src.id)
  if (existing?.status === 'removed')
    return { record: await restoreToLibrary(db, src.id, ctx), how: 'restored' }
  if (existing) return { record: existing, how: 'already' }
  return db.transaction('rw', [db.records, db.record_links, db.rooms, db.outbox], async () => {
    await ensureRoom(db, ctx)
    const first = (
      await db.records.filter((r) => r.shelf_id === null && r.status !== 'removed').toArray()
    ).sort(byPosition)[0]
    const record = newRecord(src, ctx.user_id, positionBetween(null, first?.position ?? null), ctx.now)
    await writeRows(db, 'record', [{ before: null, after: record }], ctx)
    await writeRows(db, 'record_link', [{ before: null, after: spotifyLink(record.id, ctx.now) }], ctx)
    return { record, how: 'created' as const }
  })
}

/**
 * Undo for arrivals: take records that were just created off the table again, as if they had
 * never been brought in. Records that have moved since are left alone.
 */
export async function takeBack(db: LibraryDB, ids: readonly string[], ctx: WriteContext): Promise<void> {
  await db.transaction('rw', [db.records, db.record_links, db.outbox], async () => {
    const rows = (await db.records.bulkGet([...ids])).filter(
      (r): r is LibraryRecord => !!r && r.shelf_id === null,
    )
    if (!rows.length) return
    const idSet = new Set(rows.map((r) => r.id))
    const links = await db.record_links.filter((l) => idSet.has(l.record_id)).toArray()
    await db.records.bulkDelete(rows.map((r) => r.id))
    await db.record_links.bulkDelete(links.map((l) => [l.record_id, l.service] as [string, string]))
    await db.outbox.bulkAdd([
      ...rows.map((r) => deletionFor('record', r, ctx)),
      ...links.map((l) => deletionFor('record_link', l, ctx)),
    ])
  })
}
