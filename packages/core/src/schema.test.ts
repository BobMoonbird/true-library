import { describe, expect, test } from 'vitest'
import { changeFor } from './changes'
import { recordIdFromUri } from './ids'
import { LibraryRecord, type Room, rowId, tableSchemas } from './schema'
import { record, smallLibrary, T0 } from './test/fixtures'

describe('schema v1', () => {
  test('fixtures are valid rows', () => {
    const lib = smallLibrary()
    for (const r of lib.records) expect(tableSchemas.record.parse(r)).toEqual(r)
    for (const s of lib.shelves) expect(tableSchemas.shelf.parse(s)).toEqual(s)
    for (const r of lib.rooms) expect(tableSchemas.room.parse(r)).toEqual(r)
  })

  test('a room from before the Style shelf settings parses with defaults', () => {
    const {
      layout: _l,
      shelf_frame: _f,
      shelf_edge: _e,
      show_record_names: _n,
      ...old
    } = smallLibrary().rooms[0] as Room
    expect(tableSchemas.room.parse(old)).toMatchObject({
      layout: 'covers',
      shelf_frame: 'cabinet',
      shelf_edge: 'standard',
      show_record_names: true,
    })
    expect(tableSchemas.room.safeParse({ ...old, wood: 'bamboo' }).success).toBe(false)
  })

  test('rejects bad rows', () => {
    expect(LibraryRecord.safeParse(record('x', null, 'a0', { kind: 'cd' as never })).success).toBe(false)
    expect(LibraryRecord.safeParse(record('x', null, '')).success).toBe(false)
    expect(LibraryRecord.safeParse(record('x', null, 'a0', { updated_at: 1.5 })).success).toBe(false)
    expect(LibraryRecord.safeParse(record('x', null, 'a0', { cover_url: 'not a url' })).success).toBe(false)
  })

  test('row ids, including composite keys', () => {
    expect(rowId('record', { id: 'r1' })).toBe('r1')
    expect(rowId('record_link', { record_id: 'r1', service: 'spotify' })).toBe('r1|spotify')
    expect(rowId('catalog_record', { upc: '123' })).toBe('123')
  })

  test('imported records get deterministic ids from their URI', () => {
    expect(recordIdFromUri('spotify:album:4aawyAB9vmqN3uQ7FjRGTy')).toBe(
      'spotify:album:4aawyAB9vmqN3uQ7FjRGTy',
    )
    expect(() => recordIdFromUri('spotify:track:abc')).toThrow()
  })
})

describe('changeFor', () => {
  const ctx = { user_id: 'u1', device_id: 'dev_a', now: T0 + 9 }

  test('a new row records every field except updated_at', () => {
    const r = record('r1', null, 'a0')
    const c = changeFor('record', null, r, ctx)
    expect(c?.row_id).toBe('r1')
    expect(c?.rev).toBe(0)
    expect(c?.updated_at).toBe(T0)
    expect(Object.keys(JSON.parse(c?.fields_json ?? '{}'))).not.toContain('updated_at')
  })

  test('an edit records only the changed fields', () => {
    const before = record('r1', null, 'a0')
    const after = { ...before, shelf_id: 'A', position: 'a1', updated_at: T0 + 1 }
    const c = changeFor('record', before, after, ctx)
    expect(JSON.parse(c?.fields_json ?? '{}')).toEqual({ shelf_id: 'A', position: 'a1' })
    expect(c?.updated_at).toBe(T0 + 1)
  })

  test('no change, no entry', () => {
    const r = record('r1', null, 'a0')
    expect(changeFor('record', r, { ...r, updated_at: T0 + 1 }, ctx)).toBeNull()
  })
})
