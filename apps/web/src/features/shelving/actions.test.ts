import {
  byPosition,
  type LibraryRecord,
  newId,
  positionsBetween,
  type Room,
  type Shelf,
  type StackItem,
  validateLibrary,
} from '@tl/core'
import { beforeEach, describe, expect, it } from 'vitest'
import type { LibraryDB } from '../../data/db'
import { removeFromLibrary } from '../../data/remove'
import { ctx, freshDb } from '../../data/test-helpers'
import {
  createShelf,
  deleteShelf,
  LockedShelfError,
  moveShelf,
  placeRecord,
  recordsAt,
  suggestedIndex,
  tidyShelf,
  updateShelf,
} from './actions'
import { restoreRows, snapshot, UndoHistory } from './history'

let db: LibraryDB
let room: Room
let shelves: Shelf[]

const rec = (
  id: string,
  artist: string,
  shelf: string | null,
  position: string,
  year = 2000,
): LibraryRecord => ({
  id,
  user_id: 'u1',
  kind: 'album',
  title: `T-${id}`,
  artist,
  upc: null,
  isrc_first: null,
  year_original: year,
  cover_url: null,
  added_at: 1,
  status: 'saved',
  shelf_id: shelf,
  position,
  notes: null,
  updated_at: 1,
})

async function invariants() {
  const v = validateLibrary({
    rooms: await db.rooms.toArray(),
    shelves: await db.shelves.toArray(),
    separators: await db.separators.toArray(),
    records: await db.records.toArray(),
    stacks: await db.stacks.toArray(),
    stack_items: await db.stack_items.toArray(),
  })
  expect(v).toEqual([])
}

const ids = async (place: string | null) => (await recordsAt(db, place)).map((r) => r.id)

beforeEach(async () => {
  db = freshDb()
  room = {
    id: 'room1',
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
    updated_at: 1,
  }
  await db.rooms.put(room)
  const keys = positionsBetween(null, null, 4)
  shelves = ['A', 'B'].map((name, i) => ({
    id: `s${name}`,
    room_id: room.id,
    name,
    kind: 'shelf',
    position: keys[i] as string,
    locked: false,
    updated_at: 1,
  }))
  await db.shelves.bulkPut(shelves)
  await db.records.bulkPut([
    rec('a1', 'Miles Davis', 'sA', keys[0] as string, 1959),
    rec('a2', 'Björk', 'sA', keys[1] as string, 1997),
    rec('a3', 'The Beatles', 'sA', keys[2] as string, 1969),
    rec('t1', 'Air', null, keys[0] as string),
    rec('t2', 'Nirvana', null, keys[1] as string),
  ])
})

describe('placing records', () => {
  it('moves a table record into a gap on a shelf and logs the change', async () => {
    const r = await placeRecord(db, 't1', 'sA', 1, ctx(10))
    expect(r).toMatchObject({ index: 1, count: 4 })
    expect(await ids('sA')).toEqual(['a1', 't1', 'a2', 'a3'])
    expect(await ids(null)).toEqual(['t2'])
    expect(await db.outbox.count()).toBe(1)
    await invariants()
  })

  it('reorders within a shelf (index ignores the record itself)', async () => {
    await placeRecord(db, 'a1', 'sA', 2, ctx(10))
    expect(await ids('sA')).toEqual(['a2', 'a3', 'a1'])
    await placeRecord(db, 'a1', 'sA', 0, ctx(11))
    expect(await ids('sA')).toEqual(['a1', 'a2', 'a3'])
    await invariants()
  })

  it('sends a record back to the table', async () => {
    await placeRecord(db, 'a2', null, 0, ctx(10))
    expect(await ids(null)).toEqual(['a2', 't1', 't2'])
    await invariants()
  })

  it('refuses moves into or out of a locked shelf', async () => {
    await updateShelf(db, 'sA', { locked: true }, ctx(5))
    await expect(placeRecord(db, 't1', 'sA', 0, ctx(10))).rejects.toBeInstanceOf(LockedShelfError)
    await expect(placeRecord(db, 'a1', 'sB', 0, ctx(10))).rejects.toBeInstanceOf(LockedShelfError)
    await expect(placeRecord(db, 'a1', 'sA', 2, ctx(10))).rejects.toBeInstanceOf(LockedShelfError)
    expect(await ids('sA')).toEqual(['a1', 'a2', 'a3'])
  })

  it('suggests its current slot, else alphabetical by artist ignoring "The"', async () => {
    const others = await recordsAt(db, 'sA') // Miles Davis, Björk, The Beatles (hand order)
    const t2 = (await db.records.get('t2')) as LibraryRecord // Nirvana
    expect(suggestedIndex(t2, others, -1)).toBe(3) // no artist after N: at the end
    expect(suggestedIndex(t2, others, 1)).toBe(1)
    const air = (await db.records.get('t1')) as LibraryRecord
    expect(suggestedIndex(air, others, -1)).toBe(0)
  })
})

