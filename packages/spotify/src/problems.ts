import { NoActiveDeviceError } from './client'
import { SpotifyApiError } from './http'

/**
 * What went wrong with a Spotify call, in terms the app can act on (#45, #59).
 * - `no-device`: nothing to play on (player commands, 404).
 * - `premium`: playback needs Spotify Premium (403 PREMIUM_REQUIRED).
 * - `not-allowlisted`: Development Mode, and this account isn't one of the app's allowed users.
 * - `restricted`: Spotify refused the command in this state (403 "Restriction violated"), e.g.
 *   pausing what is already paused. Usually the app's idea of the state was stale.
 * - `network`: the request never got an answer (offline, iOS waking the app from the background).
 */
export type SpotifyProblem = 'no-device' | 'premium' | 'not-allowlisted' | 'restricted' | 'network' | 'other'

export function problemOf(e: unknown): SpotifyProblem {
  if (e instanceof NoActiveDeviceError) return 'no-device'
  if (e instanceof SpotifyApiError) {
    const words = `${e.reason ?? ''} ${e.detail}`.toLowerCase()
    if (e.status === 403 && (e.reason === 'PREMIUM_REQUIRED' || words.includes('premium'))) return 'premium'
    if (
      (e.status === 403 || e.status === 401) &&
      (words.includes('not be registered') ||
        words.includes('not registered') ||
        words.includes('developer.spotify.com/dashboard'))
    )
      return 'not-allowlisted'
    if (e.status === 403 && (words.includes('restriction') || e.reason === 'UNKNOWN')) return 'restricted'
    return 'other'
  }
  // fetch rejects with a TypeError when there is no response at all.
  if (e instanceof TypeError) return 'network'
  return 'other'
}

/** Short code for logs and the toast, e.g. "403 PREMIUM_REQUIRED" or "network". */
export function problemCode(e: unknown): string {
  const err = e instanceof NoActiveDeviceError && e.spotifyError ? e.spotifyError : e
  if (err instanceof SpotifyApiError) return [err.status, err.reason].filter(Boolean).join(' ')
  if (err instanceof NoActiveDeviceError) return '404 NO_ACTIVE_DEVICE'
  if (err instanceof TypeError) return 'network'
  return err instanceof Error ? err.name : 'error'
}
