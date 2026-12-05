import type { LibraryRecord } from '@tl/core'
import type { Album, Paging, Playlist, SavedAlbum } from '@tl/spotify'
import { db } from '../../data/db-instance'
import type { FindSource } from './source'

/**
 * A pretend Spotify account for `?demo`: what the demo room holds, plus albums saved but not yet
 * brought in, a few playlists, and catalog-only albums for search. Covers are generated
 * placeholders marked DEMO, clearly not real artwork. Saves are kept in localStorage.
 */

type Entry = [title: string, artist: string, year: number]

/** Saved on Spotify, not in the demo room. */
const SAVED_EXTRA: Entry[] = [
  ['Heaven or Las Vegas', 'Cocteau Twins', 1990],
  ['Bitches Brew', 'Miles Davis', 1970],
  ['Ágætis byrjun', 'Sigur Rós', 1999],
  ['Vespertine', 'Björk', 2001],
  ['OK Computer', 'Radiohead', 1997],
  ['Twin Fantasy', 'Car Seat Headrest', 2018],
  ['Since I Left You', 'The Avalanches', 2000],
  ['Titanic Rising', 'Weyes Blood', 2019],
  ['Spirit of Eden', 'Talk Talk', 1988],
  ['Madvillainy', 'Madvillain', 2004],
  ['Ys', 'Joanna Newsom', 2006],
  ['Pet Sounds', 'The Beach Boys', 1966],
]

/** Only findable by search. */
const CATALOG: Entry[] = [
  ['Process', 'Sampha', 2017],
  ['Fragments', 'Bonobo', 2022],
  ['Utopia', 'Björk', 2017],
  ['Kid A', 'Radiohead', 2000],
  ['A Moon Shaped Pool', 'Radiohead', 2016],
  ['Hejira', 'Joni Mitchell', 1976],
  ['Court and Spark', 'Joni Mitchell', 1974],
  ['Channel Orange', 'Frank Ocean', 2012],
  ['Seven Psalms', 'Nick Cave', 2022],
  ['Sometimes I Might Be Introvert', 'Little Simz', 2021],
  ['Stranger in the Alps', 'Phoebe Bridgers', 2017],
  ['Crush', 'Floating Points', 2019],
]

const PLAYLISTS: [title: string, owner: string][] = [
  ['Road trip ’24', 'Demo listener'],
  ['Kitchen dancing', 'Demo listener'],
  ['Rainy commute', 'Demo listener'],
]

const HUES = [24, 210, 150, 50, 290, 190, 340, 100]
const slug = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9]+/g, '')
    .slice(0, 18)

