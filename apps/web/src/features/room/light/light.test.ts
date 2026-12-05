import { color, wallpapers } from '@tl/ui'
import { describe, expect, it } from 'vitest'
import {
  contrast,
  fitLight,
  litWall,
  MIN_CONTRAST,
  parseHex,
  type Rgb,
  roomTextContrast,
  tintFromPixels,
  toHsl,
} from './color'
import { LAMP, lightAt, MAX, PHASE_HOURS, wallColor } from './model'

const hex = (s: string) => parseHex(s) as Rgb

describe('lightAt', () => {
  it('names the four times of day', () => {
    expect(lightAt(PHASE_HOURS.dawn).phase).toBe('dawn')
    expect(lightAt(PHASE_HOURS.day).phase).toBe('day')
    expect(lightAt(PHASE_HOURS.golden).phase).toBe('golden')
    expect(lightAt(PHASE_HOURS.night).phase).toBe('night')
    expect(lightAt(2).phase).toBe('night')
  })

  it('is warm and low in the evening, cool and high at noon, lamp-lit at night', () => {
    const noon = lightAt(13)
    const golden = lightAt(18)
    const night = lightAt(23)
    expect(golden.wash[0] - golden.wash[2]).toBeGreaterThan(80) // warm: red well above blue
    expect(noon.wash[2]).toBeGreaterThanOrEqual(noon.wash[0]) // cool: blue at least red
    expect(golden.sunX).toBeGreaterThan(noon.sunX) // the sun has moved across
    expect(golden.shadowX).toBeLessThan(0) // sun on the right, shadows fall left
    expect(lightAt(8).shadowX).toBeGreaterThan(0)
    expect(night.sunAlpha).toBe(0)
    expect(night.lamp).toBeGreaterThan(0.9)
    expect(noon.lamp).toBe(0)
  })

  it('changes smoothly across the whole day, midnight included', () => {
    for (let m = 0; m < 24 * 60; m += 5) {
      const a = lightAt(m / 60)
      const b = lightAt((m + 5) / 60)
      expect(Math.abs(a.washAlpha - b.washAlpha)).toBeLessThan(0.03)
      expect(Math.abs(a.lamp - b.lamp)).toBeLessThan(0.1)
      expect(Math.abs(a.sunX * a.sunAlpha - b.sunX * b.sunAlpha)).toBeLessThan(4)
    }
    expect(lightAt(24)).toEqual(lightAt(0))
    expect(lightAt(-1)).toEqual(lightAt(23))
  })
})

describe('tintFromPixels', () => {
  const px = (...cs: Rgb[]) => cs.flatMap(([r, g, b]) => [r, g, b, 255])

  it('picks the vivid colour over greys, black and white', () => {
    const t = tintFromPixels(
      px([0, 0, 0], [255, 255, 255], [128, 128, 128], [200, 40, 40], [190, 50, 45]),
    ) as Rgb
    const [h, s] = toHsl(t)
    expect(h < 20 || h > 340).toBe(true)
    expect(s).toBeGreaterThan(0.3)
  })

  it('softens a neon cover into light, not paint', () => {
    const [, s, l] = toHsl(tintFromPixels(px([0, 255, 0], [0, 255, 0])) as Rgb)
    expect(s).toBeLessThanOrEqual(0.61)
    expect(l).toBeGreaterThanOrEqual(0.41)
    expect(l).toBeLessThanOrEqual(0.63)
  })

  it('falls back to grey for a monochrome cover and null for nothing', () => {
    expect(tintFromPixels(px([90, 90, 90]))).not.toBeNull()
    expect(tintFromPixels(px([0, 0, 0], [255, 255, 255]))).toBeNull()
  })
})

describe('contrast rule: room text stays readable under any light and any tint', () => {
  // Extreme tints a cover could give (after softening they are milder; this is the worst case).
  const tints: Rgb[] = [
    '#FFFFFF',
    '#000000',
    '#FF0000',
    '#00FF00',
    '#0000FF',
    '#FFFF00',
    '#FF00FF',
    '#7A3B2E',
  ].map(hex)

  for (const [id, wp] of Object.entries(wallpapers)) {
    it(`${id}: ≥ ${MIN_CONTRAST}:1 every hour`, () => {
      const wall = wallColor(wp.wall)
      const ink = hex(wp.dark ? color.paper : color['room-ink'])
      expect(roomTextContrast(wall, ink)).toBeGreaterThanOrEqual(MIN_CONTRAST) // the wallpaper itself
      for (let h = 0; h < 24; h += 0.5) {
        const l = lightAt(h)
        for (const tint of tints) {
          const fitted = fitLight(wall, ink, {
            wash: { color: l.wash, alpha: l.washAlpha },
            sun: { color: l.sun, alpha: l.sunAlpha },
            lamp: { color: LAMP, alpha: MAX.lamp * l.lamp },
            ambient: { color: tint, alpha: MAX.ambient },
          })
          expect(roomTextContrast(litWall(wall, fitted), ink)).toBeGreaterThanOrEqual(MIN_CONTRAST)
        }
      }
    })
  }

  it('only turns light down, and leaves it alone when it already passes', () => {
    const wall = hex('#B7BE9E')
    const ink = hex(color['room-ink'])
    const layers = {
      wash: { color: hex('#FFFFFF'), alpha: 0.05 },
      sun: { color: hex('#FFFFFF'), alpha: 0 },
      lamp: { color: LAMP, alpha: 0.1 },
      ambient: { color: hex('#336699'), alpha: 0.1 },
    }
    expect(fitLight(wall, ink, layers)).toEqual(layers)
    const dark = fitLight(wall, ink, { ...layers, ambient: { color: hex('#000000'), alpha: 0.9 } })
    expect(dark.ambient.alpha).toBeLessThan(0.9)
    expect(dark.wash.alpha).toBe(0.05)
  })
})

describe('fitLight keeps layers that help', () => {
  it('does not switch off a lamp that adds contrast', () => {
    const wall = hex('#D6E4E3')
    const ink = hex(color['room-ink'])
    const fitted = fitLight(wall, ink, {
      wash: { color: hex('#101538'), alpha: 0.85 },
      sun: { color: hex('#000000'), alpha: 0 },
      lamp: { color: LAMP, alpha: 0.3 },
      ambient: { color: hex('#000000'), alpha: 0 },
    })
    expect(fitted.lamp.alpha).toBe(0.3)
    expect(fitted.wash.alpha).toBeLessThan(0.85)
    expect(roomTextContrast(litWall(wall, fitted), ink)).toBeGreaterThanOrEqual(MIN_CONTRAST)
  })
})
