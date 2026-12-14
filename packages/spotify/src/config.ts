/** Spotify endpoints and the scopes True Library asks for once (docs/04, "Spotify integration"). */
export const ACCOUNTS_URL = 'https://accounts.spotify.com'
export const API_URL = 'https://api.spotify.com/v1'

export const SCOPES = [
  // import saved albums; save/un-save via /me/library
  'user-library-read',
  'user-library-modify',
  // mixtapes
  'playlist-read-private',
  'playlist-read-collaborative',
  // the now-playing remote: follow, pause, skip (no audio in True Library, ADR-003)
  'user-read-playback-state',
  'user-modify-playback-state',
  'user-read-currently-playing',
  // rules-only librarian, computed on device and never stored (policy III.13)
  'user-top-read',
  'user-read-recently-played',
  'user-follow-read',
] as const

/** Refresh this long before the access token expires. */
export const REFRESH_MARGIN_MS = 5 * 60 * 1000

/**
 * Where "Play" sends a record (ADR-003): the Spotify app by its own URI scheme, or the album or
 * playlist page on open.spotify.com, which the desktop app also picks up.
 */
export function spotifyAppLink(uri: string): string {
  return uri
}

export function spotifyWebUrl(uri: string): string {
  const [, type, id] = uri.split(':')
  return type && id ? `https://open.spotify.com/${type}/${id}` : 'https://open.spotify.com/'
}
