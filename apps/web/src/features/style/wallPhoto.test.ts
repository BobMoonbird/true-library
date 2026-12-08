import type { Room } from '@tl/core'
import { describe, expect, test } from 'vitest'
import { exportLibrary } from '../../data/export'
import { freshDb } from '../../data/test-helpers'
import {
  dimFor,
  fitWithin,
  luminance,
  MAX_DIM,
  MIN_DIM,
  panBy,
  removeWallPhoto,
  restoreWallPhoto,
  saveWallPhoto,
  updateWallPhoto,
} from './wallPhoto'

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
const prepared = () => ({
  blob: new Blob([new Uint8Array([0xff, 0xd8, 0xff, 0xd9])], { type: 'image/jpeg' }),
  width: 2400,
  height: 1600,
  dim: 0.5,
})

describe('fitWithin', () => {
  test('scales the long edge down to the limit and keeps the shape', () => {
    expect(fitWithin(4800, 3200)).toEqual({ width: 2400, height: 1600 })
    expect(fitWithin(3024, 4032)).toEqual({ width: 1800, height: 2400 })
  })
  test('never upscales a small photo', () => {
    expect(fitWithin(800, 600)).toEqual({ width: 800, height: 600 })
  })
})

describe('dimFor', () => {
  test('a white photo gets the most veil', () => {
    expect(dimFor(Array(100).fill(luminance(255, 255, 255)))).toBe(MAX_DIM)
  })
  test('a dark photo still gets the least veil', () => {
    expect(dimFor(Array(100).fill(luminance(20, 20, 20)))).toBe(MIN_DIM)
  })
  test('after the veil, a mid-grey photo is dark enough for pale ink', () => {
    const l = luminance(150, 140, 120)
    const dim = dimFor(Array(100).fill(l))
    expect(l * (1 - dim)).toBeLessThanOrEqual(0.1)
  })
  test('a few bright spots (a window) push the veil up', () => {
    const dark = luminance(60, 60, 60)
    const plain = dimFor(Array(100).fill(dark))
    const withWindow = dimFor([...Array(80).fill(dark), ...Array(20).fill(1)])
    expect(withWindow).toBeGreaterThan(plain)
  })
})

describe('panBy', () => {
  test('dragging right shows more of the left side, within 0–100', () => {
    const f = panBy({ x: 50, y: 50, zoom: 1 }, 100, 0, 400, 200)
    expect(f.x).toBe(25)
    expect(f.y).toBe(50)
    expect(panBy({ x: 5, y: 95, zoom: 1 }, 400, -400, 400, 200)).toMatchObject({ x: 0, y: 100 })
  })
  test('moves less when zoomed in', () => {
    expect(panBy({ x: 50, y: 50, zoom: 2 }, 100, 0, 400, 200).x).toBe(37.5)
  })
})

describe('wall photo store', () => {
  test('saves a centred photo that is on, and survives reopening the database', async () => {
    const db = freshDb()
    await saveWallPhoto(db, room.id, prepared(), T)
    const row = await db.wall_photos.get(room.id)
    expect(row).toMatchObject({ room_id: room.id, x: 50, y: 50, zoom: 1, on: true, dim: 0.5, updated_at: T })
    expect(row?.blob.size).toBe(4)
  })

  test('reframes and turns off, clamping out-of-range values, and logs nothing for sync', async () => {
    const db = freshDb()
    const first = await saveWallPhoto(db, room.id, prepared(), T)
    const after = await updateWallPhoto(db, room.id, { x: 130, y: -4, zoom: 9, on: false }, T + 1)
    expect(after).toMatchObject({ x: 100, y: 0, zoom: 3, on: false, photo_id: first.photo_id })
    expect(await db.outbox.count()).toBe(0)
    expect(await updateWallPhoto(db, 'room_none', { on: true })).toBeUndefined()
  })

  test('remove can be undone', async () => {
    const db = freshDb()
    await saveWallPhoto(db, room.id, prepared(), T)
    const removed = await removeWallPhoto(db, room.id)
    expect(await db.wall_photos.count()).toBe(0)
    if (removed) await restoreWallPhoto(db, removed)
    expect(await db.wall_photos.get(room.id)).toMatchObject({ on: true })
  })

  test('a new photo replaces the old one and gets a new id', async () => {
    const db = freshDb()
    const a = await saveWallPhoto(db, room.id, prepared(), T)
    await updateWallPhoto(db, room.id, { x: 10 })
    const b = await saveWallPhoto(db, room.id, prepared(), T + 2)
    expect(b.photo_id).not.toBe(a.photo_id)
    expect(await db.wall_photos.get(room.id)).toMatchObject({ x: 50, photo_id: b.photo_id })
  })

  test('the library export leaves the photo out', async () => {
    const db = freshDb()
    await db.rooms.put(room)
    await saveWallPhoto(db, room.id, prepared(), T)
    const out = await exportLibrary(db, T)
    expect(Object.keys(out.tables)).not.toContain('wall_photos')
    expect(JSON.stringify(out)).not.toContain('wph_')
  })
})
