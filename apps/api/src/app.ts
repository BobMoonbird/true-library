import { Hono } from 'hono'
import { cors } from 'hono/cors'
import { spotifyAuth } from './auth'
import { type Env, list, type Vars } from './env'

/**
 * The only server (docs/04, "Backend"). M1 ships /health and typed stubs; sync, export and
 * import arrive in M2. Not deployed until then (ADR-001).
 */
export function createApp(deps: { fetch?: typeof fetch; now?: () => number } = {}) {
  const app = new Hono<{ Bindings: Env; Variables: Vars }>()

  app.use('*', (c, next) =>
    cors({
      origin: (origin) => (list(c.env.ALLOWED_ORIGINS).includes(origin) ? origin : null),
      allowHeaders: ['Authorization', 'Content-Type'],
      allowMethods: ['GET', 'POST', 'OPTIONS'],
      maxAge: 86400,
    })(c, next),
  )

  app.get('/health', async (c) => {
    try {
      await c.env.DB.prepare('SELECT 1 AS ok').first()
      return c.json({ ok: true, db: true })
    } catch {
      return c.json({ ok: false, db: false }, 503)
    }
  })

  const authed = new Hono<{ Bindings: Env; Variables: Vars }>()
  authed.use('*', spotifyAuth(deps))
  const notYet = (route: string) => (c: { json: (b: unknown, s: 501) => Response }) =>
    c.json({ error: 'not_implemented', route, milestone: 'M2' }, 501)
  authed.get('/sync', notYet('GET /sync'))
  authed.post('/sync', notYet('POST /sync'))
  authed.get('/export', notYet('GET /export'))
  authed.post('/import-json', notYet('POST /import-json'))
  authed.get('/whoami', (c) => c.json({ user_id: c.get('userId') }))
  app.route('/', authed)

  return app
}
