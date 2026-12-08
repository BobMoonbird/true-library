import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../../data/db-instance'
import { Cover } from '../records/Cover'
import { restoreRecord } from './ops'
import s from './Sheets.module.css'

/**
 * "Removed from your library" with Restore (UX spec §5, §9). Find → Saved on Spotify mounts this
 * after its lists. Restore puts the record back in New in collection.
 */
export function RemovedRecords() {
  const removed = useLiveQuery(
    async () =>
      (await db.records.where('status').equals('removed').toArray()).sort(
        (a, b) => b.updated_at - a.updated_at,
      ),
    [],
  )
  if (!removed?.length) return null
  return (
    <section className={s.removed} aria-label="Removed from your library">
      <h3 id="removed-h">Removed from your library · {removed.length}</h3>
      <p className="muted">Still saved on Spotify. Restore puts a record back in New in collection.</p>
      <ul>
        {removed.map((r) => (
          <li key={r.id}>
            <Cover record={r} width={44} />
            <span className={s.removedName}>
              <b>{r.title}</b>
              <span>{r.artist}</span>
            </span>
            <button type="button" className="btn sm" onClick={() => void restoreRecord(r.id)}>
              Restore
            </button>
          </li>
        ))}
      </ul>
    </section>
  )
}
