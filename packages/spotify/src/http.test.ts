import { HttpResponse, http } from 'msw'
import { setupServer } from 'msw/node'
import { afterAll, afterEach, beforeAll, describe, expect, test } from 'vitest'
import { SpotifyApiError, SpotifyHttp } from './http'

const API = 'https://api.spotify.com/v1'
const server = setupServer()
beforeAll(() => server.listen({ onUnhandledFrame: 'error' }))
afterEach(() => server.resetHandlers())
afterAll(() => server.close())

function make(extra: Partial<ConstructorParameters<typeof SpotifyHttp>[0]> = {}) {
  const slept: number[] = []
  const tokens: boolean[] = []
  const h = new SpotifyHttp({
    token: async (force) => {
      tokens.push(!!force)
      return force ? 'fresh' : 'stale'
    },
    sleep: async (ms) => {
      slept.push(ms)
    },
    ...extra,
  })
  return { h, slept, tokens }
}

describe('SpotifyHttp', () => {
  test('sends the bearer token and query, parses JSON', async () => {
    server.use(
      http.get(`${API}/me/albums`, ({ request }) => {
        const u = new URL(request.url)
        return HttpResponse.json({
          auth: request.headers.get('authorization'),
          limit: u.searchParams.get('limit'),
        })
      }),
    )
    const { h } = make()
    expect(await h.request('/me/albums', { query: { limit: 50, offset: undefined } })).toEqual({
      auth: 'Bearer stale',
      limit: '50',
    })
  })

  test('honours 429 Retry-After, then succeeds', async () => {
    let n = 0
    server.use(
      http.get(`${API}/me`, () =>
        ++n === 1
          ? new HttpResponse(null, { status: 429, headers: { 'Retry-After': '3' } })
          : HttpResponse.json({ id: 'u' }),
      ),
    )
    const { h, slept } = make()
    expect(await h.request('/me')).toEqual({ id: 'u' })
    expect(slept).toEqual([3000])
  })

  test('on 401 refreshes the token once and retries', async () => {
    server.use(
      http.get(`${API}/me`, ({ request }) =>
        request.headers.get('authorization') === 'Bearer fresh'
          ? HttpResponse.json({ id: 'u' })
          : new HttpResponse(null, { status: 401 }),
      ),
    )
    const { h, tokens } = make()
    expect(await h.request('/me')).toEqual({ id: 'u' })
    expect(tokens).toEqual([false, true])
  })

  test('retries 5xx with back-off, then throws a typed error', async () => {
    server.use(
      http.get(`${API}/me`, () =>
        HttpResponse.json({ error: { status: 503, message: 'down' } }, { status: 503 }),
      ),
    )
    const { h, slept } = make()
    const err = (await h.request('/me').catch((e: unknown) => e)) as SpotifyApiError
    expect(err).toBeInstanceOf(SpotifyApiError)
    expect(err.status).toBe(503)
    expect(slept).toEqual([500, 1000, 2000])
  })

  test('204 resolves to undefined', async () => {
    server.use(http.put(`${API}/me/player/pause`, () => new HttpResponse(null, { status: 204 })))
    expect(await make().h.request('/me/player/pause', { method: 'PUT' })).toBeUndefined()
  })

  test('keeps at most 4 requests in flight', async () => {
    let inFlight = 0
    let peak = 0
    server.use(
      http.get(`${API}/albums/:id`, async () => {
        inFlight++
        peak = Math.max(peak, inFlight)
        await new Promise((r) => setTimeout(r, 10))
        inFlight--
        return HttpResponse.json({})
      }),
    )
    const { h } = make()
    await Promise.all(Array.from({ length: 12 }, (_, i) => h.request(`/albums/${i}`)))
    expect(peak).toBe(4)
  })
})
