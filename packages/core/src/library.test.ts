import { describe, expect, test } from 'vitest'
import {
  flattenStack,
  type LibrarySnapshot,
  moveRecord,
  recordsIn,
  removeRecord,
  returnShelfToTable,
  validateLibrary,
  wouldCreateCycle,
} from './library'
import { item, record, shelf, smallLibrary, stack, T0 } from './test/fixtures'

function apply(lib: LibrarySnapshot, changed: { id: string }[]): LibrarySnapshot {
  const byId = new Map(changed.map((c) => [c.id, c]))
  return { ...lib, records: lib.records.map((r) => (byId.get(r.id) as typeof r) ?? r) }
}

describe('one album, one place', () => {
  test('moving a record from the table to a shelf puts it on that shelf only', () => {
    const lib = smallLibrary()
    const moved = moveRecord(lib.records, 't1', 'B', 0, T0 + 1)
    const next = apply(lib, [moved])
    expect(recordsIn(next.records, 'B').map((r) => r.id)).toEqual(['t1'])
    expect(recordsIn(next.records, null).map((r) => r.id)).toEqual(['t2'])
    expect(next.records.filter((r) => r.id === 't1')).toHaveLength(1)
    expect(moved.updated_at).toBe(T0 + 1)
    expect(validateLibrary(next)).toEqual([])
  })

  test('reordering within a shelf lands the record at the requested index', () => {
    const lib = smallLibrary()
    const next = apply(lib, [moveRecord(lib.records, 'r3', 'A', 0, T0 + 1)])
    expect(recordsIn(next.records, 'A').map((r) => r.id)).toEqual(['r3', 'r1', 'r2'])
    const next2 = apply(next, [moveRecord(next.records, 'r3', 'A', 2, T0 + 2)])
    expect(recordsIn(next2.records, 'A').map((r) => r.id)).toEqual(['r1', 'r2', 'r3'])
  })

  test('many random moves never break the library', () => {
    let lib = smallLibrary()
    const places = [null, 'A', 'B']
    for (let i = 0; i < 300; i++) {
      const r = lib.records[i % lib.records.length]
      if (!r) continue
      const place = places[(i * 7) % 3] ?? null
      lib = apply(lib, [moveRecord(lib.records, r.id, place, (i * 13) % 5, T0 + i)])
      expect(validateLibrary(lib)).toEqual([])
    }
    expect(lib.records).toHaveLength(5)
  })

  test('moving an unknown record throws', () => {
    expect(() => moveRecord(smallLibrary().records, 'nope', 'A', 0, T0)).toThrow()
  })

  test('deleting a shelf returns its records to the end of the table, in shelf order', () => {
    const lib = smallLibrary()
    const back = returnShelfToTable(lib.records, 'A', T0 + 5)
    const next = apply({ ...lib, shelves: lib.shelves.filter((s) => s.id !== 'A') }, back)
    expect(recordsIn(next.records, null).map((r) => r.id)).toEqual(['t1', 't2', 'r1', 'r2', 'r3'])
    expect(validateLibrary(next)).toEqual([])
  })
})

describe('validateLibrary', () => {
  test('reports records on a shelf that does not exist', () => {
    const lib = smallLibrary()
    const v = validateLibrary({ ...lib, shelves: lib.shelves.filter((s) => s.id !== 'A') })
    expect(v.filter((x) => x.code === 'record-on-missing-shelf')).toHaveLength(3)
  })

  test('reports duplicate ids and positions', () => {
    const lib = smallLibrary()
    const v = validateLibrary({
      ...lib,
      records: [...lib.records, record('r1', 'B', 'a0'), record('x', 'B', 'a0')],
    })
    expect(v.map((x) => x.code)).toContain('duplicate-record-id')
    expect(v.map((x) => x.code)).toContain('duplicate-position')
  })

  test('reports shelves in missing rooms and separators on missing shelves', () => {
    const lib = smallLibrary()
    const v = validateLibrary({
      ...lib,
      shelves: [...lib.shelves, shelf('C', 'a5', { room_id: 'ghost' })],
      separators: [
        { id: 'sep', shelf_id: 'ghost', label: '1990s', kind: 'era', position: 'a0', updated_at: T0 },
      ],
    })
    expect(v.map((x) => x.code).sort()).toEqual(['separator-on-missing-shelf', 'shelf-in-missing-room'])
  })

  test('reports dangling stack items and cycles', () => {
    const lib = smallLibrary()
    const v = validateLibrary({
      ...lib,
      stacks: [stack('s1'), stack('s2')],
      stack_items: [
        item('i1', 's1', 'a0', 'stack', 's2'),
        item('i2', 's2', 'a0', 'stack', 's1'),
        item('i3', 's1', 'a1', 'record', 'missing'),
        item('i4', 'nostack', 'a0', 'record', 'r1'),
      ],
    })
    const codes = v.map((x) => x.code)
    expect(codes).toContain('stack-cycle')
    expect(codes).toContain('stack-item-missing-ref')
    expect(codes).toContain('stack-item-in-missing-stack')
  })
})

describe('stacks', () => {
  test('a stack cannot contain itself, directly or through another stack', () => {
    const items = [item('i1', 's2', 'a0', 'stack', 's3')]
    expect(wouldCreateCycle(items, 's1', 's1')).toBe(true)
    expect(wouldCreateCycle(items, 's3', 's2')).toBe(true)
    expect(wouldCreateCycle(items, 's1', 's2')).toBe(false)
  })

  test('flattenStack expands nested stacks in order and skips unknown records', () => {
    const lib = smallLibrary()
    const flat = flattenStack(
      {
        records: lib.records,
        stack_items: [
          item('i1', 's1', 'a0', 'record', 'r1'),
          item('i2', 's1', 'a1', 'stack', 's2'),
          item('i3', 's1', 'a2', 'record', 'gone'),
          item('i4', 's1', 'a3', 'record', 'r1'),
          item('j1', 's2', 'a0', 'record', 't2'),
          item('j2', 's2', 'a1', 'stack', 's1'), // cycle: ignored
        ],
      },
      's1',
    )
    expect(flat).toEqual(['r1', 't2', 'r1'])
  })
})

describe('removeRecord', () => {
  test('takes the record out of every place and stack, keeping a tombstone', () => {
    const lib = smallLibrary()
    const stack_items = [item('i1', 's1', 'a0', 'record', 'r2'), item('i2', 's1', 'a1', 'record', 'r1')]
    const { record: r2, deleteStackItems } = removeRecord({ records: lib.records, stack_items }, 'r2', T0 + 1)
    const next = {
      ...apply(lib, [r2]),
      stack_items: stack_items.filter((i) => !deleteStackItems.includes(i)),
    }
    expect(r2).toMatchObject({ status: 'removed', shelf_id: null, updated_at: T0 + 1 })
    expect(deleteStackItems.map((i) => i.id)).toEqual(['i1'])
    expect(recordsIn(next.records, 'A').map((r) => r.id)).toEqual(['r1', 'r3'])
    expect(recordsIn(next.records, null).map((r) => r.id)).toEqual(['t1', 't2'])
    expect(flattenStack(next, 's1')).toEqual(['r1'])
    expect(validateLibrary(next)).toEqual([])
  })

  test('a stack still pointing at a removed record is reported', () => {
    const lib = smallLibrary()
    const removed = apply(lib, [removeRecord({ records: lib.records, stack_items: [] }, 'r1', T0).record])
    const v = validateLibrary({ ...removed, stack_items: [item('i1', 's1', 'a0', 'record', 'r1')] })
    expect(v.map((x) => x.code)).toEqual(['stack-item-missing-ref'])
  })
})
