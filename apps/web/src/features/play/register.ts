import { db } from '../../data/db-instance'
import { toast } from '../../ui/toast'
import { putOn } from '../player/usePlayback'
import { registerStackPlay } from '../shelving/extensions'
import { type RowKey, type SavedRow, snapshot } from '../shelving/history'
import { history, undo } from '../shelving/ops'
import { addToStack, takeOffStack } from './stack'

const itemKeys = async (recordId: string): Promise<RowKey[]> =>
  (await db.stack_items.filter((i) => i.kind === 'record' && i.ref === recordId).toArray()).map((i) => ({
    table: 'stack_item',
    id: i.id,
  }))

const withUndo = (text: string, rows: SavedRow[], label: string) => {
  const step = history.push(label, rows).id
  toast(text, () => undo(step).then(() => undefined))
}

/**
 * Stack actions with toasts and undo, for the record sheet and drops (shelving's extension point)
 * and for the Play screen. Undo goes through shelving's history, so Ctrl/Cmd+Z covers them too.
 */
export async function stackWithUndo(recordId: string, index: number | null): Promise<number> {
  const record = await db.records.get(recordId)
  const before = await snapshot(db, await itemKeys(recordId))
  const at = await addToStack(recordId, index ?? undefined)
  // A record that wasn't stacked gets a new row: undo deletes it.
  const created = before.length ? [] : (await itemKeys(recordId)).map((k) => ({ ...k, row: null }))
  const title = record?.title ?? 'It'
  withUndo(
    at === 0 ? `${title} plays next` : `${title} is number ${at + 1} in Play next`,
    [...before, ...created],
    'Play next',
  )
  return at
}

export async function unstackWithUndo(recordId: string): Promise<void> {
  const record = await db.records.get(recordId)
  const before = await snapshot(db, await itemKeys(recordId))
  if (!(await takeOffStack(recordId))) return
  withUndo(`${record?.title ?? 'It'} is off Play next`, before, 'Take off Play next')
}

export function registerStackAndPlay(): void {
  registerStackPlay({
    addToStack: stackWithUndo,
    takeOffStack: unstackWithUndo,
    playNow: async (recordId) => {
      await putOn(recordId)
    },
  })
}
