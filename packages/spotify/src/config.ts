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
  // remote-control player
  'user-read-playback-state',
  'user-modify-playback-state',
  'user-read-currently-playing',
  // Web Playback SDK
  'streaming',
  'user-read-email',
  'user-read-private',
  // rules-only librarian, computed on device and never stored (policy III.13)
  'user-top-read',
  'user-read-recently-played',
  'user-follow-read',
] as const

/** Refresh this long before the access token expires. */
export const REFRESH_MARGIN_MS = 5 * 60 * 1000
