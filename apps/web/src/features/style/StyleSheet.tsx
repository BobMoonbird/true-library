import type { Format, ShelfEdge, ShelfFrame, ShelfLayout, Wallpaper, Wood } from '@tl/core'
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
  ['cherry', 'Cherry'],
  ['ebonised_oak', 'Ebonised oak'],
  ['plywood', 'Plywood'],
  ['painted_metal', 'Painted metal'],
]
const VIEWS: [ShelfLayout, string, string][] = [
  ['covers', 'Covers', 'face-out'],
  ['spines', 'Spines', 'spine-out'],
  ['bin', 'Flip bin', 'flip through'],
]
const FRAMES: [ShelfFrame, string, string][] = [
  ['cabinet', 'Cabinet', 'closed case'],
  ['floating', 'Floating', 'hidden brackets'],
  ['iron', 'Iron', 'black brackets'],
  ['brass', 'Brass', 'brass brackets'],
]
const EDGES: [ShelfEdge, string][] = [
  ['slim', 'Slim'],
  ['standard', 'Standard'],
  ['chunky', 'Chunky'],
]

/**
 * Style (UX spec §11): wallpaper, shelf view, format, furniture material, shelf builder, record
 * names and the side B pause. Every choice is stored on the room right away, so the room behind the sheet changes
 * as you tap. The shelf view moved here from the room header (#58).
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
            <legend className={s.h4}>Shelf view</legend>
            <div className={s.seg}>
              {VIEWS.map(([id, name, note]) => (
                <button
                  key={id}
                  type="button"
                  aria-pressed={room?.layout === id}
                  onClick={() => set({ layout: id })}
                >
                  {name}
                  <small>{note}</small>
                </button>
              ))}
            </div>
            <button
              type="button"
              role="switch"
              className={s.toggle}
              aria-checked={room?.show_record_names !== false}
              onClick={() => room && set({ show_record_names: room.show_record_names === false })}
            >
              <span className={s.sw} aria-hidden="true" />
              Show record names
            </button>
            <p className={`muted ${s.hint}`}>
              Off: records sit on the shelves as artwork only. Tap one to see what it is.
            </p>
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
            <div className={`${s.seg} ${s.four}`}>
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

          <fieldset className={s.group}>
            <legend className={s.h4}>Shelves</legend>
            <div className={`${s.seg} ${s.four}`}>
              {FRAMES.map(([id, name, note]) => (
                <button
                  key={id}
                  type="button"
                  aria-pressed={room?.shelf_frame === id}
                  onClick={() => set({ shelf_frame: id })}
                >
                  {name}
                  <small>{note}</small>
                </button>
              ))}
            </div>
          </fieldset>

          <fieldset className={s.group}>
            <legend className={s.h4}>Shelf thickness</legend>
            <div className={s.seg}>
              {EDGES.map(([id, name]) => (
                <button
                  key={id}
                  type="button"
                  aria-pressed={room?.shelf_edge === id}
                  onClick={() => set({ shelf_edge: id })}
                >
                  <span className={s.edge} data-edge={id} aria-hidden="true" />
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
