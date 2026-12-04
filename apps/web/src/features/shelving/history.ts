import { deletionFor, type TableName } from '@tl/core'
import type { LibraryDB, WriteContext } from '../../data/db'
import { tableOf, writeRows } from '../../data/db'

/**
 * Undo (UX spec §7): every change to place, shelf, Stack or library snapshots the rows it will
 * touch first. Undo writes the snapshot back (and deletes rows that didn't exist), through the
 * same change log as any other write, so sync sees an undo as an ordinary edit.
 */

export type UndoTable = Extract<TableName, 'record' | 'shelf' | 'stack_item'>
export interface RowKey {
  table: UndoTable
  id: string
}
export interface SavedRow extends RowKey {
  /** The row before the change; null when the change creates it. */
  row: Record<string, unknown> | null
}
export interface UndoStep {
  id: number
  label: string
  rows: SavedRow[]
}

/** Keep at least 30 steps (UX spec §7). */
export const HISTORY_LIMIT = 50

const tablesOf = (db: LibraryDB) => [db.records, db.shelves, db.stack_items, db.outbox]

export async function snapshot(db: LibraryDB, keys: readonly RowKey[]): Promise<SavedRow[]> {
  const seen = new Set<string>()
  const unique = keys.filter((k) => {
    const id = `${k.table}:${k.id}`
    if (seen.has(id)) return false
    seen.add(id)
    return true
  })
  return db.transaction('r', tablesOf(db), () =>
    Promise.all(
      unique.map(async (k) => ({
        ...k,
        row: ((await tableOf(db, k.table).get(k.id)) as Record<string, unknown> | undefined) ?? null,
      })),
    ),
  )
}

/** Put saved rows back as they were. */
export async function restoreRows(
  db: LibraryDB,
  rows: readonly SavedRow[],
  ctx: WriteContext,
): Promise<void> {
  await db.transaction('rw', tablesOf(db), async () => {
    for (const saved of rows) {
      const table = tableOf(db, saved.table)
      const current = ((await table.get(saved.id)) as Record<string, unknown> | undefined) ?? null
      if (saved.row === null) {
        if (current) {
          await table.delete(saved.id)
          await db.outbox.add(deletionFor(saved.table, current, ctx))
        }
        continue
      }
      await writeRows(
        db,
        saved.table,
        [{ before: current, after: { ...saved.row, updated_at: ctx.now } }],
        ctx,
      )
    }
  })
}

export class UndoHistory {
  private steps: UndoStep[] = []
  private next = 1

  push(label: string, rows: SavedRow[]): UndoStep {
    const step = { id: this.next++, label, rows }
    this.steps.push(step)
    if (this.steps.length > HISTORY_LIMIT) this.steps.shift()
    return step
  }

  get size(): number {
    return this.steps.length
  }

  /** Take a step out of the history (the latest one when no id is given). */
  take(id?: number): UndoStep | null {
    const i = id === undefined ? this.steps.length - 1 : this.steps.findIndex((s) => s.id === id)
    if (i < 0) return null
    return this.steps.splice(i, 1)[0] ?? null
  }

  clear(): void {
    this.steps = []
  }
}
