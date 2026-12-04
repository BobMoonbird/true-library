import { PlaceSheet } from '../features/shelving/PlaceSheet'
import { RecordSheet } from '../features/shelving/RecordSheet'
import { NewShelfSheet, ShelfSheet } from '../features/shelving/ShelfSheet'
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
      return <RecordSheet key={sheet.recordId} recordId={sheet.recordId} onClose={onClose} />
    case 'style':
      return (
        <Placeholder
          title="Style"
          onClose={onClose}
          note="Wallpaper, furniture and format arrive in step 11."
        />
      )
    case 'shelf':
      return <ShelfSheet key={sheet.shelfId} shelfId={sheet.shelfId} onClose={onClose} />
    case 'new-shelf':
      return <NewShelfSheet onClose={onClose} />
    case 'place':
      return <PlaceSheet key={sheet.recordId} recordId={sheet.recordId} onClose={onClose} />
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