function demoCover(seed: number, title: string): string {
  const h = HUES[seed % HUES.length] as number
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect width="100" height="100" fill="hsl(${h} 40% 34%)"/><rect x="${18 + (seed % 5) * 6}" y="${16 + (seed % 3) * 9}" width="44" height="44" rx="22" fill="hsl(${(h + 60) % 360} 65% 66%)"/><text x="6" y="94" font-family="sans-serif" font-size="7" fill="#fff" opacity=".8">DEMO · ${title.replace(/[<&>]/g, '')}</text></svg>`
  return `data:image/svg+xml,${encodeURIComponent(svg)}`
}

function entryAlbum([title, artist, year]: Entry, i: number): Album {
  const id = `demox${slug(title)}`
  return {
    id,
    uri: `spotify:album:${id}`,
    name: title,
    album_type: 'album',
    artists: [{ id: slug(artist), name: artist, uri: `spotify:artist:${slug(artist)}` }],
    images: [{ url: demoCover(i + 3, title), width: 300, height: 300 }],
    release_date: String(year),
    release_date_precision: 'year',
    total_tracks: 9,
  }
}

function entryPlaylist([title, owner]: [string, string], i: number): Playlist {
  const id = `demop${slug(title)}`
  return {
    id,
    uri: `spotify:playlist:${id}`,
    name: title,
    description: null,
    images: i === 0 ? null : [{ url: demoCover(i + 11, title), width: 300, height: 300 }],
    owner: { id: 'demo', display_name: owner },
    collaborative: false,
    snapshot_id: 's1',
  }
}

function recordAlbum(r: LibraryRecord): Album {
  const id = r.id.split(':').pop() as string
  return {
    id,
    uri: r.id,
    name: r.title,
    album_type: 'album',
    artists: [{ id: slug(r.artist), name: r.artist, uri: `spotify:artist:${slug(r.artist)}` }],
    images: r.cover_url ? [{ url: r.cover_url, width: 300, height: 300 }] : [],
    release_date: String(r.year_original ?? 2000),
    release_date_precision: 'year',
    total_tracks: 9,
  }
}

function recordPlaylist(r: LibraryRecord): Playlist {
  return {
    id: r.id.split(':').pop() as string,
    uri: r.id,
    name: r.title,
    description: null,
    images: r.cover_url ? [{ url: r.cover_url, width: 300, height: 300 }] : null,
    owner: { id: 'demo', display_name: r.artist },
    collaborative: false,
    snapshot_id: 's1',
  }
}

const extraAlbums = SAVED_EXTRA.map(entryAlbum)
const catalogAlbums = CATALOG.map((e, i) => entryAlbum(e, i + SAVED_EXTRA.length))
const demoPlaylists = PLAYLISTS.map(entryPlaylist)

const SAVED_KEY = 'tl-demo-saved'
const savedUris = (): Set<string> => {
  try {
    return new Set(JSON.parse(localStorage.getItem(SAVED_KEY) ?? '[]') as string[])
  } catch {
    return new Set()
  }
}

async function* onePage<T>(all: T[], offset = 0): AsyncGenerator<Paging<T>> {
  const items = all.slice(offset)
  yield { items, next: null, total: all.length, limit: Math.max(items.length, 1), offset }
}

/** Everything the demo account has saved: the room's own records, the extras, and later saves. */
async function savedNow() {
  const records = await db.records.filter((r) => r.status !== 'gone').toArray()
  const saved = savedUris()
  const albums = new Map<string, Album>()
  const playlists = new Map<string, Playlist>()
  for (const r of records)
    if (r.kind === 'album') albums.set(r.id, recordAlbum(r))
    else playlists.set(r.id, recordPlaylist(r))
  for (const a of [...extraAlbums, ...catalogAlbums.filter((a) => saved.has(a.uri))])
    if (!albums.has(a.uri)) albums.set(a.uri, a)
  for (const p of demoPlaylists) if (!playlists.has(p.uri)) playlists.set(p.uri, p)
  return { albums: [...albums.values()], playlists: [...playlists.values()] }
}

const DAY = 86_400_000
/** A stable fake "saved at" time: the room's records keep theirs, extras are recent. */
async function savedAt(a: Album, i: number): Promise<string> {
  const r = await db.records.get(a.uri)
  return new Date(r?.added_at ?? Date.now() - (i + 1) * DAY).toISOString()
}

export const demoSource: FindSource = {
  demo: true,
  async *savedAlbums(offset) {
    const { albums } = await savedNow()
    const items: SavedAlbum[] = await Promise.all(
      albums.map(async (album, i) => ({ added_at: await savedAt(album, i), album })),
    )
    items.sort((a, b) => b.added_at.localeCompare(a.added_at))
    yield* onePage(items, offset)
  },
  async *playlists(offset) {
    yield* onePage((await savedNow()).playlists, offset)
  },
  async search(q, offset) {
    const { albums, playlists } = await savedNow()
    const pool = new Map<string, Album>()
    for (const a of [...albums, ...catalogAlbums]) pool.set(a.uri, a)
    const artistOnly = /^artist:"(.+)"$/.exec(q.trim())
    const needle = (artistOnly?.[1] ?? q).trim().toLowerCase()
    const hit = (text: string) => text.toLowerCase().includes(needle)
    const albumHits = [...pool.values()].filter((a) =>
      artistOnly
        ? a.artists.some((x) => x.name.toLowerCase() === needle)
        : hit(`${a.name} ${a.artists[0]?.name}`),
    )
    const listHits = artistOnly ? [] : playlists.filter((p) => hit(p.name))
    const page = <T>(items: T[]): Paging<T> => ({
      items: items.slice(offset, offset + 10),
      total: items.length,
      limit: 10,
      offset,
      next: offset + 10 < items.length ? 'more' : null,
    })
    return { albums: page(albumHits), playlists: page(listHits) }
  },
  async saveToLibrary(uris) {
    const saved = savedUris()
    for (const u of uris) saved.add(u)
    localStorage.setItem(SAVED_KEY, JSON.stringify([...saved]))
  },
}
