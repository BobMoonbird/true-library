import type { MiddlewareHandler } from 'hono'
import { type Env, list, type Vars } from './env'

const TTL_MS = 10 * 60 * 1000

/** token hash → Spotify user id, per isolate (docs/04: cache for 10 minutes in memory). */
const cache = new Map<string, { userId: string; until: number }>()

async function sha256(s: string): Promise<string> {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s))
  return Array.from(new Uint8Array(d), (b) => b.toString(16).padStart(2, '0')).join('')
}

export function clearAuthCache() {
  cache.clear()
}

/**
 * The Worker has no Spotify credentials. It checks who is calling by passing the user's own
 * token to Spotify `GET /me`, then checks the allowlist.
 */
export function spotifyAuth(opts: { fetch?: typeof fetch; now?: () => number } = {}): MiddlewareHandler<{
  Bindings: Env
  Variables: Vars
}> {
  const doFetch = opts.fetch ?? ((...a: Parameters<typeof fetch>) => fetch(...a))
  const now = opts.now ?? Date.now
  return async (c, next) => {
    const header = c.req.header('Authorization') ?? ''
    const token = header.startsWith('Bearer ') ? header.slice(7) : ''
    if (!token) return c.json({ error: 'missing_token' }, 401)

    const key = await sha256(token)
    let entry = cache.get(key)
    if (!entry || entry.until < now()) {
      const res = await doFetch('https://api.spotify.com/v1/me', {
        headers: { Authorization: `Bearer ${token}` },
      })
      if (res.status === 401) return c.json({ error: 'invalid_token' }, 401)
      if (!res.ok) return c.json({ error: 'spotify_unavailable' }, 502)
      const me = (await res.json()) as { id: string }
      entry = { userId: me.id, until: now() + TTL_MS }
      cache.set(key, entry)
    }
    if (!list(c.env.ALLOWED_SPOTIFY_IDS).includes(entry.userId)) return c.json({ error: 'not_allowed' }, 403)
    c.set('userId', entry.userId)
    await next()
  }
}
