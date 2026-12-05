import type { Paging, Playlist, SavedAlbum } from '@tl/spotify'
import { LibraryDB, type WriteContext } from './db'
import type { ImportSource } from './import'

let n = 0
export function freshDb(): LibraryDB {
  return new LibraryDB(`test-${++n}-${Math.random()}`)
}

export const ctx = (now: number): WriteContext => ({ user_id: 'u1', device_id: 'dev_test', now })

export function album(id: string, addedDay: number, over: Partial<SavedAlbum['album']> = {}): SavedAlbum {
  return {
    added_at: new Date(Date.UTC(2026, 0, addedDay)).toISOString(),
    album: {
      id,
      uri: `spotify:album:${id}`,
      name: `Album ${id}`,
      album_type: 'album',
      artists: [{ id: 'ar', name: 'Artist', uri: 'spotify:artist:ar' }],
      images: [
        { url: `https://i.scdn.co/image/${id}-640`, width: 640, height: 640 },
        { url: `https://i.scdn.co/image/${id}-300`, width: 300, height: 300 },
      ],
      release_date: '1999',
      release_date_precision: 'year',
      total_tracks: 10,
      external_ids: { upc: `upc-${id}` },
      ...over,
    },
  }
}

export function playlist(id: string, over: Partial<Playlist> = {}): Playlist {
  return {
    id,
    uri: `spotify:playlist:${id}`,
    name: `Mix ${id}`,
    description: null,
    images: null,
    owner: { id: 'u1', display_name: 'Boris' },
    collaborative: false,
    snapshot_id: 's',
    ...over,
  }
}

/** A fake Spotify that serves the given lists in pages of `size`, counting pages read. */
export function fakeSource(albums: SavedAlbum[], playlists: Playlist[], size = 2) {
  const stats = { albumPages: 0 }
  async function* pages<T>(items: T[], start = 0, onPage?: () => void): AsyncGenerator<Paging<T>> {
    for (let offset = start; offset < Math.max(items.length, 1); offset += size) {
      onPage?.()
      yield {
        items: items.slice(offset, offset + size),
        total: items.length,
        limit: size,
        offset,
        next: offset + size < items.length ? 'more' : null,
      }
    }
  }
  const source: ImportSource = {
    savedAlbums: (offset) =>
      pages(albums, offset, () => {
        stats.albumPages++
      }),
    playlists: (offset) => pages(playlists, offset),
  }
  return { source, stats }
}
