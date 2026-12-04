import { describe, expect, test } from 'vitest'
import { dexieAuthStore } from './auth-store'
import { setMeta } from './db'
import { exportFileName, exportLibrary, parseExport, serializeExport } from './export'
import { importLibrary } from './import'
import { album, ctx, fakeSource, freshDb, playlist } from './test-helpers'

const T = 1_780_000_000_000

describe('JSON export', () => {
  test('round-trips through the core schemas', async () => {
    const db = freshDb()
    await importLibrary(db, fakeSource([album('a1', 1), album('a2', 2)], [playlist('p1')]).source, ctx(T))
    const file = serializeExport(await exportLibrary(db, T + 5))
    const back = parseExport(file)
    expect(back.tables.records).toHaveLength(3)
    expect(back.tables.rooms).toHaveLength(1)
    expect(back.exported_at).toBe(T + 5)
  })

  test('never contains tokens, device id or the outbox', async () => {
    const db = freshDb()
    await importLibrary(db, fakeSource([album('a1', 1)], []).source, ctx(T))
    await dexieAuthStore(db).setTokens({
      access_token: 'SECRET-A',
      refresh_token: 'SECRET-R',
      expires_at: 1,
      scope: '',
    })
    await setMeta(db, 'device_id', 'dev_secret')
    const file = serializeExport(await exportLibrary(db, T))
    expect(file).not.toContain('SECRET')
    expect(file).not.toContain('dev_secret')
    expect(file).not.toContain('fields_json')
  })

  test('rejects a file that breaks the library rules', async () => {
    const db = freshDb()
    await importLibrary(db, fakeSource([album('a1', 1)], []).source, ctx(T))
    const e = await exportLibrary(db, T)
    const first = e.tables.records[0]
    if (first) first.shelf_id = 'shelf_missing'
    expect(() => parseExport(JSON.stringify(e))).toThrow(/inconsistent/)
    expect(() => parseExport('{"format":"something-else"}')).toThrow()
  })

  test('file name carries the date', () => {
    expect(exportFileName(Date.UTC(2026, 11, 4))).toBe('true-library-2026-12-04.json')
  })
})
