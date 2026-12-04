import { byPosition, moveRecord, newId, validateLibrary } from '@tl/core'
import { describe, expect, test } from 'vitest'
import { type LibraryDB, writeRows } from './db'
import { chooseMode, FULL_SYNC_EVERY_MS, importLibrary } from './import'
import { album, ctx, fakeSource, freshDb, playlist } from './test-helpers'

const T = 1_780_000_000_000

async function tableIds(db: LibraryDB) {
  return (await db.records.filter((r) => r.shelf_id === null).toArray()).sort(byPosition).map((r) => r.id)
}

async function snapshot(db: LibraryDB) {
  return {
    rooms: await db.rooms.toArray(),
    shelves: await db.shelves.toArray(),
    separators: await db.separators.toArray(),
    records: await db.records.toArray(),
    stacks: await db.stacks.toArray(),
    stack_items: await db.stack_items.toArray(),
  }
}

describe('first import', () => {
  test('puts every saved album and playlist on the table, newest album first', async () => {
    const db = freshDb()
    const albums = [album('a3', 3), album('a2', 2), album('a1', 1)] // Spotify: newest first
    const { source } = fakeSource(albums, [playlist('p1'), playlist('p2')])
    const progress: string[] = []
    const res = await importLibrary(db, source, ctx(T), { onProgress: (p) => progress.push(p.phase) })

    expect(res).toEqual({ added: 5, updated: 0, gone: 0, restored: 0 })
    expect(await tableIds(db)).toEqual([
      'spotify:album:a3',
      'spotify:album:a2',
      'spotify:album:a1',
      'spotify:playlist:p1',
      'spotify:playlist:p2',
    ])
    expect(progress).toContain('albums')
    expect(progress.at(-1)).toBe('saving')

    const a3 = await db.records.get('spotify:album:a3')
    expect(a3).toMatchObject({
      kind: 'album',
      title: 'Album a3',
      artist: 'Artist',
      upc: 'upc-a3',
      cover_url: 'https://i.scdn.co/image/a3-640',
      status: 'saved',
      shelf_id: null,
      added_at: Date.UTC(2026, 0, 3),
    })
    expect(await db.records.get('spotify:playlist:p1')).toMatchObject({ kind: 'mixtape', artist: 'Boris' })
    expect(await db.record_links.count()).toBe(5)
    expect(await db.rooms.count()).toBe(1)
    expect(validateLibrary(await snapshot(db))).toEqual([])
  })

  test('select picks which new arrivals land on the table; the rest stay out', async () => {
    const db = freshDb()
    const { source } = fakeSource([album('a2', 2), album('a1', 1)], [playlist('p1')])
    const res = await importLibrary(db, source, ctx(T), {
      mode: 'full',
      select: (s) => s.id === 'spotify:album:a1',
    })
    expect(res.added).toBe(1)
    expect(await tableIds(db)).toEqual(['spotify:album:a1'])
  })

  test('writes one outbox entry per new row (for M2 sync)', async () => {
    const db = freshDb()
    await importLibrary(db, fakeSource([album('a1', 1)], []).source, ctx(T))
    const tables = (await db.outbox.toArray()).map((e) => e.table_name).sort()
    expect(tables).toEqual(['record', 'record_link', 'room'])
  })

  test('an empty Spotify library still creates the room', async () => {
    const db = freshDb()
    expect(await importLibrary(db, fakeSource([], []).source, ctx(T))).toEqual({
      added: 0,
      updated: 0,
      gone: 0,
      restored: 0,
    })
    expect(await db.rooms.count()).toBe(1)
  })
})

