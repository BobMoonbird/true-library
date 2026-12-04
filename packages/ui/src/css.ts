import {
  color,
  font,
  fontSize,
  fontWeight,
  formatSize,
  layout,
  letterSpacing,
  mobileLayout,
  motion,
  radius,
  shadow,
  space,
  wallpapers,
  wood,
} from './tokens.ts'

const decls = (prefix: string, obj: Record<string, string | number>, indent = '  ') =>
  Object.entries(obj)
    .map(([k, v]) => `${indent}--tl-${prefix}${k}: ${v};`)
    .join('\n')

/** Builds tokens.css from tokens.ts. Kept deterministic so a test can compare it with the committed file. */
export function buildTokensCss(): string {
  const root = [
    decls('', color),
    decls('', wood.walnut),
    decls('font-', font),
    decls('text-', fontSize),
    decls('weight-', fontWeight),
    decls('tracking-', letterSpacing),
    decls('space-', space),
    decls('radius-', radius),
    decls('shadow-', shadow),
    decls('motion-', motion),
    decls('', layout),
    decls('', formatSize.vinyl.desktop),
  ].join('\n')

  const blocks: string[] = [
    '/* Generated from src/tokens.ts by `pnpm --filter @tl/ui gen:css`. Do not edit by hand. */',
    `:root {\n${root}\n}`,
  ]
  for (const [name, w] of Object.entries(wood)) {
    if (name !== 'walnut') blocks.push(`[data-wood='${name}'] {\n${decls('', w)}\n}`)
  }
  for (const [fmt, sizes] of Object.entries(formatSize)) {
    if (fmt !== 'vinyl') blocks.push(`[data-format='${fmt}'] {\n${decls('', sizes.desktop)}\n}`)
  }
  blocks.push(
    `@media (max-width: ${layout['phone-max']}) {\n  :root {\n${decls('', mobileLayout, '    ')}\n  }\n${Object.entries(
      formatSize,
    )
      .map(([fmt, s]) => {
        const sel = fmt === 'vinyl' ? ':root' : `[data-format='${fmt}']`
        return `  ${sel} {\n${decls('', s.mobile, '    ')}\n  }`
      })
      .join('\n')}\n}`,
  )
  for (const [id, wp] of Object.entries(wallpapers)) {
    const wall = wp.wall
      .split(';')
      .filter(Boolean)
      .map((d) => `  ${d.trim()};`)
      .join('\n')
    blocks.push(
      `.tl-wall[data-wallpaper='${id}'] {\n${wall}${wp.dark ? `\n  --tl-room-ink: ${color.paper};` : ''}\n}`,
    )
    blocks.push(`.tl-wall[data-wallpaper='${id}'] .tl-floor {\n  background: ${wp.floor};\n}`)
  }
  return `${blocks.join('\n\n')}\n`
}
