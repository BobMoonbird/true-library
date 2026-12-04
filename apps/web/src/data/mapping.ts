import { type LibraryRecord, type Millis, type PositionKey, type RecordLink, recordIdFromUri } from '@tl/core'
import type { Image, Playlist, SavedAlbum } from '@tl/spotify'

/** The source fields of a record; placement (shelf_id, position) and notes belong to the user. */
export type SourceFields = Pick<
  LibraryRecord,
  'id' | 'kind' | 'title' | 'artist' | 'upc' | 'isrc_first' | 'cover_url' | 'added_at'
>

/** Spotify lists images widest first; we show the artwork as-is, so take the largest. */
function cover(images: Image[] | null | undefined): string | null {
  return images?.[0]?.url ?? null
}

export function fromSavedAlbum(s: SavedAlbum): SourceFields {
  const a = s.album
  return {
    id: recordIdFromUri(a.uri),
    kind: 'album',
    title: a.name || 'Untitled',
    artist: a.artists.map((x) => x.name).join(', '),
    upc: a.external_ids?.upc ?? null,
    isrc_first: null,
    cover_url: cover(a.images),
    added_at: Date.parse(s.added_at) || 0,
  }
}

/** Playlists carry no "saved at" time; the first time we see one counts as its arrival. */
export function fromPlaylist(p: Playlist, now: Millis): SourceFields {
  return {
    id: recordIdFromUri(p.uri),
    kind: 'mixtape',
    title: p.name || 'Untitled mixtape',
    artist: p.owner.display_name ?? p.owner.id,
    upc: null,
    isrc_first: null,
    cover_url: cover(p.images),
    added_at: now,
  }
}

/** A new record on the table. */
export function newRecord(
  src: SourceFields,
  user_id: string,
  position: PositionKey,
  now: Millis,
): LibraryRecord {
  return {
    ...src,
    user_id,
    year_original: null, // filled from MusicBrainz in M2 (catalog_record)
    status: 'saved',
    shelf_id: null,
    position,
    notes: null,
    updated_at: now,
  }
}

/**
 * An existing record refreshed from the source: metadata may change, placement never does.
 * A record that was `gone` and came back is `saved` again, in the same place.
 */
export function refreshRecord(existing: LibraryRecord, src: SourceFields, now: Millis): LibraryRecord {
  const next: LibraryRecord = {
    ...existing,
    title: src.title,
    artist: src.artist,
    upc: src.upc ?? existing.upc,
    cover_url: src.cover_url,
    added_at: existing.kind === 'album' ? src.added_at : existing.added_at,
    status: 'saved',
  }
  const changed = (Object.keys(next) as (keyof LibraryRecord)[]).some((k) => next[k] !== existing[k])
  return changed ? { ...next, updated_at: now } : existing
}

export function spotifyLink(record_id: string, now: Millis): RecordLink {
  return { record_id, service: 'spotify', uri: record_id, updated_at: now }
}