describe('resync', () => {
  async function seeded() {
    const db = freshDb()
    await importLibrary(db, fakeSource([album('a2', 2), album('a1', 1)], [playlist('p1')]).source, ctx(T))
    return db
  }

  test('quick mode adds new albums ahead of the table and stops at the first known one', async () => {
    const db = await seeded()
    const older = Array.from({ length: 20 }, (_, i) => album(`old${i}`, 0)) // never read in quick mode
    const { source, stats } = fakeSource(
      [album('a4', 4), album('a3', 3), album('a2', 2), album('a1', 1), ...older],
      [playlist('p1')],
    )
    const res = await importLibrary(db, source, ctx(T + 1), { mode: 'quick' })
    expect(res.added).toBe(2)
    expect(stats.albumPages).toBe(2)
    expect((await tableIds(db)).slice(0, 3)).toEqual([
      'spotify:album:a4',
      'spotify:album:a3',
      'spotify:album:a2',
    ])
  })

  test('shelved records keep their place when metadata changes', async () => {
    const db = await seeded()
    const shelf = {
      id: newId('shelf'),
      room_id: (await db.rooms.toArray())[0]?.id ?? '',
      name: 'Jazz',
      kind: 'shelf' as const,
      position: 'a0',
      locked: false,
      updated_at: T,
    }
    await writeRows(db, 'shelf', [{ before: null, after: shelf }], ctx(T))
    const records = await db.records.toArray()
    const moved = moveRecord(records, 'spotify:album:a1', shelf.id, 0, T + 1)
    await writeRows(
      db,
      'record',
      [{ before: records.find((r) => r.id === moved.id) ?? null, after: moved }],
      ctx(T + 1),
    )

    const res = await importLibrary(
      db,
      fakeSource([album('a2', 2), album('a1', 1, { name: 'Album a1 (Remastered)' })], [playlist('p1')])
        .source,
      ctx(T + 2),
      { mode: 'full' },
    )
    expect(res).toMatchObject({ added: 0, updated: 1 })
    expect(await db.records.get('spotify:album:a1')).toMatchObject({
      title: 'Album a1 (Remastered)',
      shelf_id: shelf.id,
      position: moved.position,
    })
  })

  test('full mode turns albums removed in Spotify into ghosts in place, and restores them', async () => {
    const db = await seeded()
    const before = await db.records.get('spotify:album:a1')
    const res = await importLibrary(db, fakeSource([album('a2', 2)], [playlist('p1')]).source, ctx(T + 1), {
      mode: 'full',
    })
    expect(res.gone).toBe(1)
    expect(await db.records.get('spotify:album:a1')).toMatchObject({
      status: 'gone',
      position: before?.position,
    })

    const back = await importLibrary(
      db,
      fakeSource([album('a2', 2), album('a1', 1)], [playlist('p1')]).source,
      ctx(T + 2),
      {
        mode: 'full',
      },
    )
    expect(back.restored).toBe(1)
    expect(await db.records.get('spotify:album:a1')).toMatchObject({
      status: 'saved',
      position: before?.position,
    })
  })

  test('quick mode never ghosts albums, but does ghost unfollowed playlists', async () => {
    const db = await seeded()
    const res = await importLibrary(db, fakeSource([album('a2', 2)], []).source, ctx(T + 1), {
      mode: 'quick',
    })
    expect(res.gone).toBe(1)
    expect((await db.records.get('spotify:playlist:p1'))?.status).toBe('gone')
    expect((await db.records.get('spotify:album:a1'))?.status).toBe('saved')
  })

  test('nothing changed: nothing written', async () => {
    const db = await seeded()
    const outbox = await db.outbox.count()
    const res = await importLibrary(
      db,
      fakeSource([album('a2', 2), album('a1', 1)], [playlist('p1')]).source,
      ctx(T + 1),
      {
        mode: 'full',
      },
    )
    expect(res).toEqual({ added: 0, updated: 0, gone: 0, restored: 0 })
    expect(await db.outbox.count()).toBe(outbox)
  })

  test('full import on first run and then weekly, quick otherwise', async () => {
    const db = freshDb()
    expect(await chooseMode(db, T)).toBe('full')
    await importLibrary(db, fakeSource([], []).source, ctx(T))
    expect(await chooseMode(db, T + 1000)).toBe('quick')
    expect(await chooseMode(db, T + FULL_SYNC_EVERY_MS)).toBe('full')
  })
})
