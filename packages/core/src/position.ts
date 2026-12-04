import { generateKeyBetween, generateNKeysBetween } from 'fractional-indexing'
import type { PositionKey } from './schema'

/**
 * Fractional indexing: every item in an ordered container (a shelf, the table, a stack) has a
 * string key; to insert between two neighbours we generate a key that sorts between them, so a
 * move rewrites one row instead of renumbering the shelf. Sort with plain `<` (code-unit order).
 */

/** A key strictly between `before` and `after`. Pass null for the start or end of the list. */
export function positionBetween(before: PositionKey | null, after: PositionKey | null): PositionKey {
  return generateKeyBetween(before, after)
}

/** `n` ascending keys between `before` and `after`, spread evenly (for bulk inserts like an import). */
export function positionsBetween(
  before: PositionKey | null,
  after: PositionKey | null,
  n: number,
): PositionKey[] {
  return generateNKeysBetween(before, after, n)
}

export function comparePositions(a: PositionKey, b: PositionKey): number {
  return a < b ? -1 : a > b ? 1 : 0
}

/** Sort items by `position`, ties broken by `id` so every device agrees on the order. */
export function byPosition<T extends { position: PositionKey; id?: string }>(a: T, b: T): number {
  return comparePositions(a.position, b.position) || comparePositions(a.id ?? '', b.id ?? '')
}

/**
 * The key for dropping an item at `index` in an already-sorted list (0 = first, length = last).
 * Pass the list without the item being moved.
 */
export function positionAt(sorted: readonly { position: PositionKey }[], index: number): PositionKey {
  const i = Math.max(0, Math.min(index, sorted.length))
  return positionBetween(sorted[i - 1]?.position ?? null, sorted[i]?.position ?? null)
}

/** Fresh, evenly spaced keys for a whole list, in its current order. Use when keys grow long. */
export function rebalance<T extends { position: PositionKey }>(sorted: readonly T[]): T[] {
  const keys = positionsBetween(null, null, sorted.length)
  return sorted.map((item, i) => ({ ...item, position: keys[i] as PositionKey }))
}
