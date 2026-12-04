import { type RequestOptions, SpotifyApiError, type SpotifyHttp } from './http'
import type {
  Device,
  Paging,
  PlaybackState,
  Playlist,
  PlaylistItem,
  SavedAlbum,
  SimplifiedTrack,
  User,
} from './types'

export class NoActiveDeviceError extends Error {
  constructor() {
    super('No active Spotify device')
    this.name = 'NoActiveDeviceError'
  }
}

export type PlayTarget =
  | { context_uri: string; offset?: { uri: string } | { position: number } }
  | { uris: string[]; offset?: { position: number } }

/** Typed calls to the Spotify Web API. Every call goes through one SpotifyHttp queue. */
export class SpotifyClient {
  constructor(private readonly http: SpotifyHttp) {}

  me(): Promise<User> {
    return this.http.request('/me')
  }

  /** Every page of a paged endpoint, following `next`. */
  async *pages<T>(path: string, query: RequestOptions['query'] = {}): AsyncGenerator<Paging<T>> {
    let page = await this.http.request<Paging<T>>(path, { query })
    yield page
    while (page.next) {
      page = await this.http.request<Paging<T>>(page.next)
      yield page
    }
  }

  /** Saved albums, newest first, 50 per page. Each album includes its first page of tracks. */
  savedAlbums(): AsyncGenerator<Paging<SavedAlbum>> {
    return this.pages<SavedAlbum>('/me/albums', { limit: 50 })
  }

  /** The user's playlists (owned and followed), 50 per page. */
  playlists(): AsyncGenerator<Paging<Playlist>> {
    return this.pages<Playlist>('/me/playlists', { limit: 50 })
  }

  async albumTrackUris(albumId: string): Promise<string[]> {
    return (await this.albumTracks(albumId)).map((t) => t.uri)
  }

  /** Every track of an album, in order (for the track list and the side B pause). */
  async albumTracks(albumId: string): Promise<SimplifiedTrack[]> {
    const out: SimplifiedTrack[] = []
    for await (const p of this.pages<SimplifiedTrack>(`/albums/${albumId}/tracks`, { limit: 50 }))
      out.push(...p.items)
    return out
  }

  /** Tracks of a playlist the user owns or collaborates on. Others return 403 (Feb 2026). */
  async playlistTracks(playlistId: string): Promise<SimplifiedTrack[]> {
    const out: SimplifiedTrack[] = []
    for await (const p of this.pages<PlaylistItem>(`/playlists/${playlistId}/items`, { limit: 50 }))
      for (const i of p.items) if (i.item?.type === 'track') out.push(i.item)
    return out
  }

  /** Track URIs of a playlist the user owns or collaborates on. Others return 403 (Feb 2026). */
  async playlistTrackUris(playlistId: string): Promise<string[]> {
    const out: string[] = []
    for await (const p of this.pages<PlaylistItem>(`/playlists/${playlistId}/items`, { limit: 50 }))
      for (const i of p.items) if (i.item?.type === 'track') out.push(i.item.uri)
    return out
  }

  async devices(): Promise<Device[]> {
    return (await this.http.request<{ devices: Device[] }>('/me/player/devices')).devices
  }

  /** Current playback, or null when nothing is active (204). */
  async playbackState(): Promise<PlaybackState | null> {
    return (await this.http.request<PlaybackState | undefined>('/me/player')) ?? null
  }

  play(target: PlayTarget, deviceId?: string): Promise<void> {
    return this.player('PUT', '/me/player/play', { body: target, query: { device_id: deviceId } })
  }

  /** Resume where playback paused (play with no body). */
  resume(deviceId?: string): Promise<void> {
    return this.player('PUT', '/me/player/play', { query: { device_id: deviceId } })
  }

  pause(deviceId?: string): Promise<void> {
    return this.player('PUT', '/me/player/pause', { query: { device_id: deviceId } })
  }

  next(deviceId?: string): Promise<void> {
    return this.player('POST', '/me/player/next', { query: { device_id: deviceId } })
  }

  previous(deviceId?: string): Promise<void> {
    return this.player('POST', '/me/player/previous', { query: { device_id: deviceId } })
  }

  queue(uri: string, deviceId?: string): Promise<void> {
    return this.player('POST', '/me/player/queue', { query: { uri, device_id: deviceId } })
  }

  transfer(deviceId: string, play = true): Promise<void> {
    return this.player('PUT', '/me/player', { body: { device_ids: [deviceId], play } })
  }

  private async player(
    method: 'PUT' | 'POST',
    path: string,
    o: Omit<RequestOptions, 'method'>,
  ): Promise<void> {
    try {
      await this.http.request(path, { ...o, method })
    } catch (e) {
      if (e instanceof SpotifyApiError && e.status === 404 && (e.reason === 'NO_ACTIVE_DEVICE' || !e.reason))
        throw new NoActiveDeviceError()
      throw e
    }
  }
}
