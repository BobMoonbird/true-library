import type { Format, Wallpaper, Wood } from '@tl/core'

/**
 * Design tokens for True Library ("The Listening Room"), taken from prototypes/v2/index.html (final MVP UX), with brass from design/boards/Main.dc.html.
 * src/tokens.css is generated from this file: run `pnpm --filter @tl/ui gen:css` after a change.
 */

export const color = {
  accent: '#E2572B', // needle orange
  'accent-2': '#C9461D',
  brass: '#E3B23C',
  paper: '#F4EEE3',
  'paper-2': '#EAE2D3',
  card: '#FBF8F2',
  ink: '#1E1A16',
  'ink-2': '#5B5248',
  'ink-3': '#8C8276',
  line: '#DDD3C3',
  ok: '#2DB35E', // connected dot
  night: '#141210', // behind the app on dark surfaces
  'room-ink': '#1E1A16', // text on the wallpaper; light on dark walls
} as const

/** Shelf wood: base, highlight, shadow. Walnut is the default. */
export const wood: Record<Wood, { wood: string; 'wood-hi': string; 'wood-lo': string }> = {
  walnut: { wood: '#6B4429', 'wood-hi': '#86593A', 'wood-lo': '#43291A' },
  oak: { wood: '#B4834F', 'wood-hi': '#CB9C68', 'wood-lo': '#8A5E33' },
  ash: { wood: '#D3C09E', 'wood-hi': '#E5D7BC', 'wood-lo': '#B29B77' },
  cherry: { wood: '#8E3F2A', 'wood-hi': '#A9563C', 'wood-lo': '#5E2618' },
  ebonised_oak: { wood: '#2B2624', 'wood-hi': '#433B37', 'wood-lo': '#161311' },
  /** Birch plywood: pale faces, the layered edge is drawn on the shelf lip. */
  plywood: { wood: '#D9BF93', 'wood-hi': '#E8D3AE', 'wood-lo': '#B89A6C' },
  /** Powder-coated steel, a muted green. */
  painted_metal: { wood: '#4E6458', 'wood-hi': '#647B6E', 'wood-lo': '#34453C' },
}

export const font = {
  sans: "'Bricolage Grotesque', system-ui, sans-serif",
  mono: "'JetBrains Mono', ui-monospace, monospace",
  hand: "'Caveat', cursive",
} as const

/** Type scale in px. Mono sizes are for counts, catalogue numbers and small labels. */
export const fontSize = {
  '2xs': '9px',
  xs: '10px',
  sm: '11px',
  md: '12.5px',
  base: '13px',
  lg: '14px',
  xl: '15px',
  '2xl': '18px',
  '3xl': '24px',
  display: '40px',
} as const

export const fontWeight = { regular: 400, medium: 500, semibold: 600, bold: 700, black: 800 } as const

export const letterSpacing = { tight: '-0.03em', snug: '-0.01em', wide: '0.06em', caps: '0.1em' } as const

/** 4px grid. */
export const space = {
  '0': '0',
  '1': '4px',
  '2': '8px',
  '3': '12px',
  '4': '16px',
  '5': '20px',
  '6': '24px',
  '7': '28px',
  '8': '32px',
  '10': '40px',
  '12': '48px',
} as const

export const radius = {
  sleeve: '2px', // album spines and faces: square corners
  sm: '4px',
  md: '6px',
  lg: '10px',
  sheet: '14px', // bottom sheets, cards on mobile
  pill: '999px',
} as const

export const shadow = {
  card: '0 20px 50px -30px rgba(0,0,0,.5)',
  lift: '0 8px 14px -6px rgba(0,0,0,.6)', // a record being pulled out / dragged
  'shelf-inset': 'inset 0 10px 18px -6px rgba(0,0,0,.55)',
  'spine-edge': 'inset -2px 0 0 rgba(0,0,0,.2), inset 1px 0 0 rgba(255,255,255,.18)',
  frame: '0 20px 60px rgba(0,0,0,.6)',
} as const

