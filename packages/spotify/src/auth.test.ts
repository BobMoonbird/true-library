import { HttpResponse, http } from 'msw'
import { setupServer } from 'msw/node'
import { afterAll, afterEach, beforeAll, describe, expect, test } from 'vitest'
import { AuthError, memoryAuthStore, SpotifyAuth } from './auth'
import { challengeFor } from './pkce'

const TOKEN_URL = 'https://accounts.spotify.com/api/token'
const server = setupServer()
beforeAll(() => server.listen({ onUnhandledFrame: 'error' }))
afterEach(() => server.resetHandlers())
afterAll(() => server.close())

const REDIRECT = 'http://127.0.0.1:5173/'
const make = (store = memoryAuthStore(), now = () => 1_000_000) =>
  new SpotifyAuth({ clientId: 'cid', redirectUri: REDIRECT, store, now })

describe('PKCE', () => {
  test('challenge is the base64url SHA-256 of the verifier (RFC 7636 appendix B)', async () => {
    expect(await challengeFor('dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk')).toBe(
      'E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM',
    )
  })

  test('beginLogin builds the authorize URL and remembers the verifier', async () => {
    const store = memoryAuthStore()
    const url = new URL(await make(store).beginLogin())
    const pending = await store.getPending()
    expect(url.origin + url.pathname).toBe('https://accounts.spotify.com/authorize')
    expect(url.searchParams.get('redirect_uri')).toBe(REDIRECT)
    expect(url.searchParams.get('code_challenge_method')).toBe('S256')
    expect(url.searchParams.get('code_challenge')).toBe(await challengeFor(pending?.verifier ?? ''))
    expect(url.searchParams.get('state')).toBe(pending?.state)
    expect(url.searchParams.get('scope')).toContain('user-library-read')
    expect(url.searchParams.get('scope')).toContain('streaming')
  })
})

describe('completeLogin', () => {
  test('exchanges the code, stores tokens and returns a clean URL', async () => {
    const store = memoryAuthStore({ pending: { verifier: 'v'.repeat(64), state: 'st', created_at: 0 } })
    let sent: URLSearchParams | undefined
    server.use(
      http.post(TOKEN_URL, async ({ request }) => {
        sent = new URLSearchParams(await request.text())
        return HttpResponse.json({ access_token: 'A1', refresh_token: 'R1', expires_in: 3600, scope: 's' })
      }),
    )
    const clean = await make(store).completeLogin(`${REDIRECT}?code=C&state=st#/room`)
    expect(clean).toBe(`${REDIRECT}#/room`)
    expect(sent?.get('code_verifier')).toBe('v'.repeat(64))
    expect(sent?.get('redirect_uri')).toBe(REDIRECT)
    expect(sent?.has('client_secret')).toBe(false)
    expect(await store.getTokens()).toEqual({
      access_token: 'A1',
      refresh_token: 'R1',
      expires_at: 1_000_000 + 3_600_000,
      scope: 's',
    })
    expect(await store.getPending()).toBeNull()
  })

  test('returns null when the URL is not a callback', async () => {
    expect(await make().completeLogin(`${REDIRECT}#/room`)).toBeNull()
  })

  test('rejects a state mismatch', async () => {
    const store = memoryAuthStore({ pending: { verifier: 'v'.repeat(64), state: 'st', created_at: 0 } })
    await expect(make(store).completeLogin(`${REDIRECT}?code=C&state=evil`)).rejects.toMatchObject({
      code: 'state-mismatch',
    })
  })

  test('reports a denied login', async () => {
    await expect(make().completeLogin(`${REDIRECT}?error=access_denied&state=x`)).rejects.toBeInstanceOf(
      AuthError,
    )
  })
})

describe('accessToken', () => {
  const tokens = (expires_at: number) => ({
    access_token: 'old',
    refresh_token: 'R1',
    expires_at,
    scope: 's',
  })

  test('returns the stored token when it is not close to expiry', async () => {
    const auth = make(memoryAuthStore({ tokens: tokens(1_000_000 + 10 * 60_000) }))
    expect(await auth.accessToken()).toBe('old')
  })

  test('refreshes within 5 minutes of expiry, once for concurrent callers, keeping the refresh token', async () => {
    const store = memoryAuthStore({ tokens: tokens(1_000_000 + 60_000) })
    let calls = 0
    server.use(
      http.post(TOKEN_URL, () => {
        calls++
        return HttpResponse.json({ access_token: 'new', expires_in: 3600, scope: 's' })
      }),
    )
    const auth = make(store)
    expect(await Promise.all([auth.accessToken(), auth.accessToken(), auth.accessToken()])).toEqual([
      'new',
      'new',
      'new',
    ])
    expect(calls).toBe(1)
    expect((await store.getTokens())?.refresh_token).toBe('R1')
  })

  test('signs out when the refresh token is rejected', async () => {
    const store = memoryAuthStore({ tokens: tokens(0) })
    server.use(http.post(TOKEN_URL, () => HttpResponse.json({ error: 'invalid_grant' }, { status: 400 })))
    await expect(make(store).accessToken()).rejects.toMatchObject({ code: 'refresh-failed' })
    expect(await store.getTokens()).toBeNull()
  })

  test('throws when not signed in', async () => {
    await expect(make().accessToken()).rejects.toMatchObject({ code: 'not-signed-in' })
  })
})
