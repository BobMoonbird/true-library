/** The parts of Spotify's objects True Library reads (Web API after the Feb 2026 changes). */

export interface Image {
  url: string
  width: number | null
  height: number | null
}

export interface ArtistRef {
  id: string
  name: string
  uri: string
}

export interface Paging<T> {
  items: T[]
  next: string | null
  total: number
  limit: number
  offset: number
}

export interface SimplifiedTrack {
  id: string
  uri: string
  name: string
  duration_ms: number
  track_number: number
  disc_number: number
  artists: ArtistRef[]
}

export interface Album {
  id: string
  uri: string
  name: string
  album_type: 'album' | 'single' | 'compilation'
  artists: ArtistRef[]
  images: Image[]
  release_date: string
  release_date_precision: 'year' | 'month' | 'day'
  total_tracks: number
  /** Removed in Feb 2026, restored in March 2026; treat as optional. */
  external_ids?: { upc?: string; ean?: string }
  tracks?: Paging<SimplifiedTrack>
}

export interface SavedAlbum {
  added_at: string
  album: Album
}

export interface Playlist {
  id: string
  uri: string
  name: string
  description: string | null
  images: Image[] | null
  owner: { id: string; display_name: string | null }
  collaborative: boolean
  snapshot_id: string
  /** Only for playlists the user owns or collaborates on (Feb 2026). */
  items?: { total: number; href: string }
}

export interface PlaylistItem {
  added_at: string
  item: (SimplifiedTrack & { type: 'track' | 'episode' }) | null
}

export interface User {
  id: string
  display_name: string | null
  uri: string
  images?: Image[]
}

export interface Device {
  id: string | null
  name: string
  type: string
  is_active: boolean
  is_restricted: boolean
  volume_percent: number | null
}

export interface PlaybackState {
  device: Device
  is_playing: boolean
  progress_ms: number | null
  context: { uri: string; type: string } | null
  item: (SimplifiedTrack & { album?: Album }) | null
}

/** GET /search: one Paging per requested type. */
export interface SearchResults {
  albums?: Paging<Album>
  playlists?: Paging<Playlist>
}
