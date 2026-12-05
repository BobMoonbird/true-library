import { mix, parseHex, type Rgb } from './color'

/**
 * Golden-hour room light (#50): the room follows the local clock. Cool daylight at noon, warm low
 * sun in the late afternoon, a desk-lamp pool at night. Pure and deterministic: `lightAt(hour)`.
 *
 * There is no location, so the sun keeps a fixed, middle-of-the-year day: first light around
 * 6:00, golden hour from about 17:00, lamps on after 20:00. (Real sunrise and sunset would need
 * the user's location; ask Boris before adding that.)
 */
export type Phase = 'dawn' | 'day' | 'golden' | 'night'

export interface Light {
  phase: Phase
  /** Even wash over the wall. */
  wash: Rgb
  washAlpha: number
  /** Sunlight patch: colour, strength 0–1 and where it falls across the wall (0–100 %). */
  sun: Rgb
  sunAlpha: number
  sunX: number
  /** Desk lamp: warm pool, 0–1. */
  lamp: number
  /** How far shadows fall sideways, px (sun on the left → shadows to the right). */
  shadowX: number
  /** Shadow darkness 0–1 (soft at night, crisp in low sun). */
  shadowAlpha: number
}

interface Key {
  h: number
  phase: Phase
  wash: string
  washAlpha: number
  sun: string
  sunAlpha: number
  sunX: number
  lamp: number
  shadowAlpha: number
}

// Keyframes over a 24 h loop; values in between are blended.
const KEYS: Key[] = [
  {
    h: 0,
    phase: 'night',
    wash: '#101538',
    washAlpha: 0.32,
    sun: '#000000',
    sunAlpha: 0,
    sunX: 50,
    lamp: 1,
    shadowAlpha: 0.7,
  },
  {
    h: 5,
    phase: 'night',
    wash: '#101538',
    washAlpha: 0.3,
    sun: '#000000',
    sunAlpha: 0,
    sunX: 10,
    lamp: 0.8,
    shadowAlpha: 0.7,
  },
  {
    h: 7,
    phase: 'dawn',
    wash: '#FFC4A3',
    washAlpha: 0.14,
    sun: '#FFD9B8',
    sunAlpha: 0.35,
    sunX: 14,
    lamp: 0.15,
    shadowAlpha: 0.5,
  },
  {
    h: 10,
    phase: 'day',
    wash: '#E6EEFF',
    washAlpha: 0.08,
    sun: '#FFFFFF',
    sunAlpha: 0.3,
    sunX: 34,
    lamp: 0,
    shadowAlpha: 0.55,
  },
  {
    h: 13,
    phase: 'day',
    wash: '#EEF3FF',
    washAlpha: 0.06,
    sun: '#FFFFFF',
    sunAlpha: 0.32,
    sunX: 50,
    lamp: 0,
    shadowAlpha: 0.6,
  },
  {
    h: 16,
    phase: 'day',
    wash: '#FFF1DC',
    washAlpha: 0.08,
    sun: '#FFF0D0',
    sunAlpha: 0.35,
    sunX: 66,
    lamp: 0,
    shadowAlpha: 0.6,
  },
  {
    h: 17.5,
    phase: 'golden',
    wash: '#FFAE5C',
    washAlpha: 0.2,
    sun: '#FFC069',
    sunAlpha: 0.55,
    sunX: 80,
    lamp: 0.1,
    shadowAlpha: 0.65,
  },
  {
    h: 19.5,
    phase: 'golden',
    wash: '#F07A55',
    washAlpha: 0.2,
    sun: '#FF9A5C',
    sunAlpha: 0.35,
    sunX: 92,
    lamp: 0.45,
    shadowAlpha: 0.65,
  },
  {
    h: 21,
    phase: 'night',
    wash: '#1A1C45',
    washAlpha: 0.28,
    sun: '#000000',
    sunAlpha: 0,
    sunX: 96,
    lamp: 0.95,
    shadowAlpha: 0.7,
  },
]

const hex = (s: string) => parseHex(s) as Rgb

/** Light at a local hour (0–24, fractions allowed). */
export function lightAt(hour: number): Light {
  const h = ((hour % 24) + 24) % 24
  const i = KEYS.findLastIndex((k) => k.h <= h)
  const a = KEYS[i] as Key
  const b = KEYS[(i + 1) % KEYS.length] as Key
  const span = (b.h <= a.h ? b.h + 24 : b.h) - a.h
  const t = span ? (h - a.h) / span : 0
  const n = (x: number, y: number) => x + (y - x) * t
  // A sun that has set fades without sliding back across the wall.
  const sunX = a.sunAlpha === 0 ? b.sunX : b.sunAlpha === 0 ? a.sunX : n(a.sunX, b.sunX)
  const sunAlpha = n(a.sunAlpha, b.sunAlpha)
  const sun = a.sunAlpha === 0 ? hex(b.sun) : b.sunAlpha === 0 ? hex(a.sun) : mix(hex(a.sun), hex(b.sun), t)
  const lamp = n(a.lamp, b.lamp)
  return {
    phase: t < 0.5 ? a.phase : b.phase,
    wash: mix(hex(a.wash), hex(b.wash), t),
    washAlpha: n(a.washAlpha, b.washAlpha),
    sun,
    sunAlpha,
    sunX,
    lamp,
    // Low sun throws long shadows away from it; at night the lamp (top right) throws them left.
    shadowX: Math.round(((50 - sunX) / 50) * 16 * sunAlpha * 2 + -6 * lamp * (1 - sunAlpha)),
    shadowAlpha: n(a.shadowAlpha, b.shadowAlpha),
  }
}

/** Representative hour for each phase (dev preview `?light=golden`, the design board). */
export const PHASE_HOURS: Record<Phase, number> = { dawn: 7.5, day: 13, golden: 18, night: 23 }

/** Local hour of a date, with minutes. */
export function hourOf(d: Date): number {
  return d.getHours() + d.getMinutes() / 60
}

/** Warm incandescent lamp colour. */
export const LAMP: Rgb = [255, 182, 107]

/** Strongest the layers ever get, before the contrast rule turns them down. */
export const MAX = { lamp: 0.38, ambient: 0.2, ambientPaused: 0.1 } as const

/** The wallpaper's base colour, from its `background-color:` declaration. */
export function wallColor(css: string): Rgb {
  const m = /background-color:\s*(#[0-9a-f]{3,6})/i.exec(css)
  return (m?.[1] && parseHex(m[1])) || [128, 128, 128]
}
