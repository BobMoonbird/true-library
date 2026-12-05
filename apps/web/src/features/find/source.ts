import type { Playlist, SavedAlbum, SearchResults } from '@tl/spotify'
import { useLiveQuery } from 'dexie-react-hooks'
import { getMeta } from '../../data/db'
import { db } from '../../data/db-instance'
import type { ImportSource } from '../../data/import'
import { spotify } from '../../session/spotify'
import { useSession } from '../../session/useSession'
import { demoSource } from './demoSource'

/** What Find needs from Spotify. The real client satisfies it; `?demo` uses a local fake. */
export interface FindSource extends ImportSource {
  search(q: string, offset: number): Promise<SearchResults>
  /** Save albums / follow playlists in Spotify (Boris, 2026-12-04: "Add to table" saves too). */
  saveToLibrary(uris: readonly string[]): Promise<void>
  /** Demo libraries are never re-synced in the background. */
  demo: boolean
}

export const spotifySource: FindSource = {
  savedAlbums: (offset = 0) => spotify.pages<SavedAlbum>('/me/albums', { limit: 50, offset }),
  playlists: (offset = 0) => spotify.pages<Playlist>('/me/playlists', { limit: 50, offset }),
  search: (q, offset) => spotify.search(q, { offset }),
  saveToLibrary: (uris) => spotify.saveToLibrary(uris),
  demo: false,
}

/** The source for this session: demo library, signed-in Spotify, or null (signed out / loading). */
export function useFindSource(): FindSource | null | undefined {
  const session = useSession()
  const demo = useLiveQuery(async () => (await getMeta<boolean>(db, 'demo')) === true, [])
  if (demo === undefined) return undefined
  if (demo) return demoSource
  if (session.status === 'loading') return undefined
  return session.status === 'signed-in' ? spotifySource : null
}
