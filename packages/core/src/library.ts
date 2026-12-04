import { byPosition, positionAt } from './position'
import type { LibraryRecord, Millis, Room, Separator, Shelf, Stack, StackItem } from './schema'

/** Everything the rules below look at. Arrays in any order. */
export interface LibrarySnapshot {
  rooms: readonly Room[]
  shelves: readonly Shelf[]
  separators: readonly Separator[]
  records: readonly LibraryRecord[]
  stacks: readonly Stack[]
  stack_items: readonly StackItem[]
}

/** Where a record lives: a shelf id, or null for the table. */
export type Place = string | null

/** Records in one place (a shelf, or the table), in order. Removed records are in no place. */
export function recordsIn(records: readonly LibraryRecord[], place: Place): LibraryRecord[] {
  return records.filter((r) => r.shelf_id === place && r.status !== 'removed').sort(byPosition)
}

/**
 * Remove a record from the library completely: it leaves its shelf (or the table) and every
 * stack, and is hidden everywhere. The row stays as a tombstone with `status = removed` so the
 * next import doesn't bring it back while it is still saved in Spotify, and so sync can tell other
 * devices. Returns the updated record and the stack items to delete.
 */
export function removeRecord(
  snapshot: Pick<LibrarySnapshot, 'records' | 'stack_items'>,
  recordId: string,
  now: Millis,
): { record: LibraryRecord; deleteStackItems: StackItem[] } {
  const record = snapshot.records.find((r) => r.id === recordId)
  if (!record) throw new Error(`Unknown record ${recordId}`)
  return {
    record: { ...record, status: 'removed', shelf_id: null, updated_at: now },
    deleteStackItems: snapshot.stack_items.filter((i) => i.kind === 'record' && i.ref === recordId),
  }
}

/**
 * Move a record to `place` at `index` (0 = first). Returns the updated record; the caller writes
 * it. Because a record has exactly one `shelf_id`, moving it is the only way to change where it
 * is: "one album, one place" holds by construction.
 */
export function moveRecord(
  records: readonly LibraryRecord[],
  recordId: string,
  place: Place,
  index: number,
  now: Millis,
): LibraryRecord {
  const record = records.find((r) => r.id === recordId)
  if (!record) throw new Error(`Unknown record ${recordId}`)
  const siblings = recordsIn(records, place).filter((r) => r.id !== recordId)
  return { ...record, shelf_id: place, position: positionAt(siblings, index), updated_at: now }
}

/** Send a shelf's records back to the end of the table (used when a shelf is deleted). Never deletes records. */
export function returnShelfToTable(
  records: readonly LibraryRecord[],
  shelfId: string,
  now: Millis,
): LibraryRecord[] {
  const moving = recordsIn(records, shelfId)
  const table = [...recordsIn(records, null)]
  return moving.map((r) => {
    const moved = { ...r, shelf_id: null, position: positionAt(table, table.length), updated_at: now }
    table.push(moved)
    return moved
  })
}

/** Items of one stack, in order. */
export function stackItemsOf(items: readonly StackItem[], stackId: string): StackItem[] {
  return items.filter((i) => i.stack_id === stackId).sort(byPosition)
}

/** True if putting stack `childId` inside stack `parentId` would make a stack contain itself. */
export function wouldCreateCycle(items: readonly StackItem[], parentId: string, childId: string): boolean {
  if (parentId === childId) return true
  const seen = new Set<string>()
  const walk = (id: string): boolean => {
    if (id === parentId) return true
    if (seen.has(id)) return false
    seen.add(id)
    return items.some((i) => i.stack_id === id && i.kind === 'stack' && walk(i.ref))
  }
  return walk(childId)
}

/**
 * Record ids a stack plays, in order, with nested stacks expanded in place. A record that appears
 * twice plays twice. Unknown refs and cycles are skipped rather than thrown, so a half-synced
 * library still plays.
 */
