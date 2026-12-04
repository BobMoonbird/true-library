import { readFileSync } from 'node:fs'
import { Format, Wallpaper } from '@tl/core'
import { describe, expect, test } from 'vitest'
import { buildTokensCss } from './css'
import { color, formatSize, wallpapers } from './tokens'

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = Number.parseInt(hex.slice(i, i + 2), 16) / 255
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  }) as [number, number, number]
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number]
  return (hi + 0.05) / (lo + 0.05)
}

describe('tokens', () => {
  test('committed tokens.css is up to date (run `pnpm --filter @tl/ui gen:css`)', () => {
    const committed = readFileSync(new URL('./tokens.css', import.meta.url), 'utf8')
    expect(committed).toBe(buildTokensCss())
  })

  test('every wallpaper and format in the schema has a style', () => {
    expect(Object.keys(wallpapers).sort()).toEqual([...Wallpaper.options].sort())
    expect(Object.keys(formatSize).sort()).toEqual([...Format.options].sort())
  })

  test('body text colours are readable on paper and card (WCAG AA)', () => {
    for (const bg of [color.paper, color.card]) {
      expect(contrast(color.ink, bg)).toBeGreaterThanOrEqual(4.5)
      expect(contrast(color['ink-2'], bg)).toBeGreaterThanOrEqual(4.5)
    }
    // ink-3 is for secondary mono details only; large-text level
    expect(contrast(color['ink-3'], color.paper)).toBeGreaterThanOrEqual(3)
  })
})
