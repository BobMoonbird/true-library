import {
  LibraryRecord,
  Plan,
  RecordLink,
  Room,
  Separator,
  Shelf,
  Stack,
  StackItem,
  validateLibrary,
} from '@tl/core'
import { z } from 'zod'
import type { LibraryDB } from './db'

export const EXPORT_FORMAT = 'true-library-export'
export const EXPORT_VERSION = 1

/**
 * The user-facing backup ("Download library"): the arrangement only. No tokens, no device ids,
 * no listening data (policy III.13), no catalog cache (it can be re-fetched).
 */
export const LibraryExport = z.object({
  format: z.literal(EXPORT_FORMAT),
  version: z.literal(EXPORT_VERSION),
  exported_at: z.int(),
  user_id: z.string().nullable(),
  tables: z.object({
    rooms: z.array(Room),
    shelves: z.array(Shelf),
    separators: z.array(Separator),
    records: z.array(LibraryRecord),
    record_links: z.array(RecordLink),
    stacks: z.array(Stack),
    stack_items: z.array(StackItem),
    plans: z.array(Plan),
  }),
})
export type LibraryExport = z.infer<typeof LibraryExport>

export async function exportLibrary(db: LibraryDB, now: number): Promise<LibraryExport> {
  return db.transaction(
    'r',
    [
      db.rooms,
      db.shelves,
      db.separators,
      db.records,
      db.record_links,
      db.stacks,
      db.stack_items,
      db.plans,
      db.meta,
    ],
    async () => ({
      format: EXPORT_FORMAT,
      version: EXPORT_VERSION,
      exported_at: now,
      user_id: ((await db.meta.get('user_id'))?.value as string | undefined) ?? null,
      tables: {
        rooms: await db.rooms.toArray(),
        shelves: await db.shelves.toArray(),
        separators: await db.separators.toArray(),
        records: await db.records.toArray(),
        record_links: await db.record_links.toArray(),
        stacks: await db.stacks.toArray(),
        stack_items: await db.stack_items.toArray(),
        plans: await db.plans.toArray(),
      },
    }),
  )
}

/** Parse and check an export file (for restore in M2). Throws with a readable message when invalid. */
export function parseExport(json: string): LibraryExport {
  const data = LibraryExport.parse(JSON.parse(json))
  const violations = validateLibrary({
    rooms: data.tables.rooms,
    shelves: data.tables.shelves,
    separators: data.tables.separators,
    records: data.tables.records,
    stacks: data.tables.stacks,
    stack_items: data.tables.stack_items,
  })
  if (violations.length)
    throw new Error(`Library file is inconsistent: ${JSON.stringify(violations.slice(0, 5))}`)
  return data
}

export function exportFileName(now: number): string {
  return `true-library-${new Date(now).toISOString().slice(0, 10)}.json`
}

/** JSON text for download; stable key order, pretty-printed so it diffs well. */
export function serializeExport(e: LibraryExport): string {
  return `${JSON.stringify(e, null, 2)}\n`
}
