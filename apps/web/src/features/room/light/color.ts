/**
 * Colour maths for room light (#50) and ambient tint (#57). Pure functions, no DOM.
 *
 * The contrast rule (docs/adr/ADR-005-room-light.md): room light only ever paints the wall and
 * the furniture, never artwork or text surfaces, and everything it lays over the wall together
 * must keep the room's text (--room-ink, down to its faintest 75 % line) at WCAG AA, 4.5:1,
 * against the wall's base colour.
 * `fitLight` enforces that by turning layers down until the rule holds.
 */

export type Rgb = readonly [number, number, number]

/** Contrast the room's text keeps against the lit wall (WCAG 2.2 AA, normal text). */
export const MIN_CONTRAST = 4.5

/** The faintest text on the wall (the room's sub line) is ink at this opacity. */
export const FAINT_INK = 0.75

/** Contrast of the faintest room text on a wall colour. */
export function roomTextContrast(wall: Rgb, ink: Rgb): number {
  return contrast(wall, over(wall, ink, FAINT_INK))
}

export function parseHex(hex: string): Rgb | null {
  const m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(hex.trim())
  if (!m?.[1]) return null
  const h = m[1].length === 3 ? [...m[1]].map((c) => c + c).join('') : m[1]
  const n = Number.parseInt(h, 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

export function toHex([r, g, b]: Rgb): string {
  return `#${[r, g, b]
    .map((v) =>
      Math.round(clamp(v, 0, 255))
        .toString(16)
        .padStart(2, '0'),
    )
    .join('')}`
}

/** CSS colour with alpha, e.g. rgb(255 180 96 / 0.18). */
export function rgba([r, g, b]: Rgb, a: number): string {
  return `rgb(${Math.round(r)} ${Math.round(g)} ${Math.round(b)} / ${round3(clamp(a, 0, 1))})`
}

export function mix(a: Rgb, b: Rgb, t: number): Rgb {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]
}

/** `top` painted over `base` at opacity `alpha`. */
export function over(base: Rgb, top: Rgb, alpha: number): Rgb {
  return mix(base, top, clamp(alpha, 0, 1))
}

export function luminance([r, g, b]: Rgb): number {
  const lin = (v: number) => {
    const c = v / 255
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  }
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b)
}

export function contrast(a: Rgb, b: Rgb): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number]
  return (hi + 0.05) / (lo + 0.05)
}

export function toHsl([r, g, b]: Rgb): [number, number, number] {
  const [R, G, B] = [r / 255, g / 255, b / 255]
  const max = Math.max(R, G, B)
  const min = Math.min(R, G, B)
  const l = (max + min) / 2
  if (max === min) return [0, 0, l]
  const d = max - min
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min)
  const h = max === R ? (G - B) / d + (G < B ? 6 : 0) : max === G ? (B - R) / d + 2 : (R - G) / d + 4
  return [h * 60, s, l]
}

export function fromHsl(h: number, s: number, l: number): Rgb {
  const k = (n: number) => (n + h / 30) % 12
  const a = s * Math.min(l, 1 - l)
  const f = (n: number) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)))
  return [f(0) * 255, f(8) * 255, f(4) * 255]
}

/**
 * The tint a cover gives the room: its most vivid common colour, softened. Near-black and
 * near-white pixels are skipped (borders, type); colours are bucketed by hue and the bucket with
 * the most saturation-weighted pixels wins. Returns null when there's nothing to go on.
 * `pixels` is RGBA bytes, as from canvas getImageData.
 */
export function tintFromPixels(pixels: ArrayLike<number>): Rgb | null {
  const BUCKETS = 12
  const sum = Array.from({ length: BUCKETS }, () => ({ w: 0, r: 0, g: 0, b: 0 }))
  let grey = { w: 0, r: 0, g: 0, b: 0 }
  for (let i = 0; i + 3 < pixels.length; i += 4) {
    const px: Rgb = [pixels[i] as number, pixels[i + 1] as number, pixels[i + 2] as number]
    if ((pixels[i + 3] as number) < 128) continue
    const [h, s, l] = toHsl(px)
    if (l < 0.08 || l > 0.94) continue
    if (s < 0.15) {
      grey = { w: grey.w + 1, r: grey.r + px[0], g: grey.g + px[1], b: grey.b + px[2] }
      continue
    }
    const w = s * (1 - Math.abs(l - 0.5))
    const bucket = sum[Math.floor(h / (360 / BUCKETS)) % BUCKETS] as (typeof sum)[number]
    bucket.w += w
    bucket.r += px[0] * w
    bucket.g += px[1] * w
    bucket.b += px[2] * w
  }
  const best = sum.reduce((a, b) => (b.w > a.w ? b : a))
  if (best.w > 0) return soften([best.r / best.w, best.g / best.w, best.b / best.w])
  if (grey.w > 0) return soften([grey.r / grey.w, grey.g / grey.w, grey.b / grey.w])
  return null
}

/** Light, not paint: mid lightness and gentle saturation, so a tint never shouts. */
export function soften(c: Rgb): Rgb {
  const [h, s, l] = toHsl(c)
  return fromHsl(h, clamp(s, 0, 0.6), clamp(l, 0.42, 0.62))
}

/** Room light layers, each a colour at an opacity, laid over the wall in this order. */
export interface LightLayers {
  /** Even wash of the time of day over the whole wall. */
  wash: { color: Rgb; alpha: number }
  /** Sunlight patch slanting across the wall (its brightest band). */
  sun: { color: Rgb; alpha: number }
  /** Desk-lamp pool (strongest at night). */
  lamp: { color: Rgb; alpha: number }
  /** Ambient pool from the playing record (0 when nothing plays). */
  ambient: { color: Rgb; alpha: number }
}

/** The wall colour where all layers are at their strongest, as text might sit on it. */
export function litWall(wall: Rgb, l: LightLayers): Rgb {
  let c = wall
  for (const layer of [l.wash, l.sun, l.lamp, l.ambient]) c = over(c, layer.color, layer.alpha)
  return c
}

/**
 * Applies the contrast rule: if the lit wall leaves `ink` under MIN_CONTRAST, turn the ambient
 * pool down first, then the lamp, the sun, then the wash, until it passes. The wall itself already passes
 * (wallpapers are designed that way), so turning everything off always ends the search.
 */
export function fitLight(wall: Rgb, ink: Rgb, layers: LightLayers, min = MIN_CONTRAST): LightLayers {
  const out: LightLayers = {
    wash: { ...layers.wash },
    sun: { ...layers.sun },
    lamp: { ...layers.lamp },
    ambient: { ...layers.ambient },
  }
  const score = () => roomTextContrast(litWall(wall, out), ink)
  const ok = () => score() >= min
  for (const key of ['ambient', 'lamp', 'sun', 'wash'] as const) {
    if (ok()) break
    const full = out[key].alpha
    // Only dim a layer that is part of the problem: a warm lamp on a light wall under dark
    // text adds contrast, so turning it off would make things worse.
    const now = score()
    out[key].alpha = 0
    const without = score()
    out[key].alpha = full
    if (without <= now) continue
    let lo = 0
    let hi = full
    for (let i = 0; i < 12; i++) {
      out[key].alpha = (lo + hi) / 2
      if (ok()) lo = out[key].alpha
      else hi = out[key].alpha
    }
    out[key].alpha = Math.floor(lo * 1000) / 1000
  }
  return out
}

function clamp(v: number, lo: number, hi: number) {
  return Math.min(hi, Math.max(lo, v))
}
function round3(v: number) {
  return Math.round(v * 1000) / 1000
}
