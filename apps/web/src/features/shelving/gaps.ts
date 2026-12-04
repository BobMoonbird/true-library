/**
 * Where a dragged record would land (UX spec §6). Pure functions so the feel can be unit-tested
 * without a browser: the drag engine measures the DOM and hands the rectangles in.
 */

export interface Rect {
  left: number
  right: number
  top: number
  bottom: number
}

/** A gap before record `index` (or after the last one when index = count). */
export interface Gap {
  index: number
  x: number
  top: number
  height: number
}

/** The mark only moves to a new gap once that gap is at least this much closer (no flicker). */
export const DEAD_ZONE_PX = 14

/**
 * Gaps between the other records (the dragged one is already left out): before each record and
 * after the last one. With no records, one gap at the start of the zone.
 */
export function gapsFor(records: readonly Rect[], zone: Rect): Gap[] {
  if (!records.length)
    return [
      { index: 0, x: zone.left + 14, top: zone.top + 10, height: Math.min(zone.bottom - zone.top - 20, 150) },
    ]
  const gaps: Gap[] = records.map((r, index) => ({
    index,
    x: r.left - 4,
    top: r.top,
    height: r.bottom - r.top,
  }))
  const last = records[records.length - 1] as Rect
  gaps.push({ index: records.length, x: last.right + 3, top: last.top, height: last.bottom - last.top })
  return gaps
}

/**
 * The gap nearest the pointer on the x axis. In a grid (`rows`), the nearest row comes first.
 * Keeps `previous` unless the new gap is at least DEAD_ZONE_PX closer.
 */
export function pickGap(
  gaps: readonly Gap[],
  x: number,
  y: number,
  previous: number | null,
  rows = false,
): Gap | null {
  if (!gaps.length) return null
  let candidates = gaps
  if (rows) {
    const mid = (g: Gap) => g.top + g.height / 2
    let row = mid(gaps[0] as Gap)
    for (const g of gaps) if (Math.abs(mid(g) - y) < Math.abs(row - y)) row = mid(g)
    candidates = gaps.filter((g) => Math.abs(mid(g) - row) < 4)
  }
  let best = candidates[0] as Gap
  for (const g of candidates) if (Math.abs(g.x - x) < Math.abs(best.x - x)) best = g
  if (previous !== null && previous !== best.index) {
    const prev = gaps.find((g) => g.index === previous)
    if (prev && Math.abs(prev.x - x) - Math.abs(best.x - x) < DEAD_ZONE_PX) return prev
  }
  return best
}

/** The floating label for a gap: "after Blue · before Getz/Gilberto", "first on Late Night", … */
export function gapLabel(names: readonly string[], index: number, place: string): string {
  const before = names[index - 1]
  const after = names[index]
  if (!before && !after) return `first ${place}`
  if (!before) return `first ${place}, before ${after}`
  if (!after) return `after ${before}, at the end`
  return `after ${before} · before ${after}`
}

/** The Place sheet's line under the slot picker (UX spec §5). */
export function slotLine(names: readonly string[], index: number): string {
  const before = names[index - 1]
  const after = names[index]
  if (!before && !after) return 'First on the shelf'
  if (!before) return `First on the shelf, before ${after}`
  if (!after) return `After ${before}, at the end`
  return `After ${before}, before ${after}`
}

/**
 * Edge scroll speed (−1…1) when `pos` is within `zone` px of an edge of [lo, hi]; 0 elsewhere.
 * Faster the closer it gets.
 */
export function edgeSpeed(pos: number, lo: number, hi: number, zone: number): number {
  if (pos < lo + zone) return -(1 - Math.max(0, pos - lo) / zone)
  if (pos > hi - zone) return 1 - Math.max(0, hi - pos) / zone
  return 0
}
