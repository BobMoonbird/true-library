import type { PlayTarget, SpotifyClient } from './client'
import { NoActiveDeviceError } from './client'
import type { PlaybackState } from './types'

/** Something on a shelf or in a Stack that can be played: an album or a playlist, by Spotify URI. */
export interface Playable {
  uri: string
}

export interface NowPlaying {
  is_playing: boolean
  track_uri: string | null
  track_name: string | null
  /** Artists of the current track, joined with ", ". */
  artist_name: string | null
  context_uri: string | null
  /** The current track's album; tells which record plays when the context is a track list. */
  album_uri: string | null
  progress_ms: number | null
  duration_ms: number | null
  device_name: string | null
}

export type Unsubscribe = () => void

/** Minimal observable so the app can bridge to Zustand or React without a dependency. */
export interface Observable<T> {
  subscribe(listener: (value: T) => void): Unsubscribe
}

/** What happened when a Stack started; `skipped` lists items that could not be expanded to tracks. */
export interface PlayResult {
  skipped: string[]
}

/** One interface for both adapters (docs/04, "Player adapters"). */
export interface Player {
  readonly kind: 'remote' | 'sdk'
  /** Play one album/playlist, or a Stack (several, in order) starting at item `startAt`. */
  play(items: readonly Playable[], startAt?: number): Promise<PlayResult>
  /** Play one album/playlist starting at a given track (tapping a track in the track list). */
  playFrom(contextUri: string, trackUri: string): Promise<void>
  /** Continue where playback paused. */
  resume(): Promise<void>
  pause(): Promise<void>
  next(): Promise<void>
  previous(): Promise<void>
  state$: Observable<NowPlaying | null>
}

export function toNowPlaying(s: PlaybackState | null): NowPlaying | null {
  if (!s) return null
  return {
    is_playing: s.is_playing,
    track_uri: s.item?.uri ?? null,
    track_name: s.item?.name ?? null,
    artist_name: s.item?.artists?.map((a) => a.name).join(', ') || null,
    context_uri: s.context?.uri ?? null,
    album_uri: s.item?.album?.uri ?? null,
    progress_ms: s.progress_ms,
    duration_ms: s.item?.duration_ms ?? null,
    device_name: s.device?.name ?? null,
  }
}

export interface StackStrategy {
  /**
   * Most track URIs sent in one play call; the rest are added with the queue endpoint.
   * The real limit is measured in spike S2 (ADR-003); until then stay conservative.
   */
  maxUrisPerPlay: number
}

export const DEFAULT_STACK_STRATEGY: StackStrategy = { maxUrisPerPlay: 100 }

const idOf = (uri: string) => uri.split(':')[2] ?? ''

/**
 * Remote control of the user's Spotify app through /me/player (the phone default).
 * One item plays by context_uri (keeps Spotify's album/playlist context). A Stack is flattened to
 * track URIs: albums via /albums/{id}/tracks, playlists via /playlists/{id}/items. Playlists the
 * user doesn't own can't be expanded since Feb 2026, so they are skipped in a multi-item Stack.
 *
 * Caveat for the multi-item path (until spike S2 / ADR-003): Spotify plays its user queue before
 * the rest of the current context, so overflow tracks added with /me/player/queue cut in after the
 * current track. The app therefore plays a Stack one record at a time (see apps/web player).
 */
export class RemoteSpotifyPlayer implements Player {
  readonly kind: 'remote' | 'sdk' = 'remote'
  readonly state$: Observable<NowPlaying | null>

  constructor(
    protected readonly client: SpotifyClient,
    protected readonly opts: {
      strategy?: StackStrategy
      pollMs?: number
      deviceId?: () => string | undefined
      /** The chosen device is gone (404 with its device_id); the command was retried without it. */
      onDeviceLost?: () => void
    } = {},
  ) {
    this.state$ = pollingState(() => this.client.playbackState().then(toNowPlaying), opts.pollMs ?? 5000)
  }

