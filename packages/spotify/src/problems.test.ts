import { HttpResponse, http } from 'msw'
import { setupServer } from 'msw/node'
import { afterAll, afterEach, beforeAll, describe, expect, test } from 'vitest'
import { NoActiveDeviceError, SpotifyClient } from './client'
import { SpotifyHttp } from './http'
import { RemoteSpotifyPlayer } from './player'
import { problemCode, problemOf } from './problems'

const API = 'https://api.spotify.com/v1'
const server = setupServer()
beforeAll(() => server.listen({ onUnhandledFrame: 'error' }))
afterEach(() => server.resetHandlers())
afterAll(() => server.close())

const client = () => new SpotifyClient(new SpotifyHttp({ token: async () => 't', sleep: async () => {} }))

type Command = 'pause' | 'resume' | 'next'
const endpoint: Record<Command, (r: () => Response) => ReturnType<typeof http.put>> = {
  pause: (r) => http.put(`${API}/me/player/pause`, r),
  resume: (r) => http.put(`${API}/me/player/play`, r),
  next: (r) => http.post(`${API}/me/player/next`, r),
}
const commands: Command[] = ['pause', 'resume', 'next']

/** Spotify's player error body. */
const spotifyError = (status: number, message: string, reason?: string) =>
  HttpResponse.json({ error: { status, message, ...(reason ? { reason } : {}) } }, { status })

describe('player commands and what Spotify answers (#59)', () => {
  test.each(commands)('%s: 200 with a text body is success, not an error', async (cmd) => {
    server.use(
      endpoint[cmd](() => new HttpResponse('OK', { status: 200, headers: { 'Content-Type': 'text/plain' } })),
    )
    await expect(new RemoteSpotifyPlayer(client())[cmd]()).resolves.toBeUndefined()
  })

  test.each(commands)('%s: 200 with an empty body is success', async (cmd) => {
    server.use(endpoint[cmd](() => new HttpResponse('', { status: 200 })))
    await expect(new RemoteSpotifyPlayer(client())[cmd]()).resolves.toBeUndefined()
  })

  test.each(commands)('%s: 403 restriction is reported as "restricted" with its code', async (cmd) => {
    server.use(
      endpoint[cmd](() => spotifyError(403, 'Player command failed: Restriction violated', 'UNKNOWN')),
    )
    const e = await new RemoteSpotifyPlayer(client())[cmd]().catch((x: unknown) => x)
    expect(problemOf(e)).toBe('restricted')
    expect(problemCode(e)).toBe('403 UNKNOWN')
  })

  test.each(commands)('%s: 404 for a device that is gone retries once without device_id', async (cmd) => {
    const devices: (string | null)[] = []
    const handler = ({ request }: { request: Request }) => {
      const d = new URL(request.url).searchParams.get('device_id')
      devices.push(d)
      return d ? spotifyError(404, 'Device not found') : new HttpResponse(null, { status: 204 })
    }
    server.use(
      cmd === 'next'
        ? http.post(`${API}/me/player/next`, handler)
        : http.put(`${API}/me/player/${cmd === 'pause' ? 'pause' : 'play'}`, handler),
    )
    let lost = 0
    const p = new RemoteSpotifyPlayer(client(), { deviceId: () => 'old-phone', onDeviceLost: () => lost++ })
    await p[cmd]()
    expect(devices).toEqual(['old-phone', null])
    expect(lost).toBe(1)
  })

  test('404 with no device chosen is still "no active device"', async () => {
    server.use(
      endpoint.pause(() =>
        spotifyError(404, 'Player command failed: No active device found', 'NO_ACTIVE_DEVICE'),
      ),
    )
    const e = await new RemoteSpotifyPlayer(client()).pause().catch((x: unknown) => x)
    expect(e).toBeInstanceOf(NoActiveDeviceError)
    expect(problemOf(e)).toBe('no-device')
  })
})

describe('accounts Spotify won’t serve (#45)', () => {
  test('Premium required', async () => {
    server.use(
      endpoint.resume(() => spotifyError(403, 'Player command failed: Premium required', 'PREMIUM_REQUIRED')),
    )
    const e = await new RemoteSpotifyPlayer(client()).resume().catch((x: unknown) => x)
    expect(problemOf(e)).toBe('premium')
  })

  test('not on the Development Mode allowlist (plain-text 403)', async () => {
    server.use(
      http.get(
        `${API}/me`,
        () =>
          new HttpResponse(
            'Check settings on developer.spotify.com/dashboard, the user may not be registered.',
            {
              status: 403,
            },
          ),
      ),
    )
    const e = await client()
      .me()
      .catch((x: unknown) => x)
    expect(problemOf(e)).toBe('not-allowlisted')
    expect(problemCode(e)).toBe('403')
  })

  test('a network failure is "network"', () => {
    expect(problemOf(new TypeError('Load failed'))).toBe('network')
  })
})
