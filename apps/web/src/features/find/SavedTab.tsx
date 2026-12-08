import { useNavigate } from '@tanstack/react-router'
import type { LibraryRecord } from '@tl/core'
import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useMemo, useState } from 'react'
import { db } from '../../data/db-instance'
import { removeFromLibrary } from '../../data/remove'
import { signIn } from '../../session/spotify'
import { useUi } from '../../state/ui'
import { toast } from '../../ui/toast'
import { Cover } from '../records/Cover'
import { RemovedRecords } from '../shelving/RemovedRecords'
import s from './Find.module.css'
import { applyScan, classify, type SavedItem, type ScanProgress, takeBack, writeContext } from './library'
import { runScan, useScan } from './scan'
import type { FindSource } from './source'

/**
 * Saved on Spotify (UX spec §9): the import. Albums, then playlists (they become mixtapes), as
 * rows with checkboxes; what is already in the library is greyed out. "Put n on the table" brings
 * the picked ones in and goes to the Room with the table open. Then the removed list (shelving's
 * RemovedRecords, shared with the record sheet's remove flow).
 */
export function SavedTab({ source }: { source: FindSource | null | undefined }) {
  const scanState = useScan()
  const records = useLiveQuery(() => db.records.toArray(), [])

  // Read the library the first time the tab opens (the shell also resyncs every 30 min).
  useEffect(() => {
    if (source && useScan.getState().status === 'idle') void runScan(source, { foreground: true })
  }, [source])

  if (source === undefined || records === undefined) return null
  return (
    <>
      {source === null ? (
        <SignInCard
          title="Bring in your Spotify library"
          text="Sign in with Spotify to see the albums and playlists you saved. You pick what comes in."
        />
      ) : scanState.status === 'error' ? (
        <div className={s.card} role="alert">
          <h3>Couldn't read your Spotify library</h3>
          <p>{scanState.error}</p>
          <button
            type="button"
            className="btn dark"
            onClick={() => void runScan(source, { foreground: true })}
          >
            Try again
          </button>
        </div>
      ) : scanState.scan ? (
        <SavedList
          scan={scanState.scan}
          records={records}
          source={source}
          scanning={scanState.status === 'scanning'}
        />
      ) : (
        <ScanProgressCard />
      )}
      <RemovedRecords />
    </>
  )
}

function ScanProgressCard() {
  const progress = useScan((x) => x.progress)
  const total = progress?.total ?? null
  const pct = progress && total ? Math.min(100, Math.round((progress.seen / total) * 100)) : null
  return (
    <div className={s.card} aria-live="polite">
      <h3>Reading your Spotify library…</h3>
      <p>{scanProgressText(progress)}</p>
      <div
        className={s.bar}
        role="progressbar"
        aria-label="Reading your Spotify library"
        aria-valuemin={0}
        aria-valuemax={100}
        {...(pct === null ? { 'data-indeterminate': '' } : { 'aria-valuenow': pct })}
      >
        <span style={pct === null ? undefined : { width: `${pct}%` }} />
      </div>
      <WaitingNote until={progress?.waitingUntil} />
      <p className="muted">
        {progress?.resumed
          ? `Picking up where the last read stopped (${progress.resumed.toLocaleString()} already read). `
          : ''}
        You can leave this screen; reading carries on and shows at the top.
      </p>
    </div>
  )
}

/** "1,200 of 3,000 albums" (shared with the progress pill in the shell). */
export function scanProgressText(progress: ScanProgress | null): string {
  if (!progress) return 'Asking Spotify what you saved.'
  const what = progress.phase === 'playlists' ? 'playlists' : 'albums'
  const total = progress.total
  return `${progress.seen.toLocaleString()}${total ? ` of ${total.toLocaleString()}` : ''} ${what}`
}

/** Counts down a rate-limit pause. */
export function WaitingNote({ until }: { until: number | undefined }) {
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    if (!until) return
    setNow(Date.now())
    const id = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(id)
  }, [until])
  if (!until || until <= now) return null
  return (
    <p role="status">Spotify asked us to slow down. Trying again in {Math.ceil((until - now) / 1000)} s.</p>
  )
}

