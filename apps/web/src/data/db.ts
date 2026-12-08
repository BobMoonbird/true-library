import {
  type CatalogRecord,
  type ChangeLogEntry,
  changeFor,
  type LibraryRecord,
  type Millis,
  newId,
  type Plan,
  type RecordLink,
  type Room,
  type Separator,
  type Shelf,
  type ShelfLayout,
  type Stack,
  type StackItem,
  type TableName,
} from '@tl/core'
import Dexie, { type Table } from 'dexie'

/** Local outbox row: a change-log entry waiting to be pushed by M2 sync. */
export type OutboxEntry = ChangeLogEntry & { seq?: number }

/**
 * The room's own photo as the wall (#54). Device-only: never synced, never exported, so it has
 * no change-log entry and is not in @tl/core's schema.
 */
export interface WallPhoto {
  room_id: string
  /** Changes when a new photo is picked; keys the object URL so reframing doesn't reload it. */
  photo_id: string
  /** Downscaled JPEG (long edge at most 2400 px). */
  blob: Blob
  width: number
  height: number
  /** Focal point in percent (0–100) and zoom (1–3); see features/style/wallPhoto.ts. */
  x: number
  y: number
  zoom: number
  /** Black veil over the photo (0–1), measured from the photo so shelves and pale ink stay readable. */
  dim: number
  /** Off shows the room's wallpaper again without forgetting the photo. */
  on: boolean
  updated_at: number
}

export interface MetaRow {
  key: string
  value: unknown
}

/**
 * The device's copy of the library (local-first: the UI reads only from here).
 * Tables mirror schema v1 in @tl/core. Bump the version and add an upgrade for every schema change.
 */
export class LibraryDB extends Dexie {
  records!: Table<LibraryRecord, string>
  record_links!: Table<RecordLink, [string, string]>
  rooms!: Table<Room, string>
  shelves!: Table<Shelf, string>
  separators!: Table<Separator, string>
  stacks!: Table<Stack, string>
  stack_items!: Table<StackItem, string>
  catalog_records!: Table<CatalogRecord, string>
  plans!: Table<Plan, string>
  outbox!: Table<OutboxEntry, number>
  /** Device id, user id, Spotify tokens, sync timestamps. Never exported. */
  meta!: Table<MetaRow, string>
  /** Device-only, see WallPhoto. */
  wall_photos!: Table<WallPhoto, string>

  constructor(name = 'true-library') {
    super(name)
    this.version(1).stores({
      // shelf_id NULL (= on the table) is not indexed by IndexedDB; query the table with a filter.
      records: 'id, shelf_id, status, kind, added_at',
      record_links: '[record_id+service], uri',
      rooms: 'id',
      shelves: 'id, room_id',
      separators: 'id, shelf_id',
      stacks: 'id',
      stack_items: 'id, stack_id',
      catalog_records: 'upc',
      plans: 'id',
      outbox: '++seq',
      meta: 'key',
    })
    // v2 (#54): the room's own photo, kept on this device only.
    this.version(2).stores({ wall_photos: 'room_id' })
    // Version 2 is taken by #54 (wall_photos, PR #65), so this one is 3.
    // Epic #19: shelf view and shelf builder live on the room. The view used to be a per-browser
    // setting in localStorage; carry it over so nobody loses their choice.
    this.version(3)
      .stores({})
      .upgrade(async (tx) => {
        const saved = typeof localStorage === 'undefined' ? null : localStorage.getItem(LEGACY_LAYOUT_KEY)
        const layout: ShelfLayout = saved === 'spines' || saved === 'bin' ? saved : 'covers'
        await tx
          .table<Room>('rooms')
          .toCollection()
          .modify((room) => {
            room.layout ??= layout
            room.shelf_frame ??= 'cabinet'
            room.shelf_edge ??= 'standard'
          })
      })
    // Style: "Show record names" (on for every room that had none).
    this.version(4)
      .stores({})
      .upgrade(async (tx) => {
        await tx
          .table<Room>('rooms')
          .toCollection()
          .modify((room) => {
            room.show_record_names ??= true
          })
      })
  }
}

/** Where the shelf view was kept before it moved onto the room (read once by the v3 upgrade). */
export const LEGACY_LAYOUT_KEY = 'tl-shelf-layout'

/** Map from schema table names to Dexie tables. */
export function tableOf(db: LibraryDB, table: TableName): Table {
  const map: Record<TableName, Table> = {
    record: db.records,
    record_link: db.record_links,
    room: db.rooms,
    shelf: db.shelves,
    separator: db.separators,
    stack: db.stacks,
    stack_item: db.stack_items,
    catalog_record: db.catalog_records,
    plan: db.plans,
  }
  return map[table]
}

export async function getMeta<T>(db: LibraryDB, key: string): Promise<T | undefined> {
  return (await db.meta.get(key))?.value as T | undefined
}

export async function setMeta(db: LibraryDB, key: string, value: unknown): Promise<void> {
  if (value === undefined || value === null) await db.meta.delete(key)
  else await db.meta.put({ key, value })
}

/** This device's id (created once). Used to break last-writer-wins ties in sync. */
export async function deviceId(db: LibraryDB): Promise<string> {
  const existing = await getMeta<string>(db, 'device_id')
  if (existing) return existing
  const id = newId('dev')
  await setMeta(db, 'device_id', id)
  return id
}

export interface WriteContext {
  user_id: string
  device_id: string
  now: Millis
}

/**
 * Write rows and their change-log entries in one transaction (optimistic local write; M2 sync
 * pushes the outbox). `before` may be null for new rows. Must be called inside a transaction that
 * includes the target table and `outbox`, or it opens one.
 */
export async function writeRows<T extends Record<string, unknown>>(
  db: LibraryDB,
  table: TableName,
  changes: readonly { before: T | null; after: T }[],
  ctx: WriteContext,
): Promise<number> {
  const t = tableOf(db, table)
  return db.transaction('rw', t, db.outbox, async () => {
    const entries: OutboxEntry[] = []
    const rows: T[] = []
    for (const { before, after } of changes) {
      const entry = changeFor(table, before, after, ctx)
      if (!entry) continue
      entries.push(entry)
      rows.push(after)
    }
    if (rows.length) {
      await t.bulkPut(rows)
      await db.outbox.bulkAdd(entries)
    }
    return rows.length
  })
}
