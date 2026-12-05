import { spineColor } from '../../records/color'
import { parseHex, type Rgb, soften, tintFromPixels } from './color'

/**
 * Reads a cover's colours for the ambient tint (#57). The artwork on screen is never touched: a
 * separate, off-screen copy is drawn into a tiny canvas and only its pixel values are read. When
 * the image server doesn't allow that (no CORS) or the record has no cover, the record's spine
 * colour stands in, so the tint is always stable for a record.
 */
const cache = new Map<string, Promise<Rgb>>()

export function coverTint(record: { id: string; cover_url: string | null }): Promise<Rgb> {
  const key = record.cover_url ?? `id:${record.id}`
  let p = cache.get(key)
  if (!p) {
    const fallback = soften(parseHex(spineColor(record.id)) as Rgb)
    p = record.cover_url ? sample(record.cover_url).then((c) => c ?? fallback) : Promise.resolve(fallback)
    cache.set(key, p)
  }
  return p
}

function sample(url: string): Promise<Rgb | null> {
  return new Promise((resolve) => {
    const img = new Image()
    img.crossOrigin = 'anonymous'
    img.decoding = 'async'
    img.onload = () => {
      try {
        const size = 24
        const canvas = document.createElement('canvas')
        canvas.width = size
        canvas.height = size
        const ctx = canvas.getContext('2d', { willReadFrequently: true })
        if (!ctx) return resolve(null)
        ctx.drawImage(img, 0, 0, size, size)
        resolve(tintFromPixels(ctx.getImageData(0, 0, size, size).data))
      } catch {
        resolve(null) // tainted canvas: the server sent no CORS header
      }
    }
    img.onerror = () => resolve(null)
    img.src = url
  })
}
