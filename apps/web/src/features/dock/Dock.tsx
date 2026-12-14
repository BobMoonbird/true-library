import { useRouterState } from '@tanstack/react-router'
import type { LibraryRecord } from '@tl/core'
import { useMemo } from 'react'
import { groupByPlace, useLiveRecords, useStackItems } from '../../data/hooks'
import { useUi } from '../../state/ui'
import { Icon } from '../../ui/Icon'
import { toast } from '../../ui/toast'
import { clearStack, restoreStack } from '../play/stack'
import { playStack } from '../player/usePlayback'
import { Cover } from '../records/Cover'
import s from './Dock.module.css'

const tilt = (id: string) => {
  let h = 0
  for (let i = 0; i < id.length; i++) h = (h * 17 + id.charCodeAt(i)) | 0
  return (Math.abs(h) % 11) - 5 // −5° … +5°
}

/**
 * The table and the Stack in reach (UX spec §4). Drag and drop, reordering and "Play the stack"
 * arrive with build-plan steps 8 and 9; this is the shared frame and the read-only surfaces.
 */
export function Dock() {
  const records = useLiveRecords()
  const items = useStackItems()
  const { dock, toggleDockTab, collapseDock, openSheet } = useUi()
  const table = useMemo(() => groupByPlace(records ?? []).get('') ?? [], [records])
  const byId = useMemo(() => new Map((records ?? []).map((r) => [r.id, r])), [records])
  const stack = (items ?? []).flatMap((i) => {
    const r = i.kind === 'record' ? byId.get(i.ref) : undefined
    return r ? [{ item: i.id, r }] : []
  })
  const open = (r: LibraryRecord) => openSheet({ kind: 'record', recordId: r.id })
  // In the room the Stack and table objects open the dock, so the collapsed bar stays out of sight
  // (it still shows while dragging, as a drop target).
  const path = useRouterState({ select: (r) => r.location.pathname })
  const idle = !dock.open && path === '/room'

  return (
    <section className={s.dock} aria-label="New in collection and Play next" data-idle={idle || undefined}>
      <div className={s.head} role="tablist">
        <button
          type="button"
          role="tab"
          className={s.tab}
          aria-selected={dock.open && dock.tab === 'table'}
          onClick={() => toggleDockTab('table')}
          data-drop="table"
        >
          New in collection <span className={s.n}>{table.length}</span>
        </button>
        <button
          type="button"
          role="tab"
          className={s.tab}
          aria-selected={dock.open && dock.tab === 'stack'}
          onClick={() => toggleDockTab('stack')}
          data-drop="stack-end"
        >
          Play next <span className={s.n}>{stack.length}</span>
        </button>
        <span className={s.sp} />
        <button
          type="button"
          className={s.toggle}
          aria-label={dock.open ? 'Collapse' : 'Expand'}
          onClick={() => (dock.open ? collapseDock() : toggleDockTab(dock.tab))}
        >
          <Icon name={dock.open ? 'chevronDown' : 'chevronUp'} />
        </button>
      </div>
      {dock.open && (
        <div className={s.body} role="tabpanel">
          {dock.tab === 'table' ? (
            <div className={`${s.list} ${s.tabletop}`} data-drop="table">
              {table.length ? (
                table.map((r) => (
                  <button
                    key={r.id}
                    type="button"
                    className={s.card}
                    data-record-id={r.id}
                    aria-label={`${r.title} by ${r.artist}`}
                    onClick={() => open(r)}
                    style={{ '--r': `${tilt(r.id)}deg` } as React.CSSProperties}
                  >
                    <Cover record={r} className={s.art} />
                    <div className={s.paper}>
                      <div className={s.t}>{r.title}</div>
                      <div className={s.a}>{r.artist}</div>
                    </div>
                  </button>
                ))
              ) : (
                <p className={s.empty}>Nothing new. Everything has a place.</p>
              )}
            </div>
          ) : (
            <>
              <div className={s.tools}>
                {stack.length > 0 && (
                  <>
                    <button
                      type="button"
                      className="btn sm"
                      onClick={async () => {
                        const ids = await clearStack()
                        toast('Play next cleared', () => restoreStack(ids))
                      }}
                    >
                      Clear
                    </button>
                    <button
                      type="button"
                      className="btn sm dark"
                      onClick={() => void playStack(stack[0]?.r.id)}
                    >
                      <Icon name="playFill" size={14} /> Play all
                    </button>
                  </>
                )}
              </div>
              <div className={`${s.list} ${s.rack}`} data-drop="stack">
                {stack.length ? (
                  stack.map(({ item, r }, _i) => (
                    <button
                      key={item}
                      type="button"
                      className={s.card}
                      data-record-id={r.id}
                      aria-label={`${r.title} by ${r.artist}`}
                      onClick={() => open(r)}
                    >
                      <Cover record={r} className={s.art} />
                      <div className={s.t}>{r.title}</div>
                      <div className={s.a}>{r.artist}</div>
                    </button>
                  ))
                ) : (
                  <p className={s.empty}>Nothing lined up. Add records with “+ Play next”.</p>
                )}
              </div>
            </>
          )}
        </div>
      )}
    </section>
  )
}
