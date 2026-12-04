import { beforeEach, describe, expect, test } from 'vitest'
import { createApp } from './app'
import { clearAuthCache } from './auth'
import type { Env } from './env'

const okDb = { prepare: () => ({ first: async () => ({ ok: 1 }) }) } as unknown as D1Database
const brokenDb = {
  prepare: () => ({
    first: async () => {
      throw new Error('down')
    },
  }),
} as unknown as D1Database

const env = (over: Partial<Env> = {}): Env => ({
  DB: okDb,
  ALLOWED_ORIGINS: 'https://bobmoonbird.github.io,http://127.0.0.1:5173',
  ALLOWED_SPOTIFY_IDS: 'boris',
  ...over,
})

function spotifyMe(ids: Record<string, string>) {
  let calls = 0
  const fetch = (async (_url: string, init?: RequestInit) => {
    calls++
    const token = String((init?.headers as Record<string, string> | undefined)?.Authorization ?? '').slice(7)
    const id = ids[token]
    return id ? Response.json({ id }) : new Response(null, { status: 401 })
  }) as typeof globalThis.fetch
  return { fetch, calls: () => calls }
}

beforeEach(() => clearAuthCache())

describe('GET /health', () => {
  test('reports the database as reachable', async () => {
    const res = await createApp().request('/health', {}, env())
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ ok: true, db: true })
  })

  test('503 when D1 is down', async () => {
    const res = await createApp().request('/health', {}, env({ DB: brokenDb }))
    expect(res.status).toBe(503)
  })
})

describe('CORS', () => {
  test('allows the GitHub Pages origin', async () => {
    const res = await createApp().request(
      '/sync',
      {
        method: 'OPTIONS',
        headers: { Origin: 'https://bobmoonbird.github.io', 'Access-Control-Request-Method': 'GET' },
      },
      env(),
    )
    expect(res.headers.get('Access-Control-Allow-Origin')).toBe('https://bobmoonbird.github.io')
    expect(res.headers.get('Access-Control-Allow-Headers')).toContain('Authorization')
  })

  test('does not allow other origins', async () => {
    const res = await createApp().request('/health', { headers: { Origin: 'https://evil.example' } }, env())
    expect(res.headers.get('Access-Control-Allow-Origin')).toBeNull()
  })
})

describe('auth', () => {
  test('401 without a token', async () => {
    expect((await createApp().request('/sync', {}, env())).status).toBe(401)
  })

  test('401 when Spotify rejects the token', async () => {
    const { fetch } = spotifyMe({})
    const res = await createApp({ fetch }).request(
      '/sync',
      { headers: { Authorization: 'Bearer bad' } },
      env(),
    )
    expect(res.status).toBe(401)
  })

  test('403 for a Spotify user not on the allowlist', async () => {
    const { fetch } = spotifyMe({ t1: 'stranger' })
    const res = await createApp({ fetch }).request(
      '/whoami',
      { headers: { Authorization: 'Bearer t1' } },
      env(),
    )
    expect(res.status).toBe(403)
  })

  test('allowed user passes; /me is cached for 10 minutes', async () => {
    let now = 1_000
    const me = spotifyMe({ t1: 'boris' })
    const app = createApp({ fetch: me.fetch, now: () => now })
    const call = () => app.request('/whoami', { headers: { Authorization: 'Bearer t1' } }, env())
    expect(await (await call()).json()).toEqual({ user_id: 'boris' })
    await call()
    expect(me.calls()).toBe(1)
    now += 10 * 60 * 1000 + 1
    await call()
    expect(me.calls()).toBe(2)
  })

  test('M2 routes answer 501 for now', async () => {
    const { fetch } = spotifyMe({ t1: 'boris' })
    const app = createApp({ fetch })
    for (const [method, path] of [
      ['GET', '/sync'],
      ['POST', '/sync'],
      ['GET', '/export'],
      ['POST', '/import-json'],
    ] as const) {
      const res = await app.request(path, { method, headers: { Authorization: 'Bearer t1' } }, env())
      expect(res.status).toBe(501)
    }
  })
})
