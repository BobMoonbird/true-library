import { useLiveQuery } from 'dexie-react-hooks'
import { type CSSProperties, type KeyboardEvent, type PointerEvent, useEffect, useRef, useState } from 'react'
import type { WallPhoto } from '../../data/db'
import { db } from '../../data/db-instance'
import { toast } from '../../ui/toast'
import './photo-wall.css'
import s from './StyleSheet.module.css'
import {
  type Framing,
  MAX_ZOOM,
  MIN_ZOOM,
  panBy,
  preparePhoto,
  removeWallPhoto,
  restoreWallPhoto,
  saveWallPhoto,
  updateWallPhoto,
} from './wallPhoto'

/** The room's photo row: undefined while loading, null when there is none. */
export function useWallPhoto(roomId: string | undefined): WallPhoto | null | undefined {
  return useLiveQuery(async () => (roomId ? ((await db.wall_photos.get(roomId)) ?? null) : null), [roomId])
}

/** An object URL for the photo, made once per picked photo (not on every reframe). */
function usePhotoUrl(photo: WallPhoto | null | undefined): string | undefined {
  const [url, setUrl] = useState<string>()
  const blob = photo?.blob
  const photoId = photo?.photo_id
  // biome-ignore lint/correctness/useExhaustiveDependencies: a fresh Blob comes with every read; photo_id says when it really changed
  useEffect(() => {
    if (!blob) {
      setUrl(undefined)
      return
    }
    const u = URL.createObjectURL(blob)
    setUrl(u)
    return () => URL.revokeObjectURL(u)
  }, [photoId])
  return url
}

const imgStyle = (f: Framing): CSSProperties => ({
  objectPosition: `${f.x}% ${f.y}%`,
  transformOrigin: `${f.x}% ${f.y}%`,
  ['--zoom' as string]: f.zoom,
})

/**
 * The photo on the wall, mounted as the first child of a `.tl-wall`. Renders nothing without a
 * photo (or with it turned off), so the room's wallpaper shows. photo-wall.css turns the room ink
 * pale while it shows, since the veil always makes the wall dark.
 */
export function WallPhotoLayer({ roomId }: { roomId: string | undefined }) {
  const photo = useWallPhoto(roomId)
  const url = usePhotoUrl(photo)
  if (!photo?.on || !url) return null
  return (
    <div className="tl-photo-wall" style={{ ['--dim' as string]: photo.dim }}>
      <img src={url} alt="" style={imgStyle(photo)} draggable={false} />
    </div>
  )
}

/**
 * "Your photo" in Style → Wallpaper (#54): pick a photo, frame it, turn it off or remove it.
 * The photo never leaves this device.
 */
