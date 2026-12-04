import { describe, expect, test } from 'vitest'
import { byPosition, positionAt, positionBetween, positionsBetween, rebalance } from './position'
import { PositionKey } from './schema'

function rng(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) % 2 ** 32
    return seed / 2 ** 32
  }
}

describe('fractional positions', () => {
  test('a key between two keys sorts between them', () => {
    const a = positionBetween(null, null)
    const c = positionBetween(a, null)
    const b = positionBetween(a, c)
    expect(a < b && b < c).toBe(true)
  })

  test('keys always match the schema', () => {
    for (const k of positionsBetween(null, null, 50)) expect(PositionKey.safeParse(k).success).toBe(true)
  })

  test('order holds after 2,000 random inserts and moves', () => {
    const random = rng(42)
    let list: { id: string; position: string }[] = []
    for (let n = 0; n < 2000; n++) {
      const sorted = [...list].sort(byPosition)
      if (sorted.length > 3 && random() < 0.3) {
        // move a random item to a random index
        const victim = sorted.splice(Math.floor(random() * sorted.length), 1)[0]
        if (!victim) continue
        const idx = Math.floor(random() * (sorted.length + 1))
        const moved = { ...victim, position: positionAt(sorted, idx) }
        sorted.splice(idx, 0, moved)
        list = sorted
      } else {
        const idx = Math.floor(random() * (sorted.length + 1))
        sorted.splice(idx, 0, { id: `i${n}`, position: positionAt(sorted, idx) })
        list = sorted
      }
      // the array order we built by splicing must equal the order the keys give
      expect([...list].sort(byPosition).map((x) => x.id)).toEqual(list.map((x) => x.id))
    }
    expect(new Set(list.map((x) => x.position)).size).toBe(list.length)
  })

  test('positionAt clamps out-of-range indexes', () => {
    const list = rebalance([{ position: 'a0' }, { position: 'a1' }])
    expect(positionAt(list, -5) < (list[0]?.position ?? '')).toBe(true)
    expect(positionAt(list, 99) > (list[1]?.position ?? '')).toBe(true)
  })

  test('rebalance keeps order and shortens keys', () => {
    let list: { id: string; position: string }[] = [{ id: 'x', position: positionBetween(null, null) }]
    // always insert at the front: keys grow
    for (let i = 0; i < 200; i++) list = [{ id: `f${i}`, position: positionAt(list, 0) }, ...list]
    const fresh = rebalance(list)
    expect(fresh.map((x) => x.id)).toEqual(list.map((x) => x.id))
    expect([...fresh].sort(byPosition).map((x) => x.id)).toEqual(list.map((x) => x.id))
    expect(Math.max(...fresh.map((x) => x.position.length))).toBeLessThanOrEqual(
      Math.max(...list.map((x) => x.position.length)),
    )
  })
})
