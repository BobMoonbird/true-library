import { byPosition, type LibraryRecord, type Place } from '@tl/core'
import { deviceId, getMeta, type WriteContext } from '../../data/db'
import { db } from '../../data/db-instance'
import { removeFromLibrary, restoreToLibrary } from '../../data/remove'
import { toast } from '../../ui/toast'
import {
  createShelf,
  deleteShelf,
  LockedShelfError,
  moveShelf,
  placeRecord,
  recordsAt,
  type TidyBy,
  tidyShelf,
  updateShelf,
} from './actions'
import { type RowKey, restoreRows, snapshot, UndoHistory } from './history'

/**
 * The app's shelving actions: each snapshots for undo, writes, and shows the result toast with
 * Undo (UX spec §7). Screens and the drag engine call these; tests call ./actions directly.
 */

export const history = new UndoHistory()

export async function writeContext(): Promise<WriteContext> {
  const user =
    (await getMeta<string>(db, 'user_id')) ?? (await db.records.toCollection().first())?.user_id ?? 'local'
  return { user_id: user, device_id: await deviceId(db), now: Date.now() }
}

/**
 * Run a change with undo: snapshot `keys`, run `fn`, record the step. Returns the step id (for a
 * toast's Undo) and fn's result. Exported for build-plan step 9 (Stack changes).
 */
export async function tracked<T>(
  label: string,
  keys: readonly RowKey[],
  fn: (ctx: WriteContext) => Promise<T>,
): Promise<{ step: number; result: T }> {
  const ctx = await writeContext()
  const rows = await snapshot(db, keys)
  const result = await fn(ctx)
  return { step: history.push(label, rows).id, result }
}

/** Undo one step (the latest when no id). Returns its label, or null if there was nothing. */
export async function undo(step?: number): Promise<string | null> {
  const s = history.take(step)
  if (!s) return null
  await restoreRows(db, s.rows, await writeContext())
  return s.label
}

export async function undoLatest(): Promise<void> {
  const label = await undo()
  toast(label ? `Undone: ${label}` : 'Nothing to undo')
}

const withUndo = (text: string, step: number) => toast(text, () => undo(step).then(() => undefined))

/** Run an action; turn a locked-shelf refusal into a toast instead of an error. */
async function guard<T>(fn: () => Promise<T>): Promise<T | null> {
  try {
    return await fn()
  } catch (e) {
    if (e instanceof LockedShelfError) {
      toast(`${e.shelf.name} is locked`)
      return null
    }
    throw e
  }
}

export async function shelfName(place: Place): Promise<string> {
  if (place === null) return 'New in collection'
  return (await db.shelves.get(place))?.name ?? 'a shelf'
}

/** Place a record and toast "Punisher → Sunday Morning, 2 of 12". */
export async function place(recordId: string, place: Place, index: number): Promise<boolean> {
  const done = await guard(() =>
    tracked('place', [{ table: 'record', id: recordId }], (ctx) =>
      placeRecord(db, recordId, place, index, ctx),
    ),
  )
  if (!done) return false
  const { record, index: at, count } = done.result
  if (place === null) withUndo(`${record.title} is back in New in collection`, done.step)
  else withUndo(`${record.title} → ${await shelfName(place)}, ${at + 1} of ${count}`, done.step)
  return true
}

/** Back to the table: to the front, where new arrivals are seen first. */
export const backToTable = (recordId: string) => place(recordId, null, 0)

export async function newShelf(name: string): Promise<string | null> {
  const room = await db.rooms.toCollection().first()
  if (!room) return null
  // The new shelf's id is only known after; undo deletes it via a post-hoc snapshot of "nothing".
  const ctx = await writeContext()
  const shelf = await createShelf(db, room.id, name, ctx)
  const step = history.push('new shelf', [{ table: 'shelf', id: shelf.id, row: null }]).id
  withUndo(`New shelf: ${shelf.name}`, step)
  return shelf.id
}

export async function renameShelf(shelfId: string, name: string): Promise<void> {
  await tracked('rename shelf', [{ table: 'shelf', id: shelfId }], (ctx) =>
    updateShelf(db, shelfId, { name }, ctx),
  )
}

export async function lockShelf(shelfId: string, locked: boolean): Promise<void> {
  const { step, result } = await tracked(
    locked ? 'lock' : 'unlock',
    [{ table: 'shelf', id: shelfId }],
    (ctx) => updateShelf(db, shelfId, { locked }, ctx),
  )
  withUndo(locked ? `${result.name} is locked` : `${result.name} is unlocked`, step)
}

export async function nudgeShelf(shelfId: string, dir: -1 | 1): Promise<void> {
  await tracked('move shelf', [{ table: 'shelf', id: shelfId }], (ctx) => moveShelf(db, shelfId, dir, ctx))
}

const recordKeys = (records: readonly LibraryRecord[]): RowKey[] =>
  records.map((r) => ({ table: 'record', id: r.id }))

export async function tidy(shelfId: string, by: TidyBy): Promise<void> {
  const records = await recordsAt(db, shelfId)
  const done = await guard(() =>
    tracked('tidy', recordKeys(records), (ctx) => tidyShelf(db, shelfId, by, ctx)),
  )
  if (done) withUndo(`Tidied by ${by}. The order is yours again.`, done.step)
}

export async function removeShelf(shelfId: string): Promise<void> {
  const shelf = await db.shelves.get(shelfId)
  if (!shelf) return
  const records = await recordsAt(db, shelfId)
  const { step, result } = await tracked(
    'remove shelf',
    [{ table: 'shelf', id: shelfId }, ...recordKeys(records)],
    (ctx) => deleteShelf(db, shelfId, ctx),
  )
  withUndo(
    result
      ? `${shelf.name} removed. ${result} record${result > 1 ? 's' : ''} back in New in collection`
      : `${shelf.name} removed`,
    step,
  )
}

/** Remove from True Library only (never unsaves on Spotify). */
export async function removeRecord(recordId: string): Promise<void> {
  const record = await db.records.get(recordId)
  if (!record) return
  const items = await db.stack_items.filter((i) => i.kind === 'record' && i.ref === recordId).toArray()
  const shelf = record.shelf_id ? await db.shelves.get(record.shelf_id) : undefined
  if (shelf?.locked) {
    toast(`${shelf.name} is locked`)
    return
  }
  const done = await tracked(
    'remove',
    [{ table: 'record', id: recordId }, ...items.map((i) => ({ table: 'stack_item' as const, id: i.id }))],
    (ctx) => removeFromLibrary(db, recordId, ctx),
  )
  withUndo(`${record.title} removed from your library`, done.step)
}

/** Restore a removed record onto the table (Find → Saved on Spotify → Removed). */
export async function restoreRecord(recordId: string): Promise<void> {
  const { step, result } = await tracked('restore', [{ table: 'record', id: recordId }], (ctx) =>
    restoreToLibrary(db, recordId, ctx),
  )
  withUndo(`${result.title} is back in New in collection`, step)
}

/** "Late Night, 4 of 12 · next to X and Y" for the record sheet. */
export function describePlace(
  record: LibraryRecord,
  siblings: readonly LibraryRecord[],
  shelf: string | null,
): string {
  if (!record.shelf_id) return 'New in collection, waiting for a place'
  const list = [...siblings].sort(byPosition)
  const i = list.findIndex((r) => r.id === record.id)
  const near = [list[i - 1], list[i + 1]].filter(Boolean).map((r) => (r as LibraryRecord).title)
  const next = near.length ? ` · next to ${near.join(' and ')}` : ''
  return `${shelf ?? 'A shelf'}, ${i + 1} of ${list.length}${next}`
}
