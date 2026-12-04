import { byPosition, deletionFor, type LibraryRecord, positionBetween } from '@tl/core'
import type { Album, Playlist, SavedAlbum } from '@tl/spotify'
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

export type ScanProgress = Pick<ImportProgress, 'seen' | 'total'> & { phase: 'albums' | 'playlists' }

/** Read every saved album and playlist. */
export async function readSaved(source: ImportSource, onProgress?: (p: ScanProgress) => void): Promise<Scan> {
  const scan: Scan = { albums: [], playlists: [] }
  for await (const page of source.savedAlbums()) {
    scan.albums.push(...page.items)
    onProgress?.({ phase: 'albums', seen: scan.albums.length, total: page.total })
  }
  for await (const page of source.playlists()) {
    scan.playlists.push(...page.items)
    onProgress?.({ phase: 'playlists', seen: scan.playlists.length, total: page.total })
  }
  return scan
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
