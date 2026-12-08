import type { Room } from '@tl/core'
import { describe, expect, test } from 'vitest'
import { freshDb } from '../../data/test-helpers'
import { updateRoomStyle } from './updateRoom'

const T = 1_780_000_000_000
const room: Room = {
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
  updated_at: T,
}

async function seeded() {
  const db = freshDb()
  await db.rooms.put(room)
  return db
}

describe('updateRoomStyle', () => {
  test('stores the change and logs it for sync', async () => {
    const db = await seeded()
    const after = await updateRoomStyle(db, room.id, { wallpaper: 'late_night', wood: 'ash' }, T + 5)
    expect(after).toMatchObject({ wallpaper: 'late_night', wood: 'ash', updated_at: T + 5 })
    expect(await db.rooms.get(room.id)).toEqual(after)
    const log = await db.outbox.toArray()
    expect(log).toHaveLength(1)
    expect(log[0]?.table_name).toBe('room')
    expect(JSON.parse(log[0]?.fields_json ?? '{}')).toMatchObject({ wallpaper: 'late_night', wood: 'ash' })
  })

  test('a patch that changes nothing writes nothing', async () => {
    const db = await seeded()
    const after = await updateRoomStyle(db, room.id, { side_b_pause: true }, T + 5)
    expect(after.updated_at).toBe(T)
    expect(await db.outbox.count()).toBe(0)
  })

  test('an unknown room is an error', async () => {
    const db = await seeded()
    await expect(updateRoomStyle(db, 'nope', { wood: 'oak' })).rejects.toThrow('Unknown room')
  })

  test('shelf view and shelf builder are stored on the room and logged for sync (#58, #55)', async () => {
    const db = await seeded()
    const patch = { layout: 'spines', shelf_frame: 'brass', shelf_edge: 'chunky', wood: 'plywood' } as const
    const after = await updateRoomStyle(db, room.id, patch, T + 9)
    expect(after).toMatchObject(patch)
    expect(JSON.parse((await db.outbox.toArray())[0]?.fields_json ?? '{}')).toMatchObject(patch)
  })
})
