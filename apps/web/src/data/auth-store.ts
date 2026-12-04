import type { AuthStore, PendingLogin, Tokens } from '@tl/spotify'
import { getMeta, type LibraryDB, setMeta } from './db'

/** Spotify tokens live in IndexedDB (meta table), never in localStorage, never exported. */
export function dexieAuthStore(db: LibraryDB): AuthStore {
  return {
    getTokens: async () => (await getMeta<Tokens>(db, 'spotify_tokens')) ?? null,
    setTokens: (t) => setMeta(db, 'spotify_tokens', t),
    getPending: async () => (await getMeta<PendingLogin>(db, 'spotify_pending')) ?? null,
    setPending: (p) => setMeta(db, 'spotify_pending', p),
  }
}
