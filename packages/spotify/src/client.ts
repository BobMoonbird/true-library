import { type RequestOptions, SpotifyApiError, type SpotifyHttp } from './http'
import type {
  Device,
  Paging,
  PlaybackState,
  Playlist,
  PlaylistItem,
  SavedAlbum,
  SearchResults,
  SimplifiedTrack,
  User,
} from './types'

/** Spotify caps search pages at 10 since February 2026 (default 5). Page with `offset`. */
export const SEARCH_PAGE = 10

/** PUT /me/library takes at most 40 URIs per call. */
const SAVE_BATCH = 40

export class NoActiveDeviceError extends Error {
  constructor(readonly spotifyError?: SpotifyApiError) {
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

  /**
   * Catalog search for albums and playlists, one page of each (at most 10). Spotify sometimes
   * returns null entries in `playlists.items`; those are dropped here.
   */
  async search(
    q: string,
    opts: { types?: ('album' | 'playlist')[]; offset?: number; limit?: number } = {},
  ): Promise<SearchResults> {
    const res = await this.http.request<SearchResults>('/search', {
      query: {
        q,
        type: (opts.types ?? ['album', 'playlist']).join(','),
        limit: Math.min(opts.limit ?? SEARCH_PAGE, SEARCH_PAGE),
        offset: opts.offset ?? 0,
      },
    })
    if (res.playlists)
      res.playlists = { ...res.playlists, items: res.playlists.items.filter((p) => p !== null) }
    if (res.albums) res.albums = { ...res.albums, items: res.albums.items.filter((a) => a !== null) }
    return res
  }

  /** Save albums (or follow playlists) in the user's Spotify library, 40 URIs per call. */
  async saveToLibrary(uris: readonly string[]): Promise<void> {
    for (let i = 0; i < uris.length; i += SAVE_BATCH)
      await this.http.request('/me/library', {
        method: 'PUT',
        query: { uris: uris.slice(i, i + SAVE_BATCH).join(',') },
      })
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
      // 404 from a player command: no active device, or the device_id we sent is gone
      // ("Device not found", e.g. the Spotify app restarted). RemoteSpotifyPlayer retries the
      // second case without a device id.
      if (e instanceof SpotifyApiError && e.status === 404) throw new NoActiveDeviceError(e)
      throw e
    }
  }
}
