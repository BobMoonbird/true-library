import { byPosition, deletionFor, newId, positionBetween, type Stack, type StackItem } from '@tl/core'
import { deviceId, getMeta, type LibraryDB, type WriteContext, writeRows } from '../../data/db'
import { db as defaultDb } from '../../data/db-instance'

/**
 * Stack actions (UX spec §4). A record in the Stack stays on its shelf (one album, one place): the
 * Stack only holds `stack_item` rows that reference records. M1 has one stack per library.
 * Every write goes through writeRows so M2 sync gets a change-log entry.
 */

export async function writeContext(db: LibraryDB = defaultDb): Promise<WriteContext> {
  return {
    user_id: (await getMeta<string>(db, 'user_id')) ?? 'local',
    device_id: await deviceId(db),
    now: Date.now(),
  }
}

async function theStack(db: LibraryDB, ctx: WriteContext): Promise<Stack> {
  const existing = await db.stacks.toCollection().first()
  if (existing) return existing
  const stack: Stack = {
    id: newId('stack'),
    user_id: ctx.user_id,
    name: 'Stack',
    position: positionBetween(null, null),
    updated_at: ctx.now,
  }
  await writeRows(db, 'stack', [{ before: null, after: stack }], ctx)
  return stack
}

async function itemsOf(db: LibraryDB, stackId: string): Promise<StackItem[]> {
  return (await db.stack_items.where('stack_id').equals(stackId).toArray()).sort(byPosition)
}

/** Record ids in the Stack, in play order. */
export async function stackRecordIds(db: LibraryDB = defaultDb): Promise<string[]> {
  const stack = await db.stacks.toCollection().first()
  if (!stack) return []
  return (await itemsOf(db, stack.id)).filter((i) => i.kind === 'record').map((i) => i.ref)
}

/**
 * Put a record in the Stack at `index` (default: the end). A record that is already there moves.
 * Returns its new index.
 */
export async function addToStack(
  recordId: string,
  index?: number,
  db: LibraryDB = defaultDb,
): Promise<number> {
  const ctx = await writeContext(db)
  return db.transaction('rw', [db.stacks, db.stack_items, db.outbox], async () => {
    const stack = await theStack(db, ctx)
    const items = await itemsOf(db, stack.id)
    const existing = items.find((i) => i.kind === 'record' && i.ref === recordId)
    const others = items.filter((i) => i !== existing)
    const at = Math.max(0, Math.min(index ?? others.length, others.length))
    const position = positionBetween(others[at - 1]?.position ?? null, others[at]?.position ?? null)
    const after: StackItem = existing
      ? { ...existing, position, updated_at: ctx.now }
      : { id: newId('si'), stack_id: stack.id, kind: 'record', ref: recordId, position, updated_at: ctx.now }
    await writeRows(db, 'stack_item', [{ before: existing ?? null, after }], ctx)
    return at
  })
}

/** Take a record off the Stack (it stays wherever it lives). Returns false if it wasn't there. */
export async function takeOffStack(recordId: string, db: LibraryDB = defaultDb): Promise<boolean> {
  const ctx = await writeContext(db)
  return db.transaction('rw', [db.stack_items, db.outbox], async () => {
    const gone = await db.stack_items.filter((i) => i.kind === 'record' && i.ref === recordId).toArray()
    if (!gone.length) return false
    await db.stack_items.bulkDelete(gone.map((i) => i.id))
    await db.outbox.bulkAdd(gone.map((i) => deletionFor('stack_item', i, ctx)))
    return true
  })
}

/** Empty the Stack. Returns the record ids that were in it, in order (for undo). */
export async function clearStack(db: LibraryDB = defaultDb): Promise<string[]> {
  const ctx = await writeContext(db)
  return db.transaction('rw', [db.stacks, db.stack_items, db.outbox], async () => {
    const stack = await db.stacks.toCollection().first()
    if (!stack) return []
    const items = await itemsOf(db, stack.id)
    await db.stack_items.bulkDelete(items.map((i) => i.id))
    await db.outbox.bulkAdd(items.map((i) => deletionFor('stack_item', i, ctx)))
    return items.filter((i) => i.kind === 'record').map((i) => i.ref)
  })
}

/** Put records back in this order (undo for Clear). */
export async function restoreStack(recordIds: readonly string[], db: LibraryDB = defaultDb): Promise<void> {
  for (const id of recordIds) await addToStack(id, undefined, db)
}
