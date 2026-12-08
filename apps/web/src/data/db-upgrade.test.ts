import Dexie from 'dexie'
import { afterEach, beforeAll, expect, test } from 'vitest'
import { LEGACY_LAYOUT_KEY, LibraryDB } from './db'

// Unit tests run in node, which has no localStorage: a tiny in-memory one is enough here.
beforeAll(() => {
  if (typeof localStorage !== 'undefined') return
  const store = new Map<string, string>()
  globalThis.localStorage = {
    getItem: (k) => store.get(k) ?? null,
    setItem: (k, v) => void store.set(k, String(v)),
    removeItem: (k) => void store.delete(k),
    clear: () => store.clear(),
    key: (i) => [...store.keys()][i] ?? null,
    get length() {
      return store.size
    },
  }
})

const name = () => `upgrade-${Math.random()}`
const v1Room = {
  id: 'room_1',
  user_id: 'u1',
  name: 'Living room',
  wallpaper: 'kitchen',
  format: 'vinyl',
  wood: 'oak',
  side_b_pause: true,
  updated_at: 1,
}

/** Writes a room the way schema v1 stored it (no shelf view, no shelf builder). */
async function v1Database(dbName: string) {
  const old = new Dexie(dbName)
  old.version(1).stores({ rooms: 'id' })
  await old.table('rooms').put(v1Room)
  old.close()
}

afterEach(() => localStorage.removeItem(LEGACY_LAYOUT_KEY))

test('v3 upgrade carries the old per-browser shelf view onto the room', async () => {
  const dbName = name()
  await v1Database(dbName)
  localStorage.setItem(LEGACY_LAYOUT_KEY, 'bin')
  const db = new LibraryDB(dbName)
  expect(await db.rooms.get('room_1')).toEqual({
    ...v1Room,
    layout: 'bin',
    shelf_frame: 'cabinet',
    shelf_edge: 'standard',
    show_record_names: true,
  })
  db.close()
})

test('v3 upgrade defaults to covers when nothing was chosen', async () => {
  const dbName = name()
  await v1Database(dbName)
  const db = new LibraryDB(dbName)
  expect(await db.rooms.get('room_1')).toMatchObject({ layout: 'covers', shelf_frame: 'cabinet' })
  db.close()
})
