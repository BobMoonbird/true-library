import type { LibrarySnapshot } from '../library'
import { positionsBetween } from '../position'
import type { LibraryRecord, Room, Shelf, Stack, StackItem } from '../schema'

export const T0 = 1_764_000_000_000

export function room(over: Partial<Room> = {}): Room {
  return {
    id: 'room_1',
    user_id: 'u1',
    name: 'Living room',
    wallpaper: 'living_room',
    format: 'vinyl',
    wood: 'walnut',
    side_b_pause: true,
    layout: 'covers',
    shelf_frame: 'cabinet',
    shelf_edge: 'standard',
    show_record_names: true,
    updated_at: T0,
    ...over,
  }
}

export function shelf(id: string, position: string, over: Partial<Shelf> = {}): Shelf {
  return { id, room_id: 'room_1', name: id, kind: 'shelf', position, locked: false, updated_at: T0, ...over }
}

export function record(
  id: string,
  shelf_id: string | null,
  position: string,
  over: Partial<LibraryRecord> = {},
): LibraryRecord {
  return {
    id,
    user_id: 'u1',
    kind: 'album',
    title: `Album ${id}`,
    artist: 'Artist',
    upc: null,
    isrc_first: null,
    year_original: null,
    cover_url: 'https://i.scdn.co/image/abc',
    added_at: T0,
    status: 'saved',
    shelf_id,
    position,
    notes: null,
    updated_at: T0,
    ...over,
  }
}

export function stack(id: string, over: Partial<Stack> = {}): Stack {
  return { id, user_id: 'u1', name: id, position: 'a0', updated_at: T0, ...over }
}

export function item(
  id: string,
  stack_id: string,
  position: string,
  kind: 'record' | 'stack',
  ref: string,
): StackItem {
  return { id, stack_id, position, kind, ref, updated_at: T0 }
}

/** Two shelves (A, B), three records on A, two on the table, one empty stack. */
export function smallLibrary(): LibrarySnapshot {
  const k = positionsBetween(null, null, 3)
  return {
    rooms: [room()],
    shelves: [shelf('A', k[0] as string), shelf('B', k[1] as string)],
    separators: [],
    records: [
      record('r1', 'A', k[0] as string),
      record('r2', 'A', k[1] as string),
      record('r3', 'A', k[2] as string),
      record('t1', null, k[0] as string),
      record('t2', null, k[1] as string),
    ],
    stacks: [stack('s1')],
    stack_items: [],
  }
}
