import { type LibraryRecord, newId, positionsBetween, type Room, type Shelf } from '@tl/core'
import { setMeta, type WriteContext, writeRows } from './db'
import { db } from './db-instance'

/**
 * A demo library for development, E2E tests and previews without Spotify: open the app with
 * `?demo` (before the #) on an empty library. `?demo=reset` wipes this browser's library first.
 * Covers are generated placeholders, clearly not real artwork. Never used unless asked for.
 */
const SHELVES = ['Late Night', 'Sunday Morning', 'Jazz', 'Loud']
const ALBUMS: [string, string, number][] = [
  ['Blue', 'Joni Mitchell', 1971],
  ['Kind of Blue', 'Miles Davis', 1959],
  ['Getz/Gilberto', 'Stan Getz & João Gilberto', 1964],
  ['Punisher', 'Phoebe Bridgers', 2020],
  ['In Rainbows', 'Radiohead', 2007],
  ['Homogenic', 'Björk', 1997],
  ['Blonde', 'Frank Ocean', 2016],
  ['Pink Moon', 'Nick Drake', 1972],
  ['A Love Supreme', 'John Coltrane', 1965],
  ['Rumours', 'Fleetwood Mac', 1977],
  ['Lahai', 'Sampha', 2023],
  ['Promises', 'Floating Points & Pharoah Sanders', 2021],
  ['Moon Safari', 'Air', 1998],
  ['Remain in Light', 'Talking Heads', 1980],
  ['Mezzanine', 'Massive Attack', 1998],
  ['Hounds of Love', 'Kate Bush', 1985],
  ['Paranoid', 'Black Sabbath', 1970],
  ['Nevermind', 'Nirvana', 1991],
  ['The Köln Concert', 'Keith Jarrett', 1975],
  ['Songs in the Key of Life', 'Stevie Wonder', 1976],
  ['Carrie & Lowell', 'Sufjan Stevens', 2015],
  ['Dummy', 'Portishead', 1994],
  ['Discovery', 'Daft Punk', 2001],
  ['Abbey Road', 'The Beatles', 1969],
]

const HUES = [14, 200, 140, 40, 280, 180, 330, 90]

function demoCover(i: number, title: string): string {
  const h = HUES[i % HUES.length] as number
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect width="100" height="100" fill="hsl(${h} 45% 38%)"/><circle cx="${30 + ((i * 17) % 40)}" cy="${30 + ((i * 29) % 40)}" r="${14 + (i % 4) * 6}" fill="hsl(${(h + 40) % 360} 70% 70%)"/><text x="6" y="94" font-family="sans-serif" font-size="7" fill="#fff" opacity=".8">DEMO · ${title.replace(/[<&>]/g, '')}</text></svg>`
  return `data:image/svg+xml,${encodeURIComponent(svg)}`
}

export async function seedDemoIfAsked(): Promise<void> {
  const flag = new URLSearchParams(location.search).get('demo')
  if (flag === null) return
  if (flag === 'reset') await Promise.all(db.tables.map((t) => t.clear()))
  if ((await db.records.count()) > 0) return
  await seedDemo(Date.now())
}

export async function seedDemo(now: number): Promise<void> {
  const ctx: WriteContext = { user_id: 'demo', device_id: 'dev_demo', now }
  const room: Room = {
    id: newId('room'),
    user_id: 'demo',
    name: 'Living room',
    wallpaper: 'living_room',
    format: 'vinyl',
    wood: 'walnut',
    side_b_pause: true,
    layout: 'covers',
    shelf_frame: 'cabinet',
    shelf_edge: 'standard',
    show_record_names: true,
    updated_at: now,
  }
  const shelfKeys = positionsBetween(null, null, SHELVES.length)
  const shelves: Shelf[] = SHELVES.map((name, i) => ({
    id: newId('shelf'),
    room_id: room.id,
    name,
    kind: 'shelf',
    position: shelfKeys[i] as string,
    locked: false,
    updated_at: now,
  }))
  // 5 per shelf, the rest on the table
  const perShelf = 5
  const keys = positionsBetween(null, null, ALBUMS.length)
  const records: LibraryRecord[] = ALBUMS.map(([title, artist, year], i) => ({
    id: `spotify:album:demo${String(i).padStart(3, '0')}`,
    user_id: 'demo',
    kind: 'album',
    title,
    artist,
    upc: null,
    isrc_first: null,
    year_original: year,
    cover_url: demoCover(i, title),
    added_at: now - i * 86_400_000,
    status: 'saved',
    shelf_id: shelves[Math.floor(i / perShelf)]?.id ?? null,
    position: keys[i] as string,
    notes: null,
    updated_at: now,
  }))
  await db.transaction('rw', [db.rooms, db.shelves, db.records, db.outbox, db.meta], async () => {
    await writeRows(db, 'room', [{ before: null, after: room }], ctx)
    await writeRows(
      db,
      'shelf',
      shelves.map((after) => ({ before: null, after })),
      ctx,
    )
    await writeRows(
      db,
      'record',
      records.map((after) => ({ before: null, after })),
      ctx,
    )
    await setMeta(db, 'demo', true)
  })
}