function SavedList({
  scan,
  records,
  source,
  scanning,
}: {
  scan: NonNullable<ReturnType<typeof useScan.getState>['scan']>
  records: LibraryRecord[]
  source: FindSource
  scanning: boolean
}) {
  const navigate = useNavigate()
  const openDock = useUi((u) => u.openDock)
  const [picked, setPicked] = useState<ReadonlySet<string>>(new Set())
  const [busy, setBusy] = useState(false)

  const byId = useMemo(() => new Map(records.map((r) => [r.id, r])), [records])
  const { albums, mixtapes } = useMemo(() => classify(scan, byId, Date.now()), [scan, byId])
  // Removed records are listed below with Restore, not here.
  const shownAlbums = albums.filter((i) => i.state !== 'removed')
  const shownMixtapes = mixtapes.filter((i) => i.state !== 'removed')
  const available = [...shownAlbums, ...shownMixtapes].filter((i) => i.state === 'new').map((i) => i.src.id)
  const selected = available.filter((id) => picked.has(id))
  const allPicked = selected.length > 0 && selected.length === available.length

  const toggle = (id: string) =>
    setPicked((p) => {
      const next = new Set(p)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })

  const bringIn = async () => {
    if (!selected.length) return
    setBusy(true)
    try {
      const ctx = await writeContext(db)
      // A removed record that was saved again counts as new; undo removes it again instead of deleting it.
      const wasRemoved = selected.filter((id) => byId.get(id)?.status === 'removed')
      const n = await applyScan(db, scan, ctx, new Set(selected))
      setPicked(new Set())
      toast(`${n} record${n === 1 ? ' is' : 's are'} in New in collection`, async () => {
        const undo = await writeContext(db)
        await takeBack(
          db,
          selected.filter((id) => !wasRemoved.includes(id)),
          undo,
        )
        for (const id of wasRemoved) await removeFromLibrary(db, id, undo)
      })
      openDock('table')
      await navigate({ to: '/room' })
    } finally {
      setBusy(false)
    }
  }

  const row = (item: SavedItem) => {
    const inLib = item.state === 'in-library'
    return (
      <label key={item.src.id} className={s.row} data-in={inLib ? '' : undefined} data-saved={item.src.id}>
        <input
          type="checkbox"
          className={s.chk}
          checked={!inLib && picked.has(item.src.id)}
          disabled={inLib}
          onChange={() => toggle(item.src.id)}
          aria-label={`${item.src.title} by ${item.src.artist}`}
        />
        <Cover record={item.src} />
        <span>
          <span className={s.t}>{item.src.title}</span>
          <span className={s.a}>
            {item.src.artist}
            {item.year ? ` · ${item.year}` : ''}
          </span>
        </span>
        <span className={s.kind}>
          {inLib ? 'in library' : item.src.kind === 'mixtape' ? 'mixtape' : 'album'}
        </span>
      </label>
    )
  }

  return (
    <>
      <div className={s.sec}>
        <span>
          Saved on Spotify · {shownAlbums.length + shownMixtapes.length} ({available.length} not in your room)
        </span>
        <span className={s.secActions}>
          <button
            type="button"
            className="btn sm"
            onClick={() => void runScan(source, { foreground: true })}
            disabled={scanning}
            title="Read your Spotify library again"
          >
            {scanning ? 'Checking…' : 'Refresh'}
          </button>
          <button
            type="button"
            className="btn sm"
            disabled={!available.length}
            onClick={() => setPicked(allPicked ? new Set() : new Set(available))}
          >
            {allPicked ? 'Clear' : 'Select all'}
          </button>
        </span>
      </div>
      {shownAlbums.length ? shownAlbums.map(row) : <p className="muted">No saved albums on Spotify yet.</p>}
      <div className={s.sec}>Your playlists become mixtapes</div>
      {shownMixtapes.length ? shownMixtapes.map(row) : <p className="muted">No playlists.</p>}
      <div className={s.stickyBar}>
        <span>
          {selected.length ? (
            <>
              <b>{selected.length}</b> selected
            </>
          ) : (
            'Pick what belongs in your room'
          )}
        </span>
        <button
          type="button"
          className="btn primary"
          disabled={!selected.length || busy}
          onClick={() => void bringIn()}
        >
          Add {selected.length || ''} to collection
        </button>
      </div>
    </>
  )
}

export function SignInCard({ title, text }: { title: string; text: string }) {
  return (
    <div className={s.card}>
      <h3>{title}</h3>
      <p>{text}</p>
      <button type="button" className="btn dark" onClick={() => void signIn()}>
        Sign in with Spotify
      </button>
    </div>
  )
}
