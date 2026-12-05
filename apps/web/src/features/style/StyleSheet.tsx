import type { Format, Wallpaper, Wood } from '@tl/core'
import { wallpapers, wood as woodTokens } from '@tl/ui'
import { db } from '../../data/db-instance'
import { useRoom } from '../../data/hooks'
import { Sheet } from '../../ui/Sheet'
import { PhotoWall } from './PhotoWall'
import s from './StyleSheet.module.css'
import { type StylePatch, updateRoomStyle } from './updateRoom'

const WALLPAPERS = Object.keys(wallpapers) as Wallpaper[]
const FORMATS: { id: Format; name: string; note: string; ready: boolean }[] = [
  { id: 'vinyl', name: 'Vinyl', note: 'turntable', ready: true },
  { id: 'cd', name: 'CD', note: 'jewel cases', ready: true },
  { id: 'cassette', name: 'Cassette', note: 'tape deck', ready: true },
]
const WOODS: [Wood, string][] = [
  ['walnut', 'Walnut'],
  ['oak', 'Oak'],
  ['ash', 'White ash'],
]

/**
 * Style (UX spec §11): wallpaper, format, furniture wood and the side B pause. Every choice is
 * stored on the room right away, so the room behind the sheet changes as you tap.
 * Shelf layout is not here: it lives in the room header.
 */
export function StyleSheet({ onClose }: { onClose: () => void }) {
  const room = useRoom()
  const set = (patch: StylePatch) => {
    if (room) void updateRoomStyle(db, room.id, patch)
  }

  return (
    <Sheet title="Style" onClose={onClose}>
      {room === null ? (
        <p className="muted">Import your library first; the room appears with it.</p>
      ) : (
        <>
          <fieldset className={s.group}>
            <legend className={s.h4}>Wallpaper</legend>
            <div className={s.tiles}>
              {WALLPAPERS.map((id) => (
                <button
                  key={id}
                  type="button"
                  className={s.tile}
                  aria-pressed={room?.wallpaper === id}
                  onClick={() => set({ wallpaper: id })}
                >
                  <div className={`${s.swatch} tl-wall`} data-wallpaper={id} aria-hidden="true">
                    <div className={`${s.floor} tl-floor`} />
                  </div>
                  <div className={s.name}>{wallpapers[id].name}</div>
                </button>
              ))}
            </div>
            {room && <PhotoWall roomId={room.id} />}
          </fieldset>

          <fieldset className={s.group}>
            <legend className={s.h4}>Format</legend>
            <div className={s.seg}>
              {FORMATS.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  aria-pressed={room?.format === f.id}
                  disabled={!f.ready}
                  onClick={() => set({ format: f.id })}
                >
                  {f.name}
                  <small>{f.note}</small>
                </button>
              ))}
            </div>
          </fieldset>

          <fieldset className={s.group}>
            <legend className={s.h4}>Furniture</legend>
            <div className={s.seg}>
              {WOODS.map(([id, name]) => (
                <button
                  key={id}
                  type="button"
                  aria-pressed={room?.wood === id}
                  onClick={() => set({ wood: id })}
                >
                  <span
                    className={s.chip}
                    style={{
                      background: `linear-gradient(${woodTokens[id]['wood-hi']}, ${woodTokens[id].wood} 60%, ${woodTokens[id]['wood-lo']})`,
                    }}
                    aria-hidden="true"
                  />
                  {name}
                </button>
              ))}
            </div>
          </fieldset>

          <h4 className={s.h4}>Listening</h4>
          <button
            type="button"
            role="switch"
            className={s.toggle}
            aria-checked={room?.side_b_pause ?? true}
            onClick={() => room && set({ side_b_pause: !room.side_b_pause })}
          >
            <span className={s.sw} aria-hidden="true" />
            Pause to flip to side B (vinyl)
          </button>
          <p className={`muted ${s.hint}`}>
            Playback stops at the halfway track, so you get up and turn the record over.
          </p>
        </>
      )}
    </Sheet>
  )
}