export const motion = {
  fast: '.18s ease',
  pop: '.32s cubic-bezier(.2,.8,.2,1)', // sheets, sleeve pull-out
  settle: '.45s cubic-bezier(.2,.8,.2,1)',
  needle: '1.2s cubic-bezier(.4,.1,.2,1)', // tonearm swing
  wall: '.4s',
} as const

/** Desktop app chrome (prototypes/desktop.html grid). */
export const layout = {
  'topbar-h': '56px',
  'playerbar-h': '72px',
  'phone-max': '899px', // below this the phone layout applies (UX spec §2)
  'cover-w': '128px', // face-out sleeve in the Covers layout
} as const

/** Overrides below the phone breakpoint. */
export const mobileLayout = { 'topbar-h': '48px', 'cover-w': '104px' } as const

/**
 * Record sizes per format. Format is a theme swap only (never a data change).
 * spine-h = height on the shelf; face = the sleeve seen front-on.
 */
export const formatSize: Record<
  Format,
  Record<'desktop' | 'mobile', { 'spine-h': string; 'face-w': string; 'face-h': string }>
> = {
  vinyl: {
    desktop: { 'spine-h': '150px', 'face-w': '150px', 'face-h': '150px' },
    mobile: { 'spine-h': '122px', 'face-w': '122px', 'face-h': '122px' },
  },
  cd: {
    desktop: { 'spine-h': '108px', 'face-w': '108px', 'face-h': '108px' },
    mobile: { 'spine-h': '94px', 'face-w': '94px', 'face-h': '94px' },
  },
  cassette: {
    desktop: { 'spine-h': '92px', 'face-w': '62px', 'face-h': '92px' },
    mobile: { 'spine-h': '82px', 'face-w': '56px', 'face-h': '82px' },
  },
}

export interface WallpaperStyle {
  name: string
  /** Dark walls flip --room-ink to light text. */
  dark: boolean
  wall: string
  floor: string
}

const defaultFloor =
  'linear-gradient(rgba(0,0,0,.28),transparent 35%),repeating-linear-gradient(90deg,#7A5536 0 140px,#5F4029 140px 142px,#84603F 142px 300px,#5F4029 300px 302px)'

