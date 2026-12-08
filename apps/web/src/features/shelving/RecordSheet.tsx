import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { db } from '../../data/db-instance'
import { useStackItems } from '../../data/hooks'
import { useUi } from '../../state/ui'
import { Sheet } from '../../ui/Sheet'
import { Cover } from '../records/Cover'
import { recordsAt } from './actions'
import { useStackPlay } from './extensions'
import { backToTable, describePlace, removeRecord } from './ops'
import s from './Sheets.module.css'

/** Tap any record: its place, its facts and what you can do with it (UX spec §5). */
export function RecordSheet({ recordId, onClose }: { recordId: string; onClose: () => void }) {
  const openSheet = useUi((u) => u.openSheet)
  const actions = useStackPlay((x) => x.actions)
  const items = useStackItems()
  const [confirm, setConfirm] = useState(false)
  const data = useLiveQuery(async () => {
    const record = await db.records.get(recordId)
    if (!record) return null
    const shelf = record.shelf_id ? ((await db.shelves.get(record.shelf_id)) ?? null) : null
    const siblings = record.shelf_id ? await recordsAt(db, record.shelf_id) : []
    return { record, shelf, siblings }
  }, [recordId])

  if (data === undefined) return null
  if (data === null || data.record.status === 'removed')
    return (
      <Sheet title="Record" onClose={onClose}>
        <p className="muted">This record is no longer in your library.</p>
      </Sheet>
    )
  const { record, shelf, siblings } = data
  const locked = !!shelf?.locked
  const stackIndex = (items ?? []).findIndex((i) => i.kind === 'record' && i.ref === record.id)
  const inStack = stackIndex >= 0

  return (
    <Sheet title={record.title} onClose={onClose}>
      <div className={s.recHead}>
        <Cover record={record} width={120} />
        <div>
          <div className={s.recTitle}>{record.title}</div>
          <div className={s.recArtist}>{record.artist}</div>
          {record.status === 'gone' && <div className={s.note}>No longer saved on Spotify</div>}
        </div>
      </div>

      <dl className={s.facts}>
        <dt>Place</dt>
        <dd data-testid="record-place">
          {locked && (
            <span role="img" aria-label="locked">
              🔒{' '}
            </span>
          )}
          {describePlace(record, siblings, shelf?.name ?? null)}
        </dd>
        {record.year_original && (
          <>
            <dt>Released</dt>
            <dd>{record.year_original}</dd>
          </>
        )}
        {inStack && (
          <>
            <dt>Play next</dt>
            <dd>{stackIndex === 0 ? 'Number 1, plays next' : `Number ${stackIndex + 1}`}</dd>
          </>
        )}
      </dl>

      <div className={s.actions}>
        {actions && (
          <>
            <button type="button" className="btn primary" onClick={() => void actions.playNow(record.id)}>
              Play now
            </button>
            {inStack ? (
              <button type="button" className="btn" onClick={() => void actions.takeOffStack(record.id)}>
                Take off Play next
              </button>
            ) : (
              <button type="button" className="btn" onClick={() => void actions.addToStack(record.id, null)}>
                + Play next
              </button>
            )}
          </>
        )}
        {!locked && (
          <button
            type="button"
            className={`btn ${actions ? '' : 'primary'}`}
            onClick={() => openSheet({ kind: 'place', recordId: record.id })}
          >
            {record.shelf_id ? 'Move to another place' : 'Give it a place'}
          </button>
        )}
        {!locked && record.shelf_id && (
          <button type="button" className="btn" onClick={() => void backToTable(record.id).then(onClose)}>
            Back to the table
          </button>
        )}
      </div>

      {!locked &&
        (confirm ? (
          <div className={s.confirm} role="alertdialog" aria-label="Remove from library">
            <p>
              <b>Remove {record.title} from your library?</b>
            </p>
            <ul>
              {record.shelf_id && <li>The gap on {shelf?.name} closes.</li>}
              {inStack && <li>It leaves Play next.</li>}
              <li>If it is playing, playback stops.</li>
              <li>It stays saved on Spotify. You can restore it from Find.</li>
            </ul>
            <div className={s.row}>
              <button type="button" className="btn" onClick={() => setConfirm(false)}>
                Keep it
              </button>
              <button
                type="button"
                className="btn danger"
                onClick={() => {
                  onClose()
                  void removeRecord(record.id)
                }}
              >
                Remove
              </button>
            </div>
          </div>
        ) : (
          <button type="button" className={s.removeLink} onClick={() => setConfirm(true)}>
            Remove from library…
          </button>
        ))}
    </Sheet>
  )
}
