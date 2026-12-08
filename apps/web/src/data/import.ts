import { byPosition, type LibraryRecord, type Millis, newId, positionsBetween, type Room } from '@tl/core'
import type { Paging, Playlist, SavedAlbum } from '@tl/spotify'
import { getMeta, type LibraryDB, setMeta, type WriteContext, writeRows } from './db'
import {
  fromPlaylist,
  fromSavedAlbum,
  newRecord,
  refreshRecord,
  type SourceFields,
  spotifyLink,
} from './mapping'

/** What the importer needs from Spotify (SpotifyClient satisfies it; tests pass a fake). */
export interface ImportSource {
  /** Pages from `offset` on (default 0), so an interrupted scan can pick up where it stopped. */
  savedAlbums(offset?: number): AsyncIterable<Paging<SavedAlbum>>
  playlists(offset?: number): AsyncIterable<Paging<Playlist>>
}

export type ImportMode =
  /** Every saved album and playlist; anything missing in Spotify becomes a ghost (`gone`). */
  | 'full'
  /** Newest saved albums until the first one we already know, plus all playlists. */
  | 'quick'

export interface ImportProgress {
  phase: 'albums' | 'playlists' | 'saving'
  seen: number
  total: number | null
}

export interface ImportResult {
  added: number
  updated: number
  gone: number
  restored: number
}

/**
 * A removed album comes back only if it was saved in Spotify again after the user removed it
 * (its Spotify added_at is newer than the removal). Mixtapes have no saved-at time, so a removed
 * mixtape stays removed until the user restores it.
 */
export function resavedAfterRemoval(r: LibraryRecord, src: SourceFields): boolean {
  return r.status === 'removed' && r.kind === 'album' && src.added_at > r.updated_at
}

export const FULL_SYNC_EVERY_MS = 7 * 24 * 60 * 60 * 1000

/** Full sync on first import and weekly after that; quick resync otherwise (docs/04, "Import and resync"). */
export async function chooseMode(db: LibraryDB, now: Millis): Promise<ImportMode> {
  const last = await getMeta<number>(db, 'last_full_import_at')
  return last === undefined || now - last >= FULL_SYNC_EVERY_MS ? 'full' : 'quick'
}

/** The default room, created on first run. */
export async function ensureRoom(db: LibraryDB, ctx: WriteContext): Promise<Room> {
  const existing = await db.rooms.toCollection().first()
  if (existing) return existing
  const room: Room = {
    id: newId('room'),
    user_id: ctx.user_id,
    name: 'Living room',
    wallpaper: 'living_room',
    format: 'vinyl',
    wood: 'walnut',
    side_b_pause: true,
    layout: 'covers',
    shelf_frame: 'cabinet',
    shelf_edge: 'standard',
    show_record_names: true,
    updated_at: ctx.now,
  }
  await writeRows(db, 'room', [{ before: null, after: room }], ctx)
  return room
}

/**
 * Bring Spotify's saved albums and playlists into the local library.
 * - New items land "On the table", newest first, ahead of what is already there.
 * - Known items keep their place; only source metadata is refreshed.
 * - In a full import, items no longer in Spotify become ghosts (`status = gone`) and keep their
 *   slot. True Library never deletes a placement on its own.
 */
export async function importLibrary(
  db: LibraryDB,
  source: ImportSource,
  ctx: WriteContext,
  opts: {
    mode?: ImportMode
    onProgress?: (p: ImportProgress) => void
    /**
     * Which new arrivals to put on the table (Find → Saved on Spotify lets the user pick).
     * Defaults to all of them. Known records are refreshed or ghosted either way.
     */
    select?: (src: SourceFields) => boolean
  } = {},
): Promise<ImportResult> {
  const mode = opts.mode ?? (await chooseMode(db, ctx.now))
  const known = new Map((await db.records.toArray()).map((r) => [r.id, r]))
  const fetched: SourceFields[] = []
  const seenIds = new Set<string>()

  // Albums, newest saved first.
  let seen = 0
  albums: for await (const page of source.savedAlbums()) {
    for (const item of page.items) {
      const src = fromSavedAlbum(item)
      const existing = known.get(src.id)
      if (mode === 'quick' && existing && !resavedAfterRemoval(existing, src)) break albums
      if (!seenIds.has(src.id)) fetched.push(src)
      seenIds.add(src.id)
    }
    seen += page.items.length
    opts.onProgress?.({ phase: 'albums', seen, total: mode === 'full' ? page.total : null })
  }

  // Playlists: always the full list (it's short), so removed mixtapes are detected every time.
  seen = 0
  const playlistIds = new Set<string>()
  for await (const page of source.playlists()) {
    for (const p of page.items) {
      const src = fromPlaylist(p, ctx.now)
      playlistIds.add(src.id)
      if (!seenIds.has(src.id)) fetched.push(src)
      seenIds.add(src.id)
    }
    seen += page.items.length
    opts.onProgress?.({ phase: 'playlists', seen, total: page.total })
  }

  opts.onProgress?.({ phase: 'saving', seen: fetched.length, total: fetched.length })
  const result: ImportResult = { added: 0, updated: 0, gone: 0, restored: 0 }

  await db.transaction('rw', [db.records, db.record_links, db.rooms, db.outbox, db.meta], async () => {
    await ensureRoom(db, ctx)

    const changes: { before: LibraryRecord | null; after: LibraryRecord }[] = []
    // New arrivals: never seen before, or removed by the user and then saved again in Spotify.
    const arrivals = fetched.filter((s) => {
      const r = known.get(s.id)
      return (!r || resavedAfterRemoval(r, s)) && (opts.select?.(s) ?? true)
    })
    if (arrivals.length) {
      const table = [...known.values()]
        .filter((r) => r.shelf_id === null && r.status !== 'removed')
        .sort(byPosition)
      const keys = positionsBetween(null, table[0]?.position ?? null, arrivals.length)
      arrivals.forEach((src, i) => {
        const before = known.get(src.id) ?? null
        const fresh = newRecord(src, ctx.user_id, keys[i] as string, ctx.now)
        // A re-added record keeps the user's notes from before.
        changes.push({ before, after: before ? { ...fresh, notes: before.notes } : fresh })
      })
      result.added = arrivals.length
    }

    for (const src of fetched) {
      const before = known.get(src.id)
      // Removed records stay removed (and untouched) while they are still saved in Spotify.
      if (!before || before.status === 'removed') continue
      const after = refreshRecord(before, src, ctx.now)
      if (after === before) continue
      if (before.status === 'gone') result.restored++
      else result.updated++
      changes.push({ before, after })
    }

    for (const r of known.values()) {
      if (r.status !== 'saved') continue
      const missing = r.kind === 'mixtape' ? !playlistIds.has(r.id) : mode === 'full' && !seenIds.has(r.id)
      if (missing) {
        changes.push({ before: r, after: { ...r, status: 'gone', updated_at: ctx.now } })
        result.gone++
      }
    }

    await writeRows(db, 'record', changes, ctx)
    await writeRows(
      db,
      'record_link',
      changes
        .filter((c) => c.before === null)
        .map((c) => ({ before: null, after: spotifyLink(c.after.id, ctx.now) })),
      ctx,
    )
    await setMeta(db, 'last_import_at', ctx.now)
    if (mode === 'full') await setMeta(db, 'last_full_import_at', ctx.now)
  })

  return result
}
