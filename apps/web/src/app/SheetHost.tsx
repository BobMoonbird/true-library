import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../data/db-instance'
import { type SheetState, useUi } from '../state/ui'
import { Sheet } from '../ui/Sheet'

/**
 * Renders the one open sheet. Each feature replaces its placeholder with the real sheet:
 * record / place / shelf / new-shelf → shelving (step 8), style → style (step 11),
 * no-device → play (step 9). Keep this file a thin switch so those don't collide.
 */
export function SheetHost() {
  const { sheet, closeSheet } = useUi()
  if (!sheet) return null
  return <SheetFor sheet={sheet} onClose={closeSheet} />
}

function SheetFor({ sheet, onClose }: { sheet: SheetState; onClose: () => void }) {
  switch (sheet.kind) {
    case 'record':
      return <RecordSheetPlaceholder recordId={sheet.recordId} onClose={onClose} />
    case 'style':
      return (
        <Placeholder
          title="Style"
          onClose={onClose}
          note="Wallpaper, furniture and format arrive in step 11."
        />
      )
    case 'shelf':
      return (
        <Placeholder
          title="Shelf"
          onClose={onClose}
          note="Rename, lock, tidy and reorder arrive in step 8."
        />
      )
    case 'new-shelf':
      return <Placeholder title="New shelf" onClose={onClose} note="Creating shelves arrives in step 8." />
    case 'place':
      return (
        <Placeholder title="Give it a place" onClose={onClose} note="The Place sheet arrives in step 8." />
      )
    case 'no-device':
      return <Placeholder title="Spotify isn’t awake" onClose={onClose} note="Arrives in step 9." />
  }
}

function Placeholder({ title, note, onClose }: { title: string; note: string; onClose: () => void }) {
  return (
    <Sheet title={title} onClose={onClose}>
      <p className="muted">{note}</p>
    </Sheet>
  )
}

function RecordSheetPlaceholder({ recordId, onClose }: { recordId: string; onClose: () => void }) {
  const record = useLiveQuery(() => db.records.get(recordId), [recordId])
  return (
    <Sheet title={record?.title ?? 'Record'} onClose={onClose}>
      <p>{record?.artist}</p>
      <p className="muted" style={{ marginTop: 12 }}>
        Play, Stack, Place and Remove arrive in steps 8 and 9.
      </p>
    </Sheet>
  )
}
