/**
 * A stable colour per record for spines and placeholders. Spines show no artwork, so this is
 * decoration only; it never sits on the cover. (Could later come from the cover's dominant colour.)
 */
const SPINES = [
  '#7A3B2E',
  '#2F4858',
  '#556B2F',
  '#8C6A2F',
  '#4A3B5C',
  '#2E5E5A',
  '#9A4E2A',
  '#3B4A6B',
  '#6B2F45',
  '#5C5346',
]

export function spineColor(id: string): string {
  let h = 0
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) | 0
  return SPINES[Math.abs(h) % SPINES.length] as string
}

/** Narrow spines for short albums, wider for long titles; 18–30 px. */
export function spineWidth(title: string): number {
  return 18 + Math.min(12, Math.floor(title.length / 3))
}
