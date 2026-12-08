import type { Room } from '@tl/core'
import { deviceId, type LibraryDB, writeRows } from '../../data/db'

/** The room fields the Style sheet changes (UX spec §11). */
export type StylePatch = Partial<
  Pick<
    Room,
    | 'wallpaper'
    | 'wood'
    | 'format'
    | 'side_b_pause'
    | 'layout'
    | 'shelf_frame'
    | 'shelf_edge'
    | 'show_record_names'
  >
>

/**
 * Change the room's look or listening setting. Local write plus an outbox entry for M2 sync.
 * A patch that changes nothing writes nothing. Returns the room as stored.
 */
export async function updateRoomStyle(
  db: LibraryDB,
  roomId: string,
  patch: StylePatch,
  now: number = Date.now(),
): Promise<Room> {
  return db.transaction('rw', db.rooms, db.outbox, db.meta, async () => {
    const before = await db.rooms.get(roomId)
    if (!before) throw new Error(`Unknown room ${roomId}`)
    const changed = (Object.keys(patch) as (keyof StylePatch)[]).some((k) => patch[k] !== before[k])
    if (!changed) return before
    const after: Room = { ...before, ...patch, updated_at: now }
    const ctx = { user_id: before.user_id, device_id: await deviceId(db), now }
    await writeRows(db, 'room', [{ before, after }], ctx)
    return after
  })
}
