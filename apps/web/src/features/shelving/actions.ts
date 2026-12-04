import {
  byPosition,
  deletionFor,
  type LibraryRecord,
  moveRecord,
  newId,
  type Place,
  positionAt,
  rebalance,
  returnShelfToTable,
  type Shelf,
} from '@tl/core'
import { type LibraryDB, type WriteContext, writeRows } from '../../data/db'
import { spineColor } from '../records/color'

/**
 * Shelving writes (build-plan step 8). Each one is a single Dexie transaction that writes the
 * rows and their change-log entries together. They take the db so tests can use their own.
 * Undo is handled one level up (history.ts) by snapshotting the rows first.
 */

export class LockedShelfError extends Error {
  constructor(readonly shelf: Shelf) {
    super(`${shelf.name} is locked`)
  }
}

/** Live records in a place (a shelf id, or null for the table), in order. */
export async function recordsAt(db: LibraryDB, place: Place): Promise<LibraryRecord[]> {
  const rows =
    place === null
      ? await db.records.filter((r) => r.shelf_id === null).toArray()
      : await db.records.where('shelf_id').equals(place).toArray()
  return rows.filter((r) => r.status !== 'removed').sort(byPosition)
}

async function assertUnlocked(db: LibraryDB, shelfId: string | null): Promise<void> {
  if (!shelfId) return
  const shelf = await db.shelves.get(shelfId)
  if (shelf?.locked) throw new LockedShelfError(shelf)
}

export interface Placed {
  record: LibraryRecord
  /** 0-based index in the new place. */
  index: number
  /** Records in the new place, including this one. */
  count: number
}

/**
 * Put a record at `index` of a place (0 = first; the index ignores the record itself). Refuses
 * moves into or out of a locked shelf. Moving within the same place reorders.
 */
export async function placeRecord(
  db: LibraryDB,
  recordId: string,
  place: Place,
  index: number,
  ctx: WriteContext,
): Promise<Placed> {
  return db.transaction('rw', db.records, db.shelves, db.outbox, async () => {
    const before = await db.records.get(recordId)
    if (!before || before.status === 'removed') throw new Error(`Unknown record ${recordId}`)
    if (before.shelf_id !== place) {
      await assertUnlocked(db, before.shelf_id)
      await assertUnlocked(db, place)
    } else {
      await assertUnlocked(db, place)
    }
    const siblings = await recordsAt(db, place)
    const after = moveRecord([...siblings, before], recordId, place, index, ctx.now)
    await writeRows(db, 'record', [{ before, after }], ctx)
    const others = siblings.filter((r) => r.id !== recordId)
    const at = Math.max(0, Math.min(index, others.length))
    return { record: after, index: at, count: others.length + 1 }
  })
}

/** Index where the Place sheet suggests a record goes: its current slot, else alphabetical by artist. */
export function suggestedIndex(
  record: LibraryRecord,
  others: readonly LibraryRecord[],
  current: number,
): number {
  if (current >= 0) return current
  const key = (r: LibraryRecord) => r.artist.replace(/^the\s+/i, '')
  const i = others.findIndex((o) => key(o).localeCompare(key(record), undefined, { sensitivity: 'base' }) > 0)
  return i === -1 ? others.length : i
}

export async function createShelf(
  db: LibraryDB,
  roomId: string,
  name: string,
  ctx: WriteContext,
): Promise<Shelf> {
  return db.transaction('rw', db.shelves, db.outbox, async () => {
    const shelves = (await db.shelves.where('room_id').equals(roomId).toArray()).sort(byPosition)
    const shelf: Shelf = {
      id: newId('shelf'),
      room_id: roomId,
      name: cleanName(name),
      kind: 'shelf',
      position: positionAt(shelves, shelves.length),
      locked: false,
      updated_at: ctx.now,
    }
    await writeRows(db, 'shelf', [{ before: null, after: shelf }], ctx)
    return shelf
  })
}

/** Shelf names are 1–24 characters (schema); trimmed, with a fallback. */
export function cleanName(name: string): string {
  const n = name.trim().replace(/\s+/g, ' ').slice(0, 24)
  return n || 'New shelf'
}

