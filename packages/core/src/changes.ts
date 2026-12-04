import { type ChangeLogEntry, type Millis, rowId, type TableName } from './schema'

/**
 * Build the change-log entry for a local write (the M2 sync outbox). Only fields that changed are
 * recorded, so per-field last-writer-wins can merge edits from two devices. Returns null when
 * nothing changed. `before` is null for a new row.
 */
export function changeFor<T extends Record<string, unknown>>(
  table: TableName,
  before: T | null,
  after: T & { updated_at?: Millis },
  ctx: { user_id: string; device_id: string; now: Millis },
): ChangeLogEntry | null {
  const fields: Record<string, unknown> = {}
  for (const [k, v] of Object.entries(after)) {
    if (k === 'updated_at') continue
    if (before === null || !Object.is(before[k], v)) fields[k] = v
  }
  if (Object.keys(fields).length === 0) return null
  return {
    user_id: ctx.user_id,
    rev: 0,
    table_name: table,
    row_id: rowId(table, after),
    fields_json: JSON.stringify(fields),
    updated_at: after.updated_at ?? ctx.now,
    device_id: ctx.device_id,
  }
}

/** Change-log entry for a deleted row (e.g. a stack item). Sync applies `_deleted` as a delete. */
export function deletionFor(
  table: TableName,
  row: Record<string, unknown>,
  ctx: { user_id: string; device_id: string; now: Millis },
): ChangeLogEntry {
  return {
    user_id: ctx.user_id,
    rev: 0,
    table_name: table,
    row_id: rowId(table, row),
    fields_json: JSON.stringify({ _deleted: true }),
    updated_at: ctx.now,
    device_id: ctx.device_id,
  }
}