export function PhotoWall({ roomId }: { roomId: string }) {
  const photo = useWallPhoto(roomId)
  const url = usePhotoUrl(photo)
  const [busy, setBusy] = useState(false)
  const [framing, setFraming] = useState<Framing>({ x: 50, y: 50, zoom: 1 })
  const input = useRef<HTMLInputElement>(null)
  const frame = useRef<HTMLButtonElement>(null)
  const drag = useRef<{ id: number; x: number; y: number; start: Framing } | null>(null)

  // Follow the stored framing (a new photo, or another tab), but not mid-drag.
  useEffect(() => {
    if (photo && !drag.current) setFraming({ x: photo.x, y: photo.y, zoom: photo.zoom })
  }, [photo])

  const pick = async (file: File | undefined) => {
    if (!file) return
    setBusy(true)
    try {
      await saveWallPhoto(db, roomId, await preparePhoto(file))
    } catch {
      toast('That photo couldn’t be opened. Try a JPEG or PNG.')
    } finally {
      setBusy(false)
      if (input.current) input.current.value = ''
    }
  }

  const commit = (f: Framing) => {
    setFraming(f)
    void updateWallPhoto(db, roomId, f)
  }

  const onPointerDown = (e: PointerEvent<HTMLButtonElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId)
    drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY, start: framing }
  }
  const onPointerMove = (e: PointerEvent<HTMLButtonElement>) => {
    const d = drag.current
    if (!d || d.id !== e.pointerId) return
    const r = e.currentTarget.getBoundingClientRect()
    setFraming(panBy(d.start, e.clientX - d.x, e.clientY - d.y, r.width, r.height))
  }
  const onPointerUp = (e: PointerEvent<HTMLButtonElement>) => {
    if (drag.current?.id !== e.pointerId) return
    drag.current = null
    commit(framing)
  }
  const onKeyDown = (e: KeyboardEvent<HTMLButtonElement>) => {
    const step = e.shiftKey ? 40 : 10
    const moves: Record<string, [number, number]> = {
      ArrowLeft: [step, 0],
      ArrowRight: [-step, 0],
      ArrowUp: [0, step],
      ArrowDown: [0, -step],
    }
    const m = moves[e.key]
    if (!m) return
    e.preventDefault()
    const r = frame.current?.getBoundingClientRect()
    commit(panBy(framing, m[0], m[1], r?.width ?? 200, r?.height ?? 120))
  }

  const remove = async () => {
    const row = await removeWallPhoto(db, roomId)
    if (row) toast('Photo removed', () => restoreWallPhoto(db, row))
  }

  // The frame has the screen's shape, so what you frame here is what the wall shows.
  const aspect =
    typeof window === 'undefined'
      ? 1.6
      : Math.min(2.2, Math.max(0.45, window.innerWidth / window.innerHeight))

  return (
    <div className="tl-photo-pick">
      <input
        ref={input}
        type="file"
        accept="image/*"
        className="sr-only"
        tabIndex={-1}
        aria-label="Choose a photo for the wall"
        onChange={(e) => void pick(e.target.files?.[0])}
      />
      {!photo ? (
        <button
          type="button"
          className="btn block"
          disabled={busy || photo === undefined}
          onClick={() => input.current?.click()}
        >
          {busy ? 'Opening photo…' : 'Use my own photo…'}
        </button>
      ) : (
        <>
          <button
            type="button"
            role="switch"
            className={s.toggle}
            aria-checked={photo.on}
            onClick={() => void updateWallPhoto(db, roomId, { on: !photo.on })}
          >
            <span className={s.sw} aria-hidden="true" />
            My photo on the wall
          </button>
          {url && (
            <button
              ref={frame}
              type="button"
              className="tl-photo-frame"
              aria-label="Photo position. Drag it, or use the arrow keys."
              style={{
                aspectRatio: String(aspect),
                ['--aspect' as string]: aspect,
                ['--dim' as string]: photo.dim,
              }}
              onPointerDown={onPointerDown}
              onPointerMove={onPointerMove}
              onPointerUp={onPointerUp}
              onPointerCancel={onPointerUp}
              onKeyDown={onKeyDown}
            >
              <img src={url} alt="" style={imgStyle(framing)} draggable={false} />
            </button>
          )}
          <label className="tl-photo-zoom">
            Zoom
            <input
              type="range"
              min={MIN_ZOOM}
              max={MAX_ZOOM}
              step={0.05}
              value={framing.zoom}
              onChange={(e) => setFraming({ ...framing, zoom: Number(e.target.value) })}
              onPointerUp={() => commit(framing)}
              onKeyUp={() => commit(framing)}
              onBlur={() => commit(framing)}
            />
          </label>
          <div className="tl-photo-actions">
            <button type="button" className="btn sm" disabled={busy} onClick={() => input.current?.click()}>
              {busy ? 'Opening photo…' : 'Change photo…'}
            </button>
            <button type="button" className="btn sm" onClick={() => void remove()}>
              Remove photo
            </button>
          </div>
        </>
      )}
      <p className={`muted ${s.hint}`}>
        Your photo stays on this device. It isn’t uploaded, synced or included when you download your library.
        It’s dimmed and softened so the shelves stay easy to read.
      </p>
    </div>
  )
}
