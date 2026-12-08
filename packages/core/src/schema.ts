import { z } from 'zod'

/**
 * Schema v1 (docs/04-technical-implementation-plan.md, "Storage").
 * One source of truth for Dexie (web) and D1 (api). Column names are snake_case so a row
 * maps 1:1 to SQL. Conventions are in docs/adr/ADR-002-schema-v1-conventions.md.
 */

/** Milliseconds since the Unix epoch. Every `updated_at` uses this, so last-writer-wins is a number compare. */
export const Millis = z.int().nonnegative()
/** Fractional-index key (see ./position.ts). Compare with `<` on plain strings, never localeCompare. */
export const PositionKey = z
  .string()
  .min(1)
  .regex(/^[0-9A-Za-z]+$/)
export const Id = z.string().min(1).max(200)

export const RecordKind = z.enum(['album', 'mixtape'])
/**
 * saved: in the user's Spotify library. gone: no longer saved in Spotify; keeps its slot as a ghost.
 * removed: the user removed it from True Library; hidden everywhere and not re-imported (ADR-002).
 */
export const RecordStatus = z.enum(['saved', 'gone', 'removed'])
export const Service = z.enum(['spotify', 'apple', 'navidrome'])
export const Format = z.enum(['vinyl', 'cd', 'cassette'])
/** Shelf and furniture material (Style sheet). The name stays `wood` though some are not wood. */
export const Wood = z.enum(['walnut', 'oak', 'ash', 'cherry', 'ebonised_oak', 'plywood', 'painted_metal'])
export const Wallpaper = z.enum([
  'living_room',
  'home_office',
  'kitchen',
  'late_night',
  'beach_house',
  'gallery',
  'listening_nook',
])
/** How records sit on a shelf: face-out covers, spine-out, or a flip bin (Style sheet). */
export const ShelfLayout = z.enum(['covers', 'spines', 'bin'])
/** Shelf builder: a closed cabinet, or wall planks on hidden, iron or brass brackets. */
export const ShelfFrame = z.enum(['cabinet', 'floating', 'iron', 'brass'])
/** Shelf builder: thickness of the shelf board (the lip that carries the label). */
export const ShelfEdge = z.enum(['slim', 'standard', 'chunky'])
export const ShelfKind = z.enum(['shelf', 'crate'])
export const SeparatorKind = z.enum(['artist_letter', 'artist', 'era', 'theme', 'mood', 'format', 'custom'])
export const StackItemKind = z.enum(['record', 'stack'])
export const PlanStatus = z.enum(['draft', 'applied', 'discarded'])

export const User = z.object({
  spotify_id: Id,
  display_name: z.string().nullable(),
  created_at: Millis,
})

export const LibraryRecord = z.object({
  id: Id,
  user_id: Id,
  kind: RecordKind,
  title: z.string().min(1),
  /** Album artist(s), or the playlist owner's name for a mixtape. */
  artist: z.string(),
  upc: z.string().nullable(),
  isrc_first: z.string().nullable(),
  year_original: z.int().min(1800).max(2200).nullable(),
  /** Rendered as-is: never cropped or overlaid (Spotify branding rules). */
  cover_url: z.url().nullable(),
  /** When the user saved it in the source service. */
  added_at: Millis,
  status: RecordStatus,
  /** The one place. NULL = on the table. */
  shelf_id: Id.nullable(),
  /** Order within its shelf, or within the table when shelf_id is NULL. */
  position: PositionKey,
  notes: z.string().nullable(),
  updated_at: Millis,
})

export const RecordLink = z.object({
  record_id: Id,
  service: Service,
  uri: z.string().min(1),
  updated_at: Millis,
})

export const Room = z.object({
  id: Id,
  user_id: Id,
  name: z.string().min(1).max(40),
  wallpaper: Wallpaper,
  format: Format,
  /** Shelf and furniture wood (Style sheet, UX spec §11). */
  wood: Wood,
  /** Vinyl: pause at the halfway track so you "flip to side B" (UX spec §10). */
  side_b_pause: z.boolean(),
  /** Shelf view (Style sheet). Older rows and exports have none: covers. */
  layout: ShelfLayout.default('covers'),
  /** Shelf builder (Style sheet). Older rows and exports have none: today's cabinet. */
  shelf_frame: ShelfFrame.default('cabinet'),
  shelf_edge: ShelfEdge.default('standard'),
  /** Titles and artists under records on shelves and in the dock (Style sheet). Older rows: on. */
  show_record_names: z.boolean().default(true),
  updated_at: Millis,
})

