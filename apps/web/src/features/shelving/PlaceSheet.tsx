import { byPosition } from '@tl/core'
import { useLiveQuery } from 'dexie-react-hooks'
import { Fragment, useState } from 'react'
import { db } from '../../data/db-instance'
import { Sheet } from '../../ui/Sheet'
import { Cover } from '../records/Cover'
import { recordsAt, suggestedIndex } from './actions'
import { slotLine } from './gaps'
import { newShelf, place } from './ops'
import s from './Sheets.module.css'

/**
 * Give it a place (UX spec §5): step 1 picks a shelf, step 2 a slot on it. Also the keyboard path
 * for everything drag does: every shelf and every gap is a button.
 */
export function PlaceSheet({ recordId, onClose }: { recordId: string; onClose: () => void }) {
  const [shelfId, setShelfId] = useState<string | null>(null)
  const data = useLiveQuery(async () => {
    const record = await db.records.get(recordId)
    const shelves = (await db.shelves.toArray()).sort(byPosition)
    const counts = new Map<string, number>()
    for (const sh of shelves) counts.set(sh.id, (await recordsAt(db, sh.id)).length)
    return { record, shelves, counts }
  }, [recordId])
  if (!data?.record) return null
  const { record, shelves, counts } = data
  const title = record.shelf_id ? 'Move to another place' : 'Give it a place'

  // One Sheet for both steps, so moving between them doesn't replay the slide-in.
  return (
    <Sheet title={title} onClose={onClose}>
      {shelfId ? (
        <SlotStep recordId={recordId} shelfId={shelfId} onBack={() => setShelfId(null)} onDone={onClose} />
      ) : (
        <>
          <p className={s.step}>
            <b>1 · Pick a shelf</b> for {record.title}
          </p>
          <div className={s.shelfList}>
            {shelves.map((sh) => (
              <button
                key={sh.id}
                type="button"
                className={`${s.shelfRow} ${sh.id === record.shelf_id ? s.current : ''}`}
                disabled={sh.locked}
                onClick={() => setShelfId(sh.id)}
              >
                <span className={s.shelfName}>
                  {sh.locked && (
                    <span role="img" aria-label="locked">
                      🔒{' '}
                    </span>
                  )}
                  {sh.name}
                </span>
                <span className={s.count}>
                  {sh.id === record.shelf_id ? 'here now · ' : ''}
                  {counts.get(sh.id) ?? 0}
                </span>
              </button>
            ))}
          </div>
          <NewShelfInline
            onCreated={(id) => {
              if (id) setShelfId(id)
            }}
          />
        </>
      )}
    </Sheet>
  )
}

function NewShelfInline({ onCreated }: { onCreated: (id: string | null) => void }) {
  const [open, setOpen] = useState(false)
  const [name, setName] = useState('')
  if (!open)
    return (
      <button type="button" className={s.linkBtn} onClick={() => setOpen(true)}>
        Or a new shelf…
      </button>
    )
  return (
    <form
      className={s.row}
      onSubmit={(e) => {
        e.preventDefault()
        if (name.trim()) void newShelf(name).then(onCreated)
      }}
    >
      <input
        className={s.input}
        value={name}
        maxLength={24}
        placeholder="Shelf name"
        aria-label="New shelf name"
        // biome-ignore lint/a11y/noAutofocus: the user just asked for this field
        autoFocus
        onChange={(e) => setName(e.target.value)}
      />
      <button type="submit" className="btn primary" disabled={!name.trim()}>
        Create
      </button>
    </form>
  )
}

function SlotStep({
  recordId,
  shelfId,
  onBack,
  onDone,
}: {
  recordId: string
  shelfId: string
  onBack: () => void
  onDone: () => void
}) {
  const data = useLiveQuery(async () => {
    const record = await db.records.get(recordId)
    const shelf = await db.shelves.get(shelfId)
    const all = await recordsAt(db, shelfId)
    return { record, shelf, all }
  }, [recordId, shelfId])
  const [chosen, setChosen] = useState<number | null>(null)
  if (!data?.record || !data.shelf) return null
  const { record, shelf, all } = data
  const others = all.filter((r) => r.id !== recordId)
  const current = all.findIndex((r) => r.id === recordId)
  const index = chosen ?? suggestedIndex(record, others, current)
  const names = others.map((r) => r.title)

  return (
    <>
      <p className={s.step}>
        <b>2 · Pick a slot</b> on {shelf.name}
      </p>
      <div className={s.slots} data-no-drag>
        {others.map((r, i) => (
          <Fragment key={r.id}>
            <Slot i={i} on={index === i} names={names} onPick={setChosen} />
            <div className={s.slotRec} title={`${r.title} · ${r.artist}`}>
              <Cover record={r} width={52} />
            </div>
          </Fragment>
        ))}
        <Slot i={others.length} on={index === others.length} names={names} onPick={setChosen} />
      </div>
      <p className={s.slotLine} data-testid="slot-line">
        {slotLine(names, index)}
      </p>
      <div className={s.row}>
        <button type="button" className="btn" onClick={onBack}>
          ← Shelves
        </button>
        <button
          type="button"
          className="btn primary"
          onClick={() => void place(recordId, shelfId, index).then((ok) => ok && onDone())}
        >
          Place it here
        </button>
      </div>
    </>
  )
}

function Slot({
  i,
  on,
  names,
  onPick,
}: {
  i: number
  on: boolean
  names: string[]
  onPick: (i: number) => void
}) {
  return (
    <button
      type="button"
      className={`${s.gap} ${on ? s.gapOn : ''}`}
      aria-pressed={on}
      aria-label={slotLine(names, i)}
      onClick={() => onPick(i)}
    />
  )
}
