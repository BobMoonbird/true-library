import { byPosition, deletionFor, type LibraryRecord, removeRecord as plan, positionBetween } from '@tl/core'
import { type LibraryDB, type WriteContext, writeRows } from './db'

/**
 * Remove a record from True Library completely (Boris, UX review 2026-12-04): off its shelf or the
 * table, out of every stack, hidden everywhere, and not brought back by the next import while it
 * is still saved in Spotify. It does not touch the user's Spotify library.
 */
export async function removeFromLibrary(db: LibraryDB, recordId: string, ctx: WriteContext): Promise<void> {
  await db.transaction('rw', db.records, db.stack_items, db.outbox, async () => {
    const before = await db.records.get(recordId)
    if (!before) throw new Error(`Unknown record ${recordId}`)
    const items = await db.stack_items.filter((i) => i.kind === 'record' && i.ref === recordId).toArray()
    const { record, deleteStackItems } = plan({ records: [before], stack_items: items }, recordId, ctx.now)
    await writeRows(db, 'record', [{ before, after: record }], ctx)
    if (deleteStackItems.length) {
      await db.stack_items.bulkDelete(deleteStackItems.map((i) => i.id))
      await db.outbox.bulkAdd(deleteStackItems.map((i) => deletionFor('stack_item', i, ctx)))
    }
  })
}

/** Bring a removed record back onto the table (undo, or from a "Removed" list later). */
export async function restoreToLibrary(
  db: LibraryDB,
  recordId: string,
  ctx: WriteContext,
): Promise<LibraryRecord> {
  return db.transaction('rw', db.records, db.outbox, async () => {
    const before = await db.records.get(recordId)
    if (!before) throw new Error(`Unknown record ${recordId}`)
    if (before.status !== 'removed') return before
    const first = (
      await db.records.filter((r) => r.shelf_id === null && r.status !== 'removed').toArray()
    ).sort(byPosition)[0]
    const after: LibraryRecord = {
      ...before,
      status: 'saved',
      shelf_id: null,
      position: positionBetween(null, first?.position ?? null),
      updated_at: ctx.now,
    }
    await writeRows(db, 'record', [{ before, after }], ctx)
    return after
  })
}