export function flattenStack(
  snapshot: Pick<LibrarySnapshot, 'records' | 'stack_items'>,
  stackId: string,
): string[] {
  const known = new Set(snapshot.records.filter((r) => r.status !== 'removed').map((r) => r.id))
  const out: string[] = []
  const walk = (id: string, path: Set<string>) => {
    for (const item of stackItemsOf(snapshot.stack_items, id)) {
      if (item.kind === 'record') {
        if (known.has(item.ref)) out.push(item.ref)
      } else if (!path.has(item.ref)) {
        walk(item.ref, new Set([...path, item.ref]))
      }
    }
  }
  walk(stackId, new Set([stackId]))
  return out
}

export type Violation =
  | { code: 'record-on-missing-shelf'; record_id: string; shelf_id: string }
  | { code: 'shelf-in-missing-room'; shelf_id: string; room_id: string }
  | { code: 'separator-on-missing-shelf'; separator_id: string; shelf_id: string }
  | { code: 'duplicate-record-id'; record_id: string }
  | { code: 'duplicate-position'; place: Place; position: string; ids: string[] }
  | { code: 'stack-item-in-missing-stack'; item_id: string; stack_id: string }
  | { code: 'stack-item-missing-ref'; item_id: string; kind: 'record' | 'stack'; ref: string }
  | { code: 'stack-cycle'; stack_id: string }

/**
 * Check the library's structural rules. Returns every violation found (empty = valid).
 * Used by tests after each operation, by the JSON import, and later by sync and the librarian.
 */
export function validateLibrary(lib: LibrarySnapshot): Violation[] {
  const out: Violation[] = []
  const roomIds = new Set(lib.rooms.map((r) => r.id))
  const shelfIds = new Set(lib.shelves.map((s) => s.id))
  const stackIds = new Set(lib.stacks.map((s) => s.id))

  for (const s of lib.shelves) {
    if (!roomIds.has(s.room_id))
      out.push({ code: 'shelf-in-missing-room', shelf_id: s.id, room_id: s.room_id })
  }
  for (const s of lib.separators) {
    if (!shelfIds.has(s.shelf_id))
      out.push({ code: 'separator-on-missing-shelf', separator_id: s.id, shelf_id: s.shelf_id })
  }

  const recordIds = new Set<string>()
  const byPlace = new Map<string, Map<string, string[]>>()
  for (const r of lib.records) {
    if (recordIds.has(r.id)) out.push({ code: 'duplicate-record-id', record_id: r.id })
    recordIds.add(r.id)
    if (r.status === 'removed') continue
    if (r.shelf_id !== null && !shelfIds.has(r.shelf_id))
      out.push({ code: 'record-on-missing-shelf', record_id: r.id, shelf_id: r.shelf_id })
    const key = r.shelf_id ?? ''
    const positions = byPlace.get(key) ?? new Map<string, string[]>()
    positions.set(r.position, [...(positions.get(r.position) ?? []), r.id])
    byPlace.set(key, positions)
  }
  for (const [key, positions] of byPlace) {
    for (const [position, ids] of positions) {
      if (ids.length > 1) out.push({ code: 'duplicate-position', place: key || null, position, ids })
    }
  }

  const liveRecordIds = new Set(lib.records.filter((r) => r.status !== 'removed').map((r) => r.id))
  for (const i of lib.stack_items) {
    if (!stackIds.has(i.stack_id))
      out.push({ code: 'stack-item-in-missing-stack', item_id: i.id, stack_id: i.stack_id })
    const known = i.kind === 'record' ? liveRecordIds : stackIds
    if (!known.has(i.ref))
      out.push({ code: 'stack-item-missing-ref', item_id: i.id, kind: i.kind, ref: i.ref })
  }
  for (const s of lib.stacks) {
    const others = lib.stack_items.filter((i) => !(i.stack_id === s.id && i.kind === 'stack'))
    const children = lib.stack_items.filter((i) => i.stack_id === s.id && i.kind === 'stack')
    if (children.some((c) => wouldCreateCycle(others, s.id, c.ref)))
      out.push({ code: 'stack-cycle', stack_id: s.id })
  }
  return out
}