export const Shelf = z.object({
  id: Id,
  room_id: Id,
  name: z.string().min(1).max(24),
  kind: ShelfKind,
  position: PositionKey,
  locked: z.boolean(),
  updated_at: Millis,
})

export const Separator = z.object({
  id: Id,
  shelf_id: Id,
  label: z.string().min(1).max(16),
  kind: SeparatorKind,
  position: PositionKey,
  updated_at: Millis,
})

/** The up-next pile ("Stack" in the prototypes, "bag" in older docs). */
export const Stack = z.object({
  id: Id,
  user_id: Id,
  name: z.string().min(1).max(40),
  position: PositionKey,
  updated_at: Millis,
})

export const StackItem = z.object({
  id: Id,
  stack_id: Id,
  position: PositionKey,
  kind: StackItemKind,
  /** A record id or a stack id, depending on kind. */
  ref: Id,
  updated_at: Millis,
})

export const CatalogRecord = z.object({
  upc: z.string().min(1),
  mbid: z.string().nullable(),
  year: z.int().nullable(),
  country: z.string().nullable(),
  release_type: z.string().nullable(),
  tags_json: z.string(),
  fetched_at: Millis,
})

export const Plan = z.object({
  id: Id,
  user_id: Id,
  created_at: Millis,
  brief: z.string(),
  json: z.string(),
  status: PlanStatus,
})

export const TableName = z.enum([
  'record',
  'record_link',
  'room',
  'shelf',
  'separator',
  'stack',
  'stack_item',
  'catalog_record',
  'plan',
])

export const ChangeLogEntry = z.object({
  user_id: Id,
  /** Per-user revision assigned by the server; 0 while the change sits in the local outbox. */
  rev: z.int().nonnegative(),
  table_name: TableName,
  row_id: Id,
  fields_json: z.string(),
  updated_at: Millis,
  device_id: Id,
})

export type Millis = z.infer<typeof Millis>
export type PositionKey = z.infer<typeof PositionKey>
export type RecordKind = z.infer<typeof RecordKind>
export type RecordStatus = z.infer<typeof RecordStatus>
export type Service = z.infer<typeof Service>
export type Format = z.infer<typeof Format>
export type Wallpaper = z.infer<typeof Wallpaper>
export type Wood = z.infer<typeof Wood>
export type ShelfLayout = z.infer<typeof ShelfLayout>
export type ShelfFrame = z.infer<typeof ShelfFrame>
export type ShelfEdge = z.infer<typeof ShelfEdge>
export type ShelfKind = z.infer<typeof ShelfKind>
export type SeparatorKind = z.infer<typeof SeparatorKind>
export type StackItemKind = z.infer<typeof StackItemKind>
export type User = z.infer<typeof User>
export type LibraryRecord = z.infer<typeof LibraryRecord>
export type RecordLink = z.infer<typeof RecordLink>
export type Room = z.infer<typeof Room>
export type Shelf = z.infer<typeof Shelf>
export type Separator = z.infer<typeof Separator>
export type Stack = z.infer<typeof Stack>
export type StackItem = z.infer<typeof StackItem>
export type CatalogRecord = z.infer<typeof CatalogRecord>
export type Plan = z.infer<typeof Plan>
export type TableName = z.infer<typeof TableName>
export type ChangeLogEntry = z.infer<typeof ChangeLogEntry>

/** Schemas by table, for generic validation (sync, import-json). */
export const tableSchemas = {
  record: LibraryRecord,
  record_link: RecordLink,
  room: Room,
  shelf: Shelf,
  separator: Separator,
  stack: Stack,
  stack_item: StackItem,
  catalog_record: CatalogRecord,
  plan: Plan,
} as const satisfies Record<TableName, z.ZodObject>

/** Primary key of a row, as used in change_log.row_id. Composite keys are joined with '|'. */
export function rowId(table: TableName, row: Record<string, unknown>): string {
  switch (table) {
    case 'record_link':
      return `${String(row.record_id)}|${String(row.service)}`
    case 'catalog_record':
      return String(row.upc)
    default:
      return String(row.id)
  }
}
