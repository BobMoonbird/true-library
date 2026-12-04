import type { NowPlaying } from '@tl/spotify'

/**
 * Pure rules for the turntable, kept apart from React and Spotify so they can be unit tested.
 */

export interface Track {
  uri: string
  name: string
  duration_ms: number
}

/** Index of the first track of side B: the halfway track, rounding side A up (7 tracks → 4 + 3). */
export function sideBStart(trackCount: number): number {
  return Math.ceil(trackCount / 2)
}

/**
 * Side B pause (UX spec §10): pause when the first side B track starts, once per play of the
 * record. Only for albums on vinyl, with the setting on, and with at least two tracks.
 */
export function shouldPauseForSideB(o: {
  enabled: boolean
  kind: string | undefined
  tracks: readonly Track[]
  now: NowPlaying | null
  alreadyFlipped: boolean
}): boolean {
  if (!o.enabled || o.alreadyFlipped || o.kind !== 'album' || o.tracks.length < 2) return false
  if (!o.now?.is_playing) return false
  return o.now.track_uri === o.tracks[sideBStart(o.tracks.length)]?.uri
}

/**
 * Did the record that was playing just end? True when its last track was playing at the previous
 * poll and now either nothing is active, playback stopped near the start of a track (Spotify rewinds
 * to the top when an album finishes), or something else took over (Spotify autoplay).
 */
export function recordEnded(
  prev: NowPlaying | null,
  now: NowPlaying | null,
  tracks: readonly Track[],
): boolean {
  const last = tracks[tracks.length - 1]
  if (!prev || !last || prev.track_uri !== last.uri) return false
  if (!now) return true
  if (now.context_uri !== prev.context_uri && now.track_uri !== last.uri) return true
  if (!now.is_playing && (now.progress_ms ?? 0) < 3000) return true
  return false
}

/** Which library record a Spotify state belongs to: its context (album or playlist), else its album. */
export function recordOf(now: NowPlaying | null, known: (id: string) => boolean): string | null {
  if (!now) return null
  if (now.context_uri && known(now.context_uri)) return now.context_uri
  if (now.album_uri && known(now.album_uri)) return now.album_uri
  return null
}

const DAY = 86_400_000

/** Days since a record was last put on, counting from when it was saved if it never was. */
export function daysSincePlayed(lastPlayed: number | undefined, addedAt: number, now: number): number {
  return Math.max(0, Math.floor((now - (lastPlayed ?? addedAt)) / DAY))
}

/** "Gathering dust" (UX spec §10): not played for 90 days or more. */
export const DUSTY_DAYS = 90

export function playedLabel(lastPlayed: number | undefined, now: number): string {
  if (lastPlayed === undefined) return 'not played here yet'
  const days = Math.floor((now - lastPlayed) / DAY)
  if (days < 1) return 'played today'
  if (days < 2) return 'played yesterday'
  return `last played ${days} days ago`
}

export function formatMs(ms: number | null | undefined): string {
  const total = Math.max(0, Math.floor((ms ?? 0) / 1000))
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`
}
