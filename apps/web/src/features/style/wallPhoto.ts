import type { LibraryDB, WallPhoto } from '../../data/db'

/**
 * Photo wallpaper (#54): the listener's own photo as the wall. It stays on this device: no
 * upload, no sync, not in the library export. The photo is downscaled once when picked, and a
 * black veil is measured from it so shelves and pale room ink stay readable.
 */

/** Long edge of the stored copy. Big enough for a desktop wall behind a blur, small for IndexedDB. */
export const MAX_EDGE = 2400
export const MIN_ZOOM = 1
export const MAX_ZOOM = 3

/** Veil limits. Even a dark photo gets some, so the room reads as a room and not a photo viewer. */
export const MIN_DIM = 0.3
export const MAX_DIM = 0.85
/** After the veil: average luminance at most this (pale ink on it is about 6:1)… */
const TARGET_MEAN = 0.1
/** …and the bright tenth of the photo at most this (blurred, so it never sits behind one letter). */
const TARGET_BRIGHT = 0.3

export interface PreparedPhoto {
  blob: Blob
  width: number
  height: number
  dim: number
}

export type Framing = Pick<WallPhoto, 'x' | 'y' | 'zoom'>

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))

/** Size that fits inside max × max, keeping the aspect ratio; never upscales. */
export function fitWithin(width: number, height: number, max = MAX_EDGE): { width: number; height: number } {
  const k = Math.min(1, max / Math.max(width, height))
  return { width: Math.max(1, Math.round(width * k)), height: Math.max(1, Math.round(height * k)) }
}

/** WCAG relative luminance of one sRGB pixel (0–255 channels). */
export function luminance(r: number, g: number, b: number): number {
  const lin = (c: number) => {
    const s = c / 255
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
  }
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b)
}

/** How much black veil a photo needs, from the luminance of its (downsampled) pixels. */
export function dimFor(lumas: readonly number[]): number {
  if (!lumas.length) return MIN_DIM
  const sorted = [...lumas].sort((a, b) => a - b)
  const mean = sorted.reduce((a, b) => a + b, 0) / sorted.length
  const bright = sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.9))] ?? mean
  const need = Math.max(mean > 0 ? 1 - TARGET_MEAN / mean : 0, bright > 0 ? 1 - TARGET_BRIGHT / bright : 0)
  // Round up, so rounding never leaves the wall brighter than the target.
  return clamp(Math.ceil(need * 100) / 100, MIN_DIM, MAX_DIM)
}

/** Moves the focal point by a drag of (dx, dy) pixels on a frame of the given size. */
export function panBy(f: Framing, dx: number, dy: number, frameW: number, frameH: number): Framing {
  return {
    ...f,
    x: clamp(f.x - ((dx / Math.max(1, frameW)) * 100) / f.zoom, 0, 100),
    y: clamp(f.y - ((dy / Math.max(1, frameH)) * 100) / f.zoom, 0, 100),
  }
}

export function clampFraming(f: Framing): Framing {
  return { x: clamp(f.x, 0, 100), y: clamp(f.y, 0, 100), zoom: clamp(f.zoom, MIN_ZOOM, MAX_ZOOM) }
}

/**
 * Decodes a picked file, downscales it to a JPEG and measures the veil it needs. Browser only
 * (canvas). Throws when the file can't be decoded as an image.
 */
export async function preparePhoto(file: Blob): Promise<PreparedPhoto> {
  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' })
  try {
    const size = fitWithin(bitmap.width, bitmap.height)
    const canvas = document.createElement('canvas')
    canvas.width = size.width
    canvas.height = size.height
    const g = canvas.getContext('2d')
    if (!g) throw new Error('No 2D canvas')
    g.drawImage(bitmap, 0, 0, size.width, size.height)
    const blob = await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob(
        (b) => (b ? resolve(b) : reject(new Error('Could not encode the photo'))),
        'image/jpeg',
        0.85,
      ),
    )

    const sample = document.createElement('canvas')
    sample.width = 48
    sample.height = 48
    const sg = sample.getContext('2d', { willReadFrequently: true })
    if (!sg) throw new Error('No 2D canvas')
    sg.drawImage(bitmap, 0, 0, 48, 48)
    const px = sg.getImageData(0, 0, 48, 48).data
    const lumas: number[] = []
    for (let i = 0; i < px.length; i += 4) lumas.push(luminance(px[i] ?? 0, px[i + 1] ?? 0, px[i + 2] ?? 0))

    return { blob, ...size, dim: dimFor(lumas) }
  } finally {
    bitmap.close()
  }
}

export function getWallPhoto(db: LibraryDB, roomId: string): Promise<WallPhoto | undefined> {
  return db.wall_photos.get(roomId)
}

/** Stores a new photo for the room, centred, and shows it. */
export async function saveWallPhoto(
  db: LibraryDB,
  roomId: string,
  photo: PreparedPhoto,
  now = Date.now(),
): Promise<WallPhoto> {
  const row: WallPhoto = {
    room_id: roomId,
    photo_id: `wph_${crypto.randomUUID().replaceAll('-', '')}`,
    blob: photo.blob,
    width: photo.width,
    height: photo.height,
    dim: photo.dim,
    x: 50,
    y: 50,
    zoom: 1,
    on: true,
    updated_at: now,
  }
  await db.wall_photos.put(row)
  // Ask the browser not to evict the photo (and the library) under storage pressure. Best-effort.
  void globalThis.navigator?.storage?.persist?.().catch(() => false)
  return row
}

/** Reframes the photo or turns it on/off. Returns the stored row, or undefined when there is none. */
export async function updateWallPhoto(
  db: LibraryDB,
  roomId: string,
  patch: Partial<Framing & { on: boolean }>,
  now = Date.now(),
): Promise<WallPhoto | undefined> {
  return db.transaction('rw', db.wall_photos, async () => {
    const row = await db.wall_photos.get(roomId)
    if (!row) return undefined
    const framing = clampFraming({ x: patch.x ?? row.x, y: patch.y ?? row.y, zoom: patch.zoom ?? row.zoom })
    const next: WallPhoto = { ...row, ...framing, on: patch.on ?? row.on, updated_at: now }
    await db.wall_photos.put(next)
    return next
  })
}

/** Forgets the photo. Returns the removed row so the caller can offer Undo. */
export async function removeWallPhoto(db: LibraryDB, roomId: string): Promise<WallPhoto | undefined> {
  return db.transaction('rw', db.wall_photos, async () => {
    const row = await db.wall_photos.get(roomId)
    if (row) await db.wall_photos.delete(roomId)
    return row
  })
}

export async function restoreWallPhoto(db: LibraryDB, row: WallPhoto): Promise<void> {
  await db.wall_photos.put(row)
}
