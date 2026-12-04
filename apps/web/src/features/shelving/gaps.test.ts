import { describe, expect, it } from 'vitest'
import { DEAD_ZONE_PX, edgeSpeed, gapLabel, gapsFor, pickGap, slotLine } from './gaps'

const row = (n: number, w = 100, top = 0) =>
  Array.from({ length: n }, (_, i) => ({ left: i * w, right: i * w + w - 10, top, bottom: top + 100 }))
const zone = { left: 0, right: 1000, top: 0, bottom: 200 }

describe('gaps', () => {
  it('has one gap before each record and one after the last', () => {
    const g = gapsFor(row(3), zone)
    expect(g.map((x) => x.index)).toEqual([0, 1, 2, 3])
    expect(g[3]?.x).toBe(293)
  })

  it('an empty zone has one gap at the start', () => {
    expect(gapsFor([], zone)).toEqual([{ index: 0, x: 14, top: 10, height: 150 }])
  })

  it('picks the nearest gap on the x axis', () => {
    const g = gapsFor(row(3), zone)
    expect(pickGap(g, 190, 50, null)?.index).toBe(2)
    expect(pickGap(g, 0, 50, null)?.index).toBe(0)
    expect(pickGap(g, 900, 50, null)?.index).toBe(3)
  })

  it('keeps the current gap until a new one is clearly closer (dead zone)', () => {
    const g = gapsFor(row(3), zone) // gap x: -4, 96, 196, 293
    // Halfway between 96 and 196 the new gap is barely closer: stay on 1.
    expect(pickGap(g, 150, 50, 1)?.index).toBe(1)
    // Well past the middle: move.
    expect(pickGap(g, 146 + DEAD_ZONE_PX, 50, 1)?.index).toBe(2)
  })

  it('in a grid, picks the nearest row first', () => {
    const grid = [...row(3, 100, 0), ...row(2, 100, 200)]
    const g = gapsFor(grid, { left: 0, right: 400, top: 0, bottom: 400 })
    expect(pickGap(g, 10, 260, null, true)?.index).toBe(3)
    expect(pickGap(g, 10, 30, null, true)?.index).toBe(0)
  })

  it('labels the drop', () => {
    const names = ['Blue', 'Getz/Gilberto']
    expect(gapLabel(names, 1, 'on Late Night')).toBe('after Blue · before Getz/Gilberto')
    expect(gapLabel(names, 0, 'on Late Night')).toBe('first on Late Night, before Blue')
    expect(gapLabel(names, 2, 'on Late Night')).toBe('after Getz/Gilberto, at the end')
    expect(gapLabel([], 0, 'on Late Night')).toBe('first on Late Night')
    expect(slotLine(names, 1)).toBe('After Blue, before Getz/Gilberto')
    expect(slotLine([], 0)).toBe('First on the shelf')
  })

  it('edge scroll is faster near the edge and zero in the middle', () => {
    expect(edgeSpeed(500, 0, 1000, 44)).toBe(0)
    expect(edgeSpeed(0, 0, 1000, 44)).toBe(-1)
    expect(edgeSpeed(1000, 0, 1000, 44)).toBe(1)
    expect(edgeSpeed(22, 0, 1000, 44)).toBeCloseTo(-0.5)
  })
})