export const wallpapers: Record<Wallpaper, WallpaperStyle> = {
  living_room: {
    name: 'Living room',
    dark: false,
    wall: 'background-color:#B7BE9E;background-image:radial-gradient(ellipse at 18% -10%,rgba(255,238,205,.65),transparent 55%),repeating-linear-gradient(90deg,rgba(255,255,255,.12) 0 16px,transparent 16px 44px)',
    floor: defaultFloor,
  },
  home_office: {
    name: 'Home office',
    dark: true,
    wall: 'background-color:#2D3E36;background-image:radial-gradient(ellipse at 78% 0%,rgba(255,214,150,.28),transparent 55%),radial-gradient(circle at 12px 12px,rgba(255,255,255,.07) 1.6px,transparent 2.6px);background-size:100% 100%,24px 24px',
    floor:
      'linear-gradient(rgba(0,0,0,.35),transparent 40%),repeating-linear-gradient(90deg,#3E2A1C 0 120px,#2A1C12 120px 122px,#47301F 122px 260px,#2A1C12 260px 262px)',
  },
  kitchen: {
    name: 'Kitchen',
    dark: false,
    wall: 'background-color:#EEE5D0;background-image:radial-gradient(ellipse at 50% -10%,rgba(255,255,255,.7),transparent 60%),linear-gradient(rgba(125,105,75,.16) 2px,transparent 2px),linear-gradient(90deg,rgba(125,105,75,.16) 2px,transparent 2px);background-size:100% 100%,46px 46px,46px 46px',
    floor:
      'linear-gradient(rgba(0,0,0,.22),transparent 40%),conic-gradient(#B8603E 25%,#C97452 0 50%,#B8603E 0 75%,#C97452 0) 0 0/56px 56px',
  },
  late_night: {
    name: 'Late night',
    dark: true,
    wall: 'background-color:#1B1930;background-image:radial-gradient(circle at 86% 26%,rgba(255,150,70,.38),transparent 32%),repeating-linear-gradient(90deg,rgba(255,255,255,.03) 0 2px,transparent 2px 64px)',
    floor:
      'linear-gradient(rgba(0,0,0,.5),rgba(0,0,0,.2)),repeating-linear-gradient(90deg,#4A3324 0 140px,#2E2017 140px 142px,#523928 142px 300px,#2E2017 300px 302px)',
  },
  beach_house: {
    name: 'Beach house',
    dark: false,
    wall: 'background-color:#D6E4E3;background-image:radial-gradient(ellipse at 12% 0%,rgba(255,243,210,.85),transparent 50%),repeating-linear-gradient(0deg,rgba(255,255,255,.35) 0 1px,transparent 1px 4px),repeating-linear-gradient(90deg,rgba(70,115,125,.07) 0 1px,transparent 1px 5px)',
    floor:
      'linear-gradient(rgba(0,0,0,.14),transparent 35%),repeating-linear-gradient(90deg,#D9C9AE 0 160px,#BFAE90 160px 162px,#E3D5BC 162px 330px,#BFAE90 330px 332px)',
  },
  gallery: {
    name: 'Quiet gallery',
    dark: false,
    // Limewashed white wall, three pools of light from the ceiling track (drawn in RoomDecor), a faint concrete grain.
    wall: 'background-color:#ECE8E1;background-image:radial-gradient(ellipse 22% 42% at 18% 0%,rgba(255,246,226,.9),transparent 70%),radial-gradient(ellipse 22% 42% at 50% 0%,rgba(255,246,226,.9),transparent 70%),radial-gradient(ellipse 22% 42% at 82% 0%,rgba(255,246,226,.9),transparent 70%),linear-gradient(180deg,rgba(255,255,255,.35),rgba(120,110,96,.10)),repeating-radial-gradient(circle at 30% 40%,rgba(90,84,76,.035) 0 1px,transparent 1px 3px)',
    // Polished concrete with saw-cut seams.
    floor:
      'linear-gradient(rgba(255,255,255,.18),transparent 30%,rgba(0,0,0,.10)),repeating-linear-gradient(90deg,#B9B4AC 0 238px,#A39D94 238px 240px),#B9B4AC',
  },
  listening_nook: {
    name: 'Listening nook',
    dark: true,
    // Dark plum-brown panelling under a warm reading lamp; the window and its weather come from RoomDecor.
    wall: 'background-color:#3B2A26;background-image:radial-gradient(ellipse 45% 60% at 88% 4%,rgba(255,186,112,.34),transparent 70%),linear-gradient(180deg,transparent 62%,rgba(0,0,0,.22) 62%,rgba(0,0,0,.22) 62.4%,rgba(255,255,255,.04) 62.4%,transparent 64%),repeating-linear-gradient(90deg,rgba(255,255,255,.035) 0 2px,transparent 2px 46px)',
    // A woven rug over dark boards.
    floor:
      'linear-gradient(rgba(0,0,0,.45),transparent 45%),linear-gradient(90deg,transparent 6%,#6E3326 6% 7%,#9A5638 7% 8.5%,#7D3C2A 8.5% 91.5%,#9A5638 91.5% 93%,#6E3326 93% 94%,transparent 94%) 0 26px/100% 100% no-repeat,repeating-linear-gradient(90deg,#3E2A1C 0 120px,#2A1C12 120px 122px,#47301F 122px 260px,#2A1C12 260px 262px)',
  },
}

/** Name of the CSS custom property for a token, e.g. cssVar('color', 'ink') → 'var(--tl-ink)'. */
export function cssVar(name: string): string {
  return `var(--tl-${name})`
}
