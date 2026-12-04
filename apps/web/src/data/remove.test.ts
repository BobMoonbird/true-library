import { byPosition } from '@tl/core'
import { describe, expect, test } from 'vitest'
import { type LibraryDB, writeRows } from './db'
import { importLibrary } from './import'
import { removeFromLibrary, restoreToLibrary } from './remove'
import { album, ctx, fakeSource, freshDb, playlist } from './test-helpers'

const T = 1_780_000_000_000
const tableIds = async (db: LibraryDB) =>
  (await db.records.filter((r) => r.shelf_id === null && r.status !== 'removed').toArray())
    .sort(byPosition)
    .map((r) => r.id)

async function seeded() {
  const db = freshDb()
  await importLibrary(db, fakeSource([album('a2', 2), album('a1', 1)], [playlist('p1')]).source, ctx(T))
  return db
}

describe('remove a record from the library', () => {
  test('hides it, drops it from stacks and logs both for sync', async () => {
    const db = await seeded()
    const stackItem = {
      id: 'si_1',
      stack_id: 'st',
      position: 'a0',
      kind: 'record' as const,
      ref: 'spotify:album:a1',
      updated_at: T,
    }
    await writeRows(db, 'stack_item', [{ before: null, after: stackItem }], ctx(T))
    await removeFromLibrary(db, 'spotify:album:a1', ctx(T + 1))

    expect(await tableIds(db)).toEqual(['spotify:album:a2', 'spotify:playlist:p1'])
    expect((await db.records.get('spotify:album:a1'))?.status).toBe('removed')
    expect(await db.stack_items.count()).toBe(0)
    const last = (await db.outbox.toArray()).slice(-2).map((e) => [e.table_name, e.fields_json])
    expect(last[0]?.[0]).toBe('record')
    expect(last[1]).toEqual(['stack_item', '{"_deleted":true}'])
  })

  test('the next imports do not bring it back while it is still saved in Spotify', async () => {
    const db = await seeded()
    await removeFromLibrary(db, 'spotify:album:a1', ctx(T + 1))
    await removeFromLibrary(db, 'spotify:playlist:p1', ctx(T + 1))
    const src = () => fakeSource([album('a2', 2), album('a1', 1)], [playlist('p1')]).source
    expect(await importLibrary(db, src(), ctx(T + 2), { mode: 'full' })).toEqual({
      added: 0,
      updated: 0,
      gone: 0,
      restored: 0,
    })
    expect(await importLibrary(db, src(), ctx(T + 3), { mode: 'quick' })).toMatchObject({ added: 0 })
    expect(await tableIds(db)).toEqual(['spotify:album:a2'])
  })

  test('saving the album again in Spotify after removing it brings it back as a new arrival', async () => {
    const db = await seeded()
    await removeFromLibrary(db, 'spotify:album:a1', ctx(Date.UTC(2026, 0, 5)))
    const resaved = album('a1', 10) // saved again on Jan 10, after the removal
    const res = await importLibrary(
      db,
      fakeSource([resaved, album('a2', 2)], [playlist('p1')]).source,
      ctx(T + 2),
      {
        mode: 'quick',
      },
    )
    expect(res.added).toBe(1)
    expect((await tableIds(db))[0]).toBe('spotify:album:a1')
    expect((await db.records.get('spotify:album:a1'))?.status).toBe('saved')
  })

  test('restore puts it back at the front of the table', async () => {
    const db = await seeded()
    await removeFromLibrary(db, 'spotify:album:a1', ctx(T + 1))
    await restoreToLibrary(db, 'spotify:album:a1', ctx(T + 2))
    expect((await tableIds(db))[0]).toBe('spotify:album:a1')
  })
})
