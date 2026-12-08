import { byPosition } from '@tl/core'
import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useRef, useState } from 'react'
import { db } from '../../data/db-instance'
import { useUi } from '../../state/ui'
import { Sheet } from '../../ui/Sheet'
import { Cover } from '../records/Cover'
import { recordsAt, type TidyBy } from './actions'
import { lockShelf, newShelf, nudgeShelf, removeShelf, renameShelf, tidy } from './ops'
import s from './Sheets.module.css'

const TIDY: [TidyBy, string][] = [
  ['artist', 'Artist'],
  ['year', 'Year'],
  ['colour', 'Colour'],
]

/** A shelf's own sheet, opened from its lip label (UX spec §8). */
export function ShelfSheet({ shelfId, onClose }: { shelfId: string; onClose: () => void }) {
  const openSheet = useUi((u) => u.openSheet)
  const data = useLiveQuery(async () => {
    const shelf = await db.shelves.get(shelfId)
    if (!shelf) return null
    const all = (await db.shelves.where('room_id').equals(shelf.room_id).toArray()).sort(byPosition)
    return {
      shelf,
      records: await recordsAt(db, shelfId),
      at: all.findIndex((x) => x.id === shelfId),
      of: all.length,
    }
  }, [shelfId])
  const [name, setName] = useState<string | null>(null)
  const [confirm, setConfirm] = useState(false)
  const saveTimer = useRef<number | undefined>(undefined)
  useEffect(() => () => clearTimeout(saveTimer.current), [])

  if (data === undefined) return null
  if (data === null) {
    return (
      <Sheet title="Shelf" onClose={onClose}>
        <p className="muted">This shelf is gone.</p>
      </Sheet>
    )
  }
  const { shelf, records, at, of } = data

  const onName = (v: string) => {
    setName(v)
    clearTimeout(saveTimer.current)
    // Saved on change (debounced so typing is one undo step, not one per letter).
    if (v.trim()) saveTimer.current = window.setTimeout(() => void renameShelf(shelfId, v), 450)
  }

  return (
    <Sheet title={shelf.name} onClose={onClose}>
      <label className={s.field}>
        <span>Name</span>
        <input
          className={s.input}
          value={name ?? shelf.name}
          maxLength={24}
          aria-label="Shelf name"
          onChange={(e) => onName(e.target.value)}
          onBlur={() => setName(null)}
        />
      </label>

      <label className={s.toggle}>
        <input
          type="checkbox"
          checked={shelf.locked}
          onChange={(e) => void lockShelf(shelfId, e.target.checked)}
        />
        <span>
          <b>Locked</b>
          <small>No moves in or out. The librarian leaves it alone.</small>
        </span>
      </label>

      <div className={s.field}>
        <span>Tidy once by</span>
        <div className="chips">
          {TIDY.map(([k, label]) => (
            <button
              key={k}
              type="button"
              className="chip"
              disabled={shelf.locked || records.length < 2}
              onClick={() => void tidy(shelfId, k)}
            >
              {label}
            </button>
          ))}
        </div>
        <small className="muted">A one-off sort. Afterwards the order is yours again.</small>
      </div>

      <p className={s.step}>
        <b>{records.length}</b> record{records.length === 1 ? '' : 's'}. Drag to reorder (on touch, press and
        hold).
      </p>
      <div className={s.grid} data-drop="shelfgrid" data-shelf={shelf.id}>
        {records.length ? (
          records.map((r, i) => (
            <button
              key={r.id}
              type="button"
              className={s.gridRec}
              data-record-id={r.id}
              data-title={r.title}
              aria-label={`${r.title} by ${r.artist}, number ${i + 1}`}
              onClick={() => openSheet({ kind: 'record', recordId: r.id })}
            >
              <Cover record={r} />
              <span className={s.pos}>{i + 1}</span>
            </button>
          ))
        ) : (
          <span className="muted">Empty. Drop records here.</span>
        )}
      </div>

      <div className={s.row}>
        <button
          type="button"
          className="btn sm"
          disabled={at <= 0}
          onClick={() => void nudgeShelf(shelfId, -1)}
        >
          ↑ Move shelf up
        </button>
        <button
          type="button"
          className="btn sm"
          disabled={at >= of - 1}
          onClick={() => void nudgeShelf(shelfId, 1)}
        >
          ↓ Move shelf down
        </button>
      </div>

      <div className={s.danger}>
        {confirm ? (
          <>
            <p>
              {records.length
                ? `Its ${records.length} record${records.length === 1 ? '' : 's'} go back to New in collection. No record is deleted.`
                : 'The shelf is empty.'}
            </p>
            <div className={s.row}>
              <button type="button" className="btn" onClick={() => setConfirm(false)}>
                Keep it
              </button>
              <button
                type="button"
                className="btn danger"
                onClick={() => {
                  onClose()
                  void removeShelf(shelfId)
                }}
              >
                Yes, remove {shelf.name}
              </button>
            </div>
          </>
        ) : (
          <button type="button" className="btn" onClick={() => setConfirm(true)}>
            Remove shelf
          </button>
        )}
      </div>
    </Sheet>
  )
}

/** + New shelf: the new shelf goes last and scrolls into view (UX spec §3). */
export function NewShelfSheet({ onClose }: { onClose: () => void }) {
  const [name, setName] = useState('')
  return (
    <Sheet title="New shelf" onClose={onClose}>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          if (!name.trim()) return
          void newShelf(name).then((id) => {
            onClose()
            if (!id) return
            requestAnimationFrame(() =>
              setTimeout(
                () =>
                  document
                    .querySelector(`[data-shelf-id="${CSS.escape(id)}"]`)
                    ?.scrollIntoView({ block: 'center', behavior: 'smooth' }),
                60,
              ),
            )
          })
        }}
      >
        <label className={s.field}>
          <span>Name it</span>
          <input
            className={s.input}
            value={name}
            maxLength={24}
            placeholder="Late Night, Sunday Morning, Loud…"
            aria-label="Shelf name"
            // biome-ignore lint/a11y/noAutofocus: the sheet exists to type this
            autoFocus
            onChange={(e) => setName(e.target.value)}
          />
        </label>
        <button type="submit" className="btn primary block" disabled={!name.trim()}>
          Add the shelf
        </button>
      </form>
    </Sheet>
  )
}
