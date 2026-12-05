import { SpotifyAuth, SpotifyClient, SpotifyHttp } from '@tl/spotify'
import { dexieAuthStore } from '../data/auth-store'
import { db } from '../data/db-instance'

/** Public Client ID (Development Mode app). Override with VITE_SPOTIFY_CLIENT_ID. */
const CLIENT_ID = import.meta.env.VITE_SPOTIFY_CLIENT_ID || 'fa3705e05d4a463b89ae446a8daf508e'

/** Must equal a registered redirect URI exactly (ADR-001): the app root, trailing slash included. */
export const REDIRECT_URI: string =
  import.meta.env.VITE_SPOTIFY_REDIRECT_URI || `${location.origin}${import.meta.env.BASE_URL}`

type SessionLostListener = () => void
const lostListeners = new Set<SessionLostListener>()

/** Called when Spotify rejects the refresh token and the tokens are cleared (#43). */
export function onSessionLost(fn: SessionLostListener): () => void {
  lostListeners.add(fn)
  return () => lostListeners.delete(fn)
}

/** Refreshes are serialised across tabs with the Web Locks API (SpotifyAuth's default lock). */
export const auth = new SpotifyAuth({
  clientId: CLIENT_ID,
  redirectUri: REDIRECT_URI,
  store: dexieAuthStore(db),
  onSessionLost: () => {
    for (const fn of lostListeners) fn()
  },
})

export const spotify = new SpotifyClient(new SpotifyHttp({ token: (force) => auth.accessToken(force) }))

export async function signIn(): Promise<void> {
  location.assign(await auth.beginLogin())
}

/**
 * Finish a login if this page load is Spotify's redirect back (`?code=…`), then strip the OAuth
 * parameters from the address bar. Returns an error message for the UI, or null.
 */
export async function handleLoginRedirect(): Promise<string | null> {
  try {
    const clean = await auth.completeLogin(location.href)
    if (clean) history.replaceState(null, '', clean)
    return null
  } catch (e) {
    history.replaceState(null, '', `${location.origin}${location.pathname}${location.hash}`)
    return e instanceof Error ? e.message : String(e)
  }
}
