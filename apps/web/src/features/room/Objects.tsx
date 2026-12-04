import type { LibraryRecord } from '@tl/core'
import { Cover } from '../records/Cover'
import s from './Objects.module.css'

/** Sleeves leaning on a rack; the front one plays next. Opens the dock on the Stack tab. */
export function StackObject({ records, onOpen }: { records: readonly LibraryRecord[]; onOpen: () => void }) {
  const show = records.slice(0, 4).reverse()
  return (
    <button
      type="button"
      className={s.obj}
      onClick={onOpen}
      data-drop="stack-end"
      title="The Stack: records lined up to play next"
    >
      <div className={s.stack}>
        {records.length ? (
          <>
            {show.map((r, k) => {
              const i = show.length - 1 - k
              return (
                <div
                  key={r.id}
                  className={s.sv}
                  style={{ left: 8 + i * 16, transform: `rotate(${-3 - i * 6}deg)`, zIndex: 10 - i }}
                >
                  <Cover record={r} />
                </div>
              )
            })}
            <span className={s.first}>1 · next</span>
          </>
        ) : (
          <span className={s.none}>nothing lined up</span>
        )}
        <div className={s.rack} />
      </div>
      <span className={s.tag}>Stack · {records.length}</span>
      <span className={s.note}>plays next, in order</span>
    </button>
  )
}

const SPOTS = [
  [8, 4, -10],
  [60, 10, 7],
  [112, 2, -4],
  [34, 22, 14],
  [90, 24, -12],
] as const

/** A small table with up to five new arrivals lying at angles. Opens the dock on the table tab. */
export function TableObject({ records, onOpen }: { records: readonly LibraryRecord[]; onOpen: () => void }) {
  return (
    <button
      type="button"
      className={s.obj}
      onClick={onOpen}
      data-drop="table"
      title="On the table: new arrivals waiting for a place"
    >
      <div className={s.table}>
        <div className={s.tableLegs}>
          <i />
          <i />
        </div>
        <div className={s.top}>
          {records.length ? (
            records.slice(0, 5).map((r, i) => {
              const [left, top, rot] = SPOTS[i] as readonly [number, number, number]
              return (
                <div
                  key={r.id}
                  className={s.lp}
                  style={{ left, top: top - 14, transform: `rotate(${rot}deg)` }}
                >
                  <Cover record={r} />
                </div>
              )
            })
          ) : (
            <span className={s.tableNone}>all clear</span>
          )}
        </div>
      </div>
      <span className={s.tag}>On the table · {records.length}</span>
      <span className={s.note}>new, not shelved yet</span>
    </button>
  )
}
