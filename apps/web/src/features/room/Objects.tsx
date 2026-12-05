import type { LibraryRecord, Wallpaper } from '@tl/core'
import { useEffect, useState } from 'react'
import { Cover } from '../records/Cover'
import s from './Objects.module.css'
import './rooms.css'
import { pickWeather, type Weather, weatherOverride } from './weather'

/** Sleeves leaning on a rack; the front one plays next. Opens the dock on the Stack tab. */
export function StackObject({ records, onOpen }: { records: readonly LibraryRecord[]; onOpen: () => void }) {
  const show = records.slice(0, 4).reverse()
  return (
    <button
      type="button"
      className={s.obj}
      onClick={onOpen}
      data-drop="stack-end"
      title="The Stack: records lined up to play next"
    >
      <div className={s.stack}>
        {records.length ? (
          <>
            {show.map((r, k) => {
              const i = show.length - 1 - k
              return (
                <div
                  key={r.id}
                  className={s.sv}
                  style={{ left: 8 + i * 16, transform: `rotate(${-3 - i * 6}deg)`, zIndex: 10 - i }}
                >
                  <Cover record={r} />
                </div>
              )
            })}
            <span className={s.first}>1 · next</span>
          </>
        ) : (
          <span className={s.none}>nothing lined up</span>
        )}
        <div className={s.rack} />
      </div>
      <span className={s.tag}>Stack · {records.length}</span>
      <span className={s.note}>plays next, in order</span>
    </button>
  )
}

const SPOTS = [
  [8, 4, -10],
  [60, 10, 7],
  [112, 2, -4],
  [34, 22, 14],
  [90, 24, -12],
] as const

/** A small table with up to five new arrivals lying at angles. Opens the dock on the table tab. */
export function TableObject({ records, onOpen }: { records: readonly LibraryRecord[]; onOpen: () => void }) {
  return (
    <button
      type="button"
      className={s.obj}
      onClick={onOpen}
      data-drop="table"
      title="On the table: new arrivals waiting for a place"
    >
      <div className={s.table}>
        <div className={s.tableLegs}>
          <i />
          <i />
        </div>
        <div className={s.top}>
          {records.length ? (
            records.slice(0, 5).map((r, i) => {
              const [left, top, rot] = SPOTS[i] as readonly [number, number, number]
              return (
                <div
                  key={r.id}
                  className={s.lp}
                  style={{ left, top: top - 14, transform: `rotate(${rot}deg)` }}
                >
                  <Cover record={r} />
                </div>
              )
            })
          ) : (
            <span className={s.tableNone}>all clear</span>
          )}
        </div>
      </div>
      <span className={s.tag}>On the table · {records.length}</span>
      <span className={s.note}>new, not shelved yet</span>
    </button>
  )
}

/**
 * Wall decor for the rooms that have it (#52, #53), drawn inside the wall layer behind everything.
 * Purely decorative: no clicks, hidden from screen readers, never near album artwork.
 */
export function RoomDecor({ wallpaper }: { wallpaper: Wallpaper }) {
  if (wallpaper === 'gallery') return <GalleryTrack />
  if (wallpaper === 'listening_nook') return <NookWindow />
  return null
}

/** A ceiling track with three spotlights; their light pools are part of the gallery wallpaper. */
function GalleryTrack() {
  return (
    <div className={s.track}>
      <i style={{ left: '18%' }} />
      <i style={{ left: '50%' }} />
      <i style={{ left: '82%' }} />
    </div>
  )
}

const currentWeather = () =>
  weatherOverride(typeof localStorage === 'undefined' ? undefined : localStorage) ?? pickWeather(new Date())

/** A window with the weather outside. Rechecks the clock every ten minutes (night turns to city). */
function NookWindow() {
  const [weather, setWeather] = useState<Weather>(currentWeather)
  useEffect(() => {
    const t = setInterval(() => setWeather(currentWeather()), 10 * 60_000)
    return () => clearInterval(t)
  }, [])
  return (
    <div className={s.window} data-weather={weather}>
      <div className={`${s.sky} tl-weather`}>
        <i className="tl-w1" />
        <i className="tl-w2" />
        <i className="tl-w3" />
      </div>
      <div className={s.mullions} />
      <div className={s.sill} />
    </div>
  )
}
