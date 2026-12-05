import type { LibraryRecord, Shelf } from '@tl/core'
import { useState } from 'react'
import type { ShelfLayout } from '../../state/ui'
import { type RecordMarks, recordViewFor } from '../records/RecordViews'
import s from './Bookcase.module.css'

export interface BookcaseProps {
  shelves: readonly Shelf[]
  /** Records per shelf id, each list in order. */
  byShelf: ReadonlyMap<string, readonly LibraryRecord[]>
  layout: ShelfLayout
  marksFor: (r: LibraryRecord) => RecordMarks
  onOpenRecord: (id: string) => void
  onOpenShelf: (id: string) => void
}

/** One compartment per shelf; each shelf scrolls sideways (UX spec §3). */
export function Bookcase({ shelves, byShelf, layout, marksFor, onOpenRecord, onOpenShelf }: BookcaseProps) {
  if (!shelves.length)
    return (
      <div className={s.bookcase}>
        <div className={s.noShelves}>No shelves yet. Add one below.</div>
      </div>
    )
  return (
    <div className={`${s.bookcase} ${layout === 'spines' && shelves.length > 1 ? s.two : ''}`}>
      {shelves.map((shelf) => (
        <ShelfCompartment
          key={shelf.id}
          shelf={shelf}
          records={byShelf.get(shelf.id) ?? []}
          layout={layout}
          marksFor={marksFor}
          onOpenRecord={onOpenRecord}
          onOpenShelf={onOpenShelf}
        />
      ))}
    </div>
  )
}

export function ShelfCompartment({
  shelf,
  records,
  layout,
  marksFor,
  onOpenRecord,
  onOpenShelf,
}: Omit<BookcaseProps, 'shelves' | 'byShelf'> & { shelf: Shelf; records: readonly LibraryRecord[] }) {
  const View = recordViewFor[layout]
  const [caption, setCaption] = useState<string | null>(null)
  const marks = records.map(marksFor)
  const playing = marks.some((m) => m.playing)
  const stacked = marks.filter((m) => m.stacked).length

  return (
    <div className={s.compartment} data-shelf-id={shelf.id}>
      <div className={`${s.cubby} ${s[layout]}`} data-drop="shelf" data-shelf={shelf.id}>
        {layout === 'bin' && (
          // Crate digger (#51): a paper divider card at the front of the crate. Decorative only;
          // the shelf label on the lip below stays the button that opens the shelf.
          <div className={s.divider} aria-hidden="true">
            <span className={s.tab}>{shelf.name}</span>
            <span className={s.dividerName}>{shelf.name}</span>
          </div>
        )}
        {records.length === 0 ? (
          <span className={s.emptyShelf}>empty shelf, drop records here</span>
        ) : (
          records.map((r, i) => (
            <View
              key={r.id}
              record={r}
              marks={marks[i]}
              faceOut={layout === 'spines' && i === 0}
              onClick={() => onOpenRecord(r.id)}
              onPointerEnter={layout === 'bin' ? () => setCaption(`${r.title} · ${r.artist}`) : undefined}
              onFocus={layout === 'bin' ? () => setCaption(`${r.title} · ${r.artist}`) : undefined}
            />
          ))
        )}
      </div>
      <div className={s.lip}>
        <button type="button" className={s.label} onClick={() => onOpenShelf(shelf.id)}>
          {shelf.locked && (
            <span role="img" aria-label="locked">
              🔒
            </span>
          )}
          {shelf.name}
        </button>
        {layout === 'bin' && records.length > 0 && (
          <span className={s.caption}>{caption ?? 'Point at a record to read it'}</span>
        )}
        <span className={s.marks}>
          {playing && <i style={{ background: 'var(--tl-accent)' }} title="Playing" />}
          {stacked > 0 && <i style={{ background: '#F4EEE3' }} title={`${stacked} in the stack`} />}
          <span className={s.count}>{records.length}</span>
        </span>
      </div>
    </div>
  )
}
