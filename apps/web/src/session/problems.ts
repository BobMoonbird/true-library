import { problemCode, problemOf } from '@tl/spotify'
import { create } from 'zustand'

/**
 * What Spotify answered when a call failed, kept so the next bug report can say it (#59).
 * Every entry also goes to the console; `?debug` in the URL shows the last ones on screen.
 */
export interface SpotifyLogEntry {
  at: number
  action: string
  code: string
  message: string
}

export const useSpotifyLog = create<{ entries: SpotifyLogEntry[] }>(() => ({ entries: [] }))

export function logSpotify(action: string, e: unknown): void {
  const entry: SpotifyLogEntry = {
    at: Date.now(),
    action,
    code: problemCode(e),
    message: e instanceof Error ? e.message : String(e),
  }
  console.warn(`[spotify] ${action} failed: ${entry.code}`, e)
  useSpotifyLog.setState((s) => ({ entries: [...s.entries.slice(-19), entry] }))
}

/** "This app is in private testing" (Spotify Development Mode allows 5 named accounts). */
export const NOT_ALLOWLISTED = 'This app is in private testing: ask Boris to add your Spotify account.'
export const PREMIUM_REQUIRED = 'Playback needs Spotify Premium.'

/**
 * A sentence for the user when Spotify refused. Unknown failures carry their code, so a
 * screenshot of the toast says what Spotify answered.
 */
export function explainSpotify(e: unknown): string {
  switch (problemOf(e)) {
    case 'premium':
      return PREMIUM_REQUIRED
    case 'not-allowlisted':
      return NOT_ALLOWLISTED
    case 'network':
      return 'Couldn’t reach Spotify. Check the connection and try again.'
    default:
      return `Spotify didn’t do that (${problemCode(e)}). Try again in a moment.`
  }
}

const DEBUG_KEY = 'tl-debug'

/** `?debug` turns the on-screen Spotify log on (remembered on this device), `?debug=off` off. */
export function debugEnabled(): boolean {
  try {
    const q = new URLSearchParams(window.location.search)
    if (q.has('debug')) {
      if (q.get('debug') === 'off') localStorage.removeItem(DEBUG_KEY)
      else localStorage.setItem(DEBUG_KEY, '1')
    }
    return localStorage.getItem(DEBUG_KEY) === '1'
  } catch {
    return false
  }
}