export async function updateShelf(
  db: LibraryDB,
  shelfId: string,
  patch: Partial<Pick<Shelf, 'name' | 'locked'>>,
  ctx: WriteContext,
): Promise<Shelf> {
  return db.transaction('rw', db.shelves, db.outbox, async () => {
    const before = await db.shelves.get(shelfId)
    if (!before) throw new Error(`Unknown shelf ${shelfId}`)
    const after: Shelf = {
      ...before,
      ...(patch.name !== undefined ? { name: cleanName(patch.name) } : {}),
      ...(patch.locked !== undefined ? { locked: patch.locked } : {}),
      updated_at: ctx.now,
    }
    await writeRows(db, 'shelf', [{ before, after }], ctx)
    return after
  })
}

/** Move a shelf one step up (-1) or down (+1) in the bookcase. */
export async function moveShelf(
  db: LibraryDB,
  shelfId: string,
  step: -1 | 1,
  ctx: WriteContext,
): Promise<void> {
  await db.transaction('rw', db.shelves, db.outbox, async () => {
    const shelf = await db.shelves.get(shelfId)
    if (!shelf) throw new Error(`Unknown shelf ${shelfId}`)
    const all = (await db.shelves.where('room_id').equals(shelf.room_id).toArray()).sort(byPosition)
    const from = all.findIndex((s) => s.id === shelfId)
    const to = from + step
    if (to < 0 || to >= all.length) return
    const others = all.filter((s) => s.id !== shelfId)
    const after = { ...shelf, position: positionAt(others, to), updated_at: ctx.now }
    await writeRows(db, 'shelf', [{ before: shelf, after }], ctx)
  })
}

export type TidyBy = 'artist' | 'year' | 'colour'

/** A one-off sort of a shelf (UX spec §8). Afterwards the order is manual again. */
export async function tidyShelf(
  db: LibraryDB,
  shelfId: string,
  by: TidyBy,
  ctx: WriteContext,
): Promise<void> {
  await db.transaction('rw', db.records, db.shelves, db.outbox, async () => {
    await assertUnlocked(db, shelfId)
    const records = await recordsAt(db, shelfId)
    const artist = (r: LibraryRecord) => r.artist.replace(/^the\s+/i, '')
    const cmp: Record<TidyBy, (a: LibraryRecord, b: LibraryRecord) => number> = {
      artist: (a, b) =>
        artist(a).localeCompare(artist(b), undefined, { sensitivity: 'base' }) ||
        (a.year_original ?? 0) - (b.year_original ?? 0),
      year: (a, b) =>
        (a.year_original ?? 9999) - (b.year_original ?? 9999) || artist(a).localeCompare(artist(b)),
      // Until covers give us a dominant colour, the record's stable spine colour stands in.
      colour: (a, b) =>
        spineColor(a.id).localeCompare(spineColor(b.id)) || artist(a).localeCompare(artist(b)),
    }
    const sorted = rebalance([...records].sort(cmp[by]))
    const changes = sorted.map((after) => ({
      before: records.find((r) => r.id === after.id) as LibraryRecord,
      after: { ...after, updated_at: ctx.now },
    }))
    await writeRows(db, 'record', changes, ctx)
  })
}

/** Delete a shelf. Its records go back to the end of the table; records are never deleted. */
export async function deleteShelf(db: LibraryDB, shelfId: string, ctx: WriteContext): Promise<number> {
  return db.transaction('rw', [db.records, db.shelves, db.separators, db.outbox], async () => {
    const shelf = await db.shelves.get(shelfId)
    if (!shelf) return 0
    const onShelf = await recordsAt(db, shelfId)
    const table = await recordsAt(db, null)
    const moved = returnShelfToTable([...onShelf, ...table], shelfId, ctx.now)
    await writeRows(
      db,
      'record',
      moved.map((after) => ({ before: onShelf.find((r) => r.id === after.id) as LibraryRecord, after })),
      ctx,
    )
    const seps = await db.separators.where('shelf_id').equals(shelfId).toArray()
    await db.separators.bulkDelete(seps.map((s) => s.id))
    await db.shelves.delete(shelfId)
    await db.outbox.bulkAdd([
      ...seps.map((s) => deletionFor('separator', s, ctx)),
      deletionFor('shelf', shelf, ctx),
    ])
    return moved.length
  })
}
