export interface Env {
  DB: D1Database
  /** Comma-separated origins allowed by CORS (the GitHub Pages app and local dev). */
  ALLOWED_ORIGINS: string
  /** Comma-separated Spotify user ids allowed to use the API (mirrors the 5 Development Mode users). */
  ALLOWED_SPOTIFY_IDS: string
}

export interface Vars {
  userId: string
}

export const list = (s: string | undefined) =>
  (s ?? '')
    .split(',')
    .map((x) => x.trim())
    .filter(Boolean)
