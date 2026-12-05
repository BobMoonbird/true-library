import { color, wallpapers } from '@tl/ui'
import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useState } from 'react'
import { db } from '../../../data/db-instance'
import { useRoom } from '../../../data/hooks'
import { usePlayback } from '../../player/usePlayback'
import { fitLight, type LightLayers, parseHex, type Rgb, rgba } from './color'
import './light.css'
import { hourOf, LAMP, type Light, lightAt, MAX, PHASE_HOURS, type Phase, wallColor } from './model'
import { coverTint } from './sample'

/**
 * Drives room light (#50) and ambient colour (#57). Automatic, no setting: it writes CSS custom
 * properties on <html>, and light.css paints them on any room whose root has data-room-light.
 * Mounted once in the shell. Preview a time or a tint with ?light=dawn|day|golden|night|<hour>
 * and ?tint=<hex>.
 */
export function RoomLight() {
  const room = useRoom()
  const { recordId, playing } = usePlayback()
  const record = useLiveQuery(() => (recordId ? db.records.get(recordId) : undefined), [recordId])
  const hour = useHour()
  const [tint, setTint] = useState<Rgb | null>(null)

  const forcedTint = PREVIEW_TINT
  useEffect(() => {
    if (forcedTint) return setTint(forcedTint)
    if (!record) return setTint(null)
    let live = true
    void coverTint(record).then((c) => live && setTint(c))
    return () => {
      live = false
    }
  }, [record])

  const wallpaper = wallpapers[room?.wallpaper ?? 'living_room'] ?? wallpapers.living_room
  const wall = wallColor(wallpaper.wall)
  const ink = parseHex(wallpaper.dark ? color.paper : color['room-ink']) as Rgb
  const light = lightAt(hour)
  const on = !!tint && (playing || !!forcedTint)
  const layers = fitLight(wall, ink, {
    wash: { color: light.wash, alpha: light.washAlpha },
    sun: { color: light.sun, alpha: light.sunAlpha },
    lamp: { color: LAMP, alpha: MAX.lamp * light.lamp },
    ambient: { color: tint ?? LAMP, alpha: tint ? (on ? MAX.ambient : MAX.ambientPaused) : 0 },
  })

  useEffect(() => applyVars(light, layers, on ? tint : null), [light, layers, on, tint])
  return null
}

function applyVars(light: Light, l: LightLayers, tint: Rgb | null) {
  const el = document.documentElement
  el.dataset.light = light.phase
  const vars: Record<string, string> = {
    '--tl-light-wash': rgba(l.wash.color, l.wash.alpha),
    '--tl-light-sun': rgba(l.sun.color, l.sun.alpha),
    '--tl-light-sun-x': `${light.sunX.toFixed(1)}%`,
    '--tl-light-lamp': rgba(l.lamp.color, l.lamp.alpha),
    '--tl-light-ambient': rgba(l.ambient.color, l.ambient.alpha),
    '--tl-light-shadow-x': `${light.shadowX}px`,
    '--tl-light-shadow': `rgb(0 0 0 / ${light.shadowAlpha.toFixed(2)})`,
    // The turntable mat and its glow: furniture, never the artwork.
    '--tl-ambient-mat': tint ? rgba(tint, 0.55) : 'rgb(43 43 43 / 0)',
    '--tl-ambient-glow': tint ? rgba(tint, 0.45) : 'rgb(0 0 0 / 0)',
  }
  if (tint) vars['--tl-ambient-label'] = rgba(tint, 1)
  else el.style.removeProperty('--tl-ambient-label')
  for (const [k, v] of Object.entries(vars)) el.style.setProperty(k, v)
}

/** Local hour, refreshed every minute (or the ?light= preview). */
function useHour(): number {
  const [h, setH] = useState(() => hourOf(new Date()))
  useEffect(() => {
    if (PREVIEW_HOUR !== null) return
    const id = window.setInterval(() => setH(hourOf(new Date())), 60_000)
    return () => window.clearInterval(id)
  }, [])
  return PREVIEW_HOUR ?? h
}

// Previews come from the page URL (hash routing leaves the query alone), read once.
const PREVIEW_HOUR = previewHour()
const PREVIEW_TINT = previewTint()

function previewHour(): number | null {
  const v = new URLSearchParams(location.search).get('light')
  if (!v) return null
  if (v in PHASE_HOURS) return PHASE_HOURS[v as Phase]
  const n = Number(v)
  return Number.isFinite(n) ? n : null
}

function previewTint(): Rgb | null {
  const v = new URLSearchParams(location.search).get('tint')
  return v ? parseHex(v) : null
}