  protected device(): string | undefined {
    return this.opts.deviceId?.()
  }

  /**
   * Run a player command on the chosen device. If Spotify says that device is gone (the app
   * restarted and got a new id), forget it and try once more on whatever device is active (#59).
   */
  protected async onDevice<T>(command: (deviceId: string | undefined) => Promise<T>): Promise<T> {
    const deviceId = this.device()
    try {
      return await command(deviceId)
    } catch (e) {
      if (!(e instanceof NoActiveDeviceError) || deviceId === undefined) throw e
      this.opts.onDeviceLost?.()
      return command(undefined)
    }
  }

  async play(items: readonly Playable[], startAt = 0): Promise<PlayResult> {
    const list = items.slice(startAt)
    const first = list[0]
    if (!first) return { skipped: [] }
    if (list.length === 1) {
      await this.onDevice((d) => this.client.play({ context_uri: first.uri }, d))
      return { skipped: [] }
    }

    const skipped: string[] = []
    const uris: string[] = []
    for (const item of list) {
      try {
        uris.push(...(await this.tracksOf(item.uri)))
      } catch (e) {
        if (e instanceof NoActiveDeviceError) throw e
        skipped.push(item.uri)
      }
    }
    if (uris.length === 0) return { skipped }

    const max = (this.opts.strategy ?? DEFAULT_STACK_STRATEGY).maxUrisPerPlay
    const target: PlayTarget = { uris: uris.slice(0, max) }
    await this.onDevice((d) => this.client.play(target, d))
    for (const uri of uris.slice(max)) await this.client.queue(uri, this.device())
    return { skipped }
  }

  private tracksOf(uri: string): Promise<string[]> {
    const [, type] = uri.split(':')
    if (type === 'album') return this.client.albumTrackUris(idOf(uri))
    if (type === 'playlist') return this.client.playlistTrackUris(idOf(uri))
    if (type === 'track') return Promise.resolve([uri])
    return Promise.reject(new Error(`Can't play ${uri}`))
  }

  playFrom(contextUri: string, trackUri: string): Promise<void> {
    return this.onDevice((d) => this.client.play({ context_uri: contextUri, offset: { uri: trackUri } }, d))
  }
  resume(): Promise<void> {
    return this.onDevice((d) => this.client.resume(d))
  }
  pause(): Promise<void> {
    return this.onDevice((d) => this.client.pause(d))
  }
  next(): Promise<void> {
    return this.onDevice((d) => this.client.next(d))
  }
  previous(): Promise<void> {
    return this.onDevice((d) => this.client.previous(d))
  }
}

/**
 * Desktop turntable: Web Playback SDK in the tab. Stub until spike S2: it behaves exactly like the
 * remote player (silent fallback, as the plan requires when the SDK can't load). The real version
 * loads the SDK, gets its device id and targets every call at it.
 */
export class SdkPlayer extends RemoteSpotifyPlayer {
  override readonly kind: 'remote' | 'sdk' = 'sdk'
}

/** Polls while anyone is subscribed; stops when the last listener leaves. Errors emit null. */
export function pollingState<T>(load: () => Promise<T | null>, everyMs: number): Observable<T | null> {
  const listeners = new Set<(v: T | null) => void>()
  let timer: ReturnType<typeof setInterval> | undefined
  const tick = () =>
    load()
      .catch(() => null)
      .then((v) => {
        for (const l of listeners) l(v)
      })
  return {
    subscribe(listener) {
      listeners.add(listener)
      if (listeners.size === 1) {
        void tick()
        timer = setInterval(tick, everyMs)
      }
      return () => {
        listeners.delete(listener)
        if (listeners.size === 0 && timer !== undefined) {
          clearInterval(timer)
          timer = undefined
        }
      }
    },
  }
}

/** Deep link that wakes the Spotify app when no device is active. */
export const SPOTIFY_APP_LINK = 'spotify:'