describe('shelves', () => {
  it('creates a shelf last, renames, moves and locks it', async () => {
    const s = await createShelf(db, room.id, '  Late   Night  ', ctx(10))
    expect(s.name).toBe('Late Night')
    const order = async () => (await db.shelves.toArray()).sort(byPosition).map((x) => x.name)
    expect(await order()).toEqual(['A', 'B', 'Late Night'])
    await moveShelf(db, s.id, -1, ctx(11))
    expect(await order()).toEqual(['A', 'Late Night', 'B'])
    await updateShelf(db, s.id, { name: 'Night', locked: true }, ctx(12))
    expect(await db.shelves.get(s.id)).toMatchObject({ name: 'Night', locked: true })
    await invariants()
  })

  it('tidies once by artist or year', async () => {
    await tidyShelf(db, 'sA', 'artist', ctx(10))
    expect(await ids('sA')).toEqual(['a3', 'a2', 'a1']) // Beatles, Björk, Davis
    await tidyShelf(db, 'sA', 'year', ctx(11))
    expect(await ids('sA')).toEqual(['a1', 'a3', 'a2'])
    await invariants()
  })

  it('deleting a shelf sends its records to the end of the table and never deletes them', async () => {
    const n = await deleteShelf(db, 'sA', ctx(10))
    expect(n).toBe(3)
    expect(await db.shelves.get('sA')).toBeUndefined()
    expect(await ids(null)).toEqual(['t1', 't2', 'a1', 'a2', 'a3'])
    expect(await db.records.count()).toBe(5)
    await invariants()
  })
})

describe('undo', () => {
  it('restores a move, a deleted shelf and a removal (with its stack item)', async () => {
    const history = new UndoHistory()
    const step = async (keys: Parameters<typeof snapshot>[1], fn: () => Promise<unknown>) => {
      const rows = await snapshot(db, keys)
      await fn()
      history.push('x', rows)
    }

    await step([{ table: 'record', id: 't1' }], () => placeRecord(db, 't1', 'sB', 0, ctx(10)))
    await step(
      [{ table: 'shelf', id: 'sA' }, ...['a1', 'a2', 'a3'].map((id) => ({ table: 'record' as const, id }))],
      () => deleteShelf(db, 'sA', ctx(11)),
    )
    await db.stacks.put({ id: 'st', user_id: 'u1', name: 'Stack', position: 'a0', updated_at: 1 })
    const item: StackItem = {
      id: newId('si'),
      stack_id: 'st',
      position: 'a0',
      kind: 'record',
      ref: 't2',
      updated_at: 1,
    }
    await db.stack_items.put(item)
    await step(
      [
        { table: 'record', id: 't2' },
        { table: 'stack_item', id: item.id },
      ],
      () => removeFromLibrary(db, 't2', ctx(12)),
    )
    expect(await db.stack_items.count()).toBe(0)

    for (let i = 0; i < 3; i++) {
      const s = history.take()
      if (s) await restoreRows(db, s.rows, ctx(20 + i))
      await invariants()
    }
    expect(history.size).toBe(0)
    expect(await ids('sA')).toEqual(['a1', 'a2', 'a3'])
    expect(await ids(null)).toEqual(['t1', 't2'])
    expect(await ids('sB')).toEqual([])
    expect(await db.stack_items.get(item.id)).toMatchObject({ ref: 't2' })
  })

  it('undoing a created row deletes it', async () => {
    const s = await createShelf(db, room.id, 'New', ctx(10))
    await restoreRows(db, [{ table: 'shelf', id: s.id, row: null }], ctx(11))
    expect(await db.shelves.get(s.id)).toBeUndefined()
    const last = await db.outbox.toCollection().last()
    expect(last?.fields_json).toContain('_deleted')
  })

  it('keeps a bounded history', () => {
    const h = new UndoHistory()
    for (let i = 0; i < 80; i++) h.push(`s${i}`, [])
    expect(h.size).toBeGreaterThanOrEqual(30)
    expect(h.size).toBeLessThanOrEqual(50)
    expect(h.take()?.label).toBe('s79')
  })
})
