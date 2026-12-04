import type { LibraryRecord } from '@tl/core'

/** "Find in my room" (UX spec §3): case-insensitive match on title, artist and year. */
export function matchesRoomQuery(r: LibraryRecord, q: string): boolean {
  const needle = q.trim().toLowerCase()
  if (!needle) return true
  return `${r.title} ${r.artist} ${r.year_original ?? ''}`.toLowerCase().includes(needle)
}
