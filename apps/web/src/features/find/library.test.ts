import { byPosition, validateLibrary } from '@tl/core'
import { describe, expect, test } from 'vitest'
import type { LibraryDB } from '../../data/db'
import { removeFromLibrary } from '../../data/remove'
import { album, ctx, fakeSource, freshDb, playlist } from '../../data/test-helpers'
import { addToTable, applyScan, classify, fromSearch, readSaved, takeBack } from './library'

const T = 1_780_000_000_000

async function table(db: LibraryDB) {
  return (await db.records.filter((r) => r.shelf_id === null && r.status !== 'removed').toArray())
    .sort(byPosition)
    .map((r) => r.id)
}

async function recordsById(db: LibraryDB) {
  return new Map((await db.records.toArray()).map((r) => [r.id, r]))
}

describe('Saved on Spotify', () => {
  test('a scan reads everything with progress but brings nothing in by itself', async () => {
    const db = freshDb()
    const { source } = fakeSource([album('a2', 2), album('a1', 1)], [playlist('p1')])
    const progress: string[] = []
    const scan = await readSaved(source, (p) => progress.push(`${p.phase} ${p.seen}/${p.total}`))
    expect(progress).toEqual(['albums 2/2', 'playlists 1/1'])
    expect(await applyScan(db, scan, ctx(T))).toBe(0)
    expect(await db.records.count()).toBe(0)
    expect(await db.rooms.count()).toBe(1)
  })

  test('only the picked items land on the table; the others stay "new"', async () => {
    const db = freshDb()
    const { source } = fakeSource([album('a2', 2), album('a1', 1)], [playlist('p1')])
    const scan = await readSaved(source)
    expect(await applyScan(db, scan, ctx(T), new Set(['spotify:album:a1', 'spotify:playlist:p1']))).toBe(2)
    expect(await table(db)).toEqual(['spotify:album:a1', 'spotify:playlist:p1'])

    const { albums, mixtapes } = classify(scan, await recordsById(db), T)
    expect(albums.map((i) => [i.src.id, i.state, i.year])).toEqual([
      ['spotify:album:a2', 'new', '1999'],
      ['spotify:album:a1', 'in-library', '1999'],
    ])
    expect(mixtapes.map((i) => i.state)).toEqual(['in-library'])
  })

  test('removed records are classed as removed until saved again in Spotify', async () => {
    const db = freshDb()
    const { source } = fakeSource([album('a1', 1)], [])
    const scan = await readSaved(source)
    await applyScan(db, scan, ctx(T), new Set(['spotify:album:a1']))
    await removeFromLibrary(db, 'spotify:album:a1', ctx(T + 1))
    expect(classify(scan, await recordsById(db), T).albums[0]?.state).toBe('removed')

    // Saved again in Spotify after the removal: offered as new.
    const resaved = await readSaved(
      fakeSource(
        [album('a1', 1, {})].map((a) => ({ ...a, added_at: new Date(T + 5).toISOString() })),
        [],
      ).source,
    )
    expect(classify(resaved, await recordsById(db), T).albums[0]?.state).toBe('new')
  })
})

describe('Search Spotify → table', () => {
  test('a search result goes to the front of the table with a Spotify link', async () => {
    const db = freshDb()
    const { source } = fakeSource([album('a1', 1)], [])
    await applyScan(db, await readSaved(source), ctx(T), new Set(['spotify:album:a1']))

    const hit = album('s1', 1).album
    const out = await addToTable(db, fromSearch(hit, T + 1), ctx(T + 1))
    expect(out.how).toBe('created')
    expect(out.record).toMatchObject({
      id: 'spotify:album:s1',
      kind: 'album',
      shelf_id: null,
      status: 'saved',
    })
    expect(await table(db)).toEqual(['spotify:album:s1', 'spotify:album:a1'])
    expect(await db.record_links.get(['spotify:album:s1', 'spotify']).then(Boolean)).toBe(true)

    // Adding again changes nothing.
    expect((await addToTable(db, fromSearch(hit, T + 2), ctx(T + 2))).how).toBe('already')
    expect(await table(db)).toHaveLength(2)
  })

  test('a removed record found by search is restored, not duplicated', async () => {
    const db = freshDb()
    const hit = album('s1', 1).album
    await addToTable(db, fromSearch(hit, T), ctx(T))
    await removeFromLibrary(db, 'spotify:album:s1', ctx(T + 1))
    const out = await addToTable(db, fromSearch(hit, T + 2), ctx(T + 2))
    expect(out.how).toBe('restored')
    expect(await table(db)).toEqual(['spotify:album:s1'])
  })

  test('a playlist result becomes a mixtape', async () => {
    const db = freshDb()
    const out = await addToTable(db, fromSearch(playlist('p9'), T), ctx(T))
    expect(out.record).toMatchObject({ id: 'spotify:playlist:p9', kind: 'mixtape' })
  })

  test('undo takes new arrivals back off the table and logs the deletions', async () => {
    const db = freshDb()
    await addToTable(db, fromSearch(album('s1', 1).album, T), ctx(T))
    await addToTable(db, fromSearch(album('s2', 1).album, T), ctx(T))
    const before = await db.outbox.count()
    await takeBack(db, ['spotify:album:s1'], ctx(T + 1))
    expect(await table(db)).toEqual(['spotify:album:s2'])
    expect(await db.record_links.count()).toBe(1)
    expect(await db.outbox.count()).toBe(before + 2)
    expect(
      validateLibrary({
        rooms: await db.rooms.toArray(),
        shelves: [],
        separators: [],
        records: await db.records.toArray(),
        stacks: [],
        stack_items: [],
      }),
    ).toEqual([])
  })
})
