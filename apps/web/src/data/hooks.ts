import { byPosition, type LibraryRecord, type Room, type Shelf, type StackItem } from '@tl/core'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from './db-instance'

/**
 * Reactive reads from IndexedDB (local-first: screens never wait on the network).
 * Every hook re-renders when the underlying tables change, including after an import or sync.
 * `undefined` means "still loading".
 */

export function useRoom(): Room | undefined | null {
  return useLiveQuery(async () => (await db.rooms.toCollection().first()) ?? null, [])
}

/** Shelves of the room, in order. */
export function useShelves(roomId: string | undefined): Shelf[] | undefined {
  return useLiveQuery(
    async () => (roomId ? (await db.shelves.where('room_id').equals(roomId).toArray()).sort(byPosition) : []),
    [roomId],
  )
}

/** Every record that isn't removed. Screens group them by shelf themselves. */
export function useLiveRecords(): LibraryRecord[] | undefined {
  return useLiveQuery(() => db.records.filter((r) => r.status !== 'removed').toArray(), [])
}

/** Records grouped by place, each group in order. Key '' is the table. */
export function groupByPlace(records: readonly LibraryRecord[]): Map<string, LibraryRecord[]> {
  const out = new Map<string, LibraryRecord[]>()
  for (const r of records) {
    const key = r.shelf_id ?? ''
    const list = out.get(key)
    if (list) list.push(r)
    else out.set(key, [r])
  }
  for (const list of out.values()) list.sort(byPosition)
  return out
}

/** The first (and in M1 only) stack's items, in order. */
export function useStackItems(): StackItem[] | undefined {
  return useLiveQuery(async () => {
    const stack = await db.stacks.toCollection().first()
    if (!stack) return []
    return (await db.stack_items.where('stack_id').equals(stack.id).toArray()).sort(byPosition)
  }, [])
}
