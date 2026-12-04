import { beforeEach, describe, expect, test } from 'vitest'
import type { LibraryDB } from '../../data/db'
import { freshDb } from '../../data/test-helpers'
import { addToStack, clearStack, restoreStack, stackRecordIds, takeOffStack } from './stack'

let db: LibraryDB
beforeEach(() => {
  db = freshDb()
})

describe('the Stack', () => {
  test('adds at the end, or at an index, and moves a record that is already there', async () => {
    expect(await addToStack('r1', undefined, db)).toBe(0)
    expect(await addToStack('r2', undefined, db)).toBe(1)
    expect(await addToStack('r3', 0, db)).toBe(0)
    expect(await stackRecordIds(db)).toEqual(['r3', 'r1', 'r2'])
    await addToStack('r3', undefined, db)
    expect(await stackRecordIds(db)).toEqual(['r1', 'r2', 'r3'])
    expect(await db.stacks.count()).toBe(1)
    expect(await db.stack_items.count()).toBe(3)
  })

  test('take off and clear write deletions to the outbox; restore brings the order back', async () => {
    for (const id of ['a', 'b', 'c']) await addToStack(id, undefined, db)
    expect(await takeOffStack('b', db)).toBe(true)
    expect(await takeOffStack('b', db)).toBe(false)
    expect(await stackRecordIds(db)).toEqual(['a', 'c'])
    const cleared = await clearStack(db)
    expect(cleared).toEqual(['a', 'c'])
    expect(await stackRecordIds(db)).toEqual([])
    const deletions = (await db.outbox.toArray()).filter((e) => e.fields_json.includes('_deleted'))
    expect(deletions).toHaveLength(3)
    await restoreStack(cleared, db)
    expect(await stackRecordIds(db)).toEqual(['a', 'c'])
  })

  test('an empty library has an empty Stack', async () => {
    expect(await stackRecordIds(db)).toEqual([])
    expect(await clearStack(db)).toEqual([])
  })
})
