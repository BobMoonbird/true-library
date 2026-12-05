import type { LibraryRecord } from '@tl/core'
import { useEffect, useMemo, useRef, useState } from 'react'
import { groupByPlace, useLiveRecords, useRoom, useShelves, useStackItems } from '../../data/hooks'
import { useUi } from '../../state/ui'
import { Player, SleeveStand } from '../player/Furniture'
import { DUSTY_DAYS, daysSincePlayed, formatMs, playedLabel, sideBStart } from '../player/logic'
import {
  chooseDevice,
  flipToSideB,
  loadDevices,
  playTrack,
  putOn,
  useLastPlayed,
  usePlayback,
} from '../player/usePlayback'
import { Cover } from '../records/Cover'
import { WallPhotoLayer } from '../style/PhotoWall'
import s from './PlayScreen.module.css'
import { stackWithUndo } from './register'

const isPhone = () => window.matchMedia('(max-width: 899px)').matches

/** Play (UX spec §10): flip through on the left, now playing on the right (on top on a phone). */
export function PlayScreen() {
  const room = useRoom()
  return (
    <div className={s.play} data-room-light>
      <div
        className={`${s.wall} tl-wall`}
        data-wallpaper={room?.wallpaper ?? 'living_room'}
        aria-hidden="true"
      >
        <WallPhotoLayer roomId={room?.id} />
        <div className="tl-floor" />
      </div>
      <h1 className="sr-only">Play</h1>
      <div className={s.inner}>
        <FlipThrough />
        <NowPlaying />
      </div>
    </div>
  )
}

type Filter = 'all' | 'table' | 'dusty' | { shelf: string }

function FlipThrough() {
  const room = useRoom()
  const shelves = useShelves(room?.id ?? undefined)
  const records = useLiveRecords()
  const items = useStackItems()
  const lastPlayed = useLastPlayed()
  const openSheet = useUi((u) => u.openSheet)
  const [filter, setFilter] = useState<Filter>('all')
  const [idx, setIdx] = useState(0)
  const crate = useRef<HTMLDivElement>(null)

  const byPlace = useMemo(() => groupByPlace(records ?? []), [records])
  const now = Date.now()
  const dusty = useMemo(
    () =>
      (records ?? [])
        .map((r) => ({ r, days: daysSincePlayed(lastPlayed[r.id], r.added_at, now) }))
        .filter((x) => x.days >= DUSTY_DAYS)
        .sort((a, b) => b.days - a.days)
        .map((x) => x.r),
    [records, lastPlayed, now],
  )
  const everything = useMemo(
    () => [...(shelves ?? []).flatMap((sh) => byPlace.get(sh.id) ?? []), ...(byPlace.get('') ?? [])],
    [shelves, byPlace],
  )
  const list: LibraryRecord[] =
    filter === 'all'
      ? everything
      : filter === 'table'
        ? (byPlace.get('') ?? [])
        : filter === 'dusty'
          ? dusty
          : (byPlace.get(filter.shelf) ?? [])
  const at = Math.min(idx, Math.max(0, list.length - 1))
  const cur = list[at]
  const stacked = new Set((items ?? []).filter((i) => i.kind === 'record').map((i) => i.ref))
  const shelfName = new Map((shelves ?? []).map((sh) => [sh.id, sh.name]))

  const move = (d: number) => list.length && setIdx((at + d + list.length) % list.length)

  // ←/→ move through the crate (not while typing or in a sheet).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null
      if (t?.closest('input, textarea, select, [role="dialog"]')) return
      if (e.key === 'ArrowLeft') move(-1)
      if (e.key === 'ArrowRight') move(1)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  // Keep the current record centred, also after the filter changes the crate.
  // biome-ignore lint/correctness/useExhaustiveDependencies: filter and list length re-run the scroll on purpose
  useEffect(() => {
    const c = crate.current
    const el = c?.querySelector<HTMLElement>(`[data-ci="${at}"]`)
    if (c && el)
      c.scrollTo({ left: el.offsetLeft - c.clientWidth / 2 + el.clientWidth / 2, behavior: 'smooth' })
  }, [at, filter, list.length])

  if (!records) return <section className={s.panel} />

  const chips: { key: string; label: string; n: number; f: Filter }[] = [
    { key: 'all', label: 'Everything', n: records.length, f: 'all' },
    ...(shelves ?? []).map((sh) => ({
      key: sh.id,
      label: sh.name,
      n: byPlace.get(sh.id)?.length ?? 0,
      f: { shelf: sh.id } as Filter,
    })),
    { key: 'table', label: 'On the table', n: byPlace.get('')?.length ?? 0, f: 'table' },
    { key: 'dusty', label: 'Gathering dust', n: dusty.length, f: 'dusty' },
  ]
  const keyOf = (f: Filter) => (typeof f === 'string' ? f : f.shelf)
  const where = (r: LibraryRecord) => (r.shelf_id ? (shelfName.get(r.shelf_id) ?? 'A shelf') : 'On the table')

  return (
    <section className={s.panel} aria-label="Flip through">
      <div className={s.head}>
        <h2>Flip through</h2>
        <button
          type="button"
          className="btn sm"
          disabled={!list.length}
          onClick={() => setIdx(Math.floor(Math.random() * list.length))}
        >
          Pull one for me
        </button>
      </div>
      <div className="chips">
        {chips.map((c) => (
          <button
            key={c.key}
            type="button"
            className={`chip ${keyOf(filter) === c.key ? 'on' : ''}`}
            aria-pressed={keyOf(filter) === c.key}
            onClick={() => {
              setFilter(c.f)
              setIdx(0)
            }}
          >
            {c.label}
            <span className="mono">{c.n}</span>
          </button>
        ))}
      </div>
      {cur ? (
        <>
          <div className={s.crate} ref={crate}>
            <span className={s.pad} />
            {list.map((r, i) => (
              <button
                key={r.id}
                type="button"
                data-ci={i}
                data-record-id={r.id}
                className={`${s.ci} ${i === at ? s.cur : ''}`}
                aria-label={`${r.title} by ${r.artist}`}
                aria-current={i === at}
                onClick={() => (i === at ? openSheet({ kind: 'record', recordId: r.id }) : setIdx(i))}
              >
                <Cover record={r} />
              </button>
            ))}
            <span className={s.pad} />
          </div>
          <div className={s.meta}>
            <div className={s.t}>{cur.title}</div>
            <div className={s.a}>{cur.artist}</div>
            <div className={s.w}>
              {where(cur)} · {playedLabel(lastPlayed[cur.id], now)}
            </div>
          </div>
          <div className={s.actions}>
            <button type="button" className={s.arrow} aria-label="Previous record" onClick={() => move(-1)}>
              ←
            </button>
            <button type="button" className="btn primary" onClick={() => void putOn(cur.id)}>
              Put it on
            </button>
            <button
              type="button"
              className="btn"
              disabled={stacked.has(cur.id)}
              onClick={() => void stackWithUndo(cur.id, null)}
            >
              {stacked.has(cur.id) ? 'In the stack' : '+ Stack'}
            </button>
            <button type="button" className={s.arrow} aria-label="Next record" onClick={() => move(1)}>
              →
            </button>
          </div>
        </>
      ) : (
        <p className={s.nothing}>Nothing here yet.</p>
      )}
    </section>
  )
}

function NowPlaying() {
  const p = usePlayback()
  const room = useRoom()
  const records = useLiveRecords()
  const openSheet = useUi((u) => u.openSheet)
  const record = p.recordId ? records?.find((r) => r.id === p.recordId) : undefined
  const phone = isPhone()
  const vinyl = (room?.format ?? 'vinyl') === 'vinyl'
  const sides = vinyl && record?.kind === 'album'
  const half = sideBStart(p.tracks.length)

  useEffect(() => {
    void loadDevices()
  }, [])

  return (
    <section className={`${s.panel} ${s.np}`} aria-label="Now playing">
      <div className={s.npRow}>
        <Player size={phone ? 190 : 290} playing={p.playing} />
        <SleeveStand
          record={record ?? null}
          playing={p.playing}
          width={phone ? 100 : 130}
          onOpen={record ? () => openSheet({ kind: 'record', recordId: record.id }) : undefined}
        />
      </div>
      <div className={s.standShelf} />
      {record || p.now ? (
        <>
          <div className={s.npMeta}>
            <div className={s.t}>{record?.title ?? p.now?.track_name}</div>
            <div className={s.a}>{record?.artist ?? p.now?.artist_name}</div>
          </div>
          {p.sideBWait && (
            <div className={s.sideB} role="status">
              <p>Side A is over. Flip the record to keep going.</p>
              <button type="button" className="btn primary" onClick={() => void flipToSideB()}>
                Flip to side B
              </button>
            </div>
          )}
          <DevicePicker />
          {record &&
            (p.tracks.length ? (
              <ol className={s.tracks} aria-label="Tracks">
                {p.tracks.map((t, i) => (
                  // biome-ignore lint/suspicious/noArrayIndexKey: a playlist can hold the same track twice
                  <li key={`${t.uri}-${i}`}>
                    {sides && (i === 0 || i === half) && <div className={s.side}>Side {i ? 'B' : 'A'}</div>}
                    <button
                      type="button"
                      className={`${s.trk} ${t.uri === p.now?.track_uri ? s.on : ''}`}
                      onClick={() => void playTrack(i)}
                    >
                      <span className={s.i}>{i + 1}</span>
                      <span>{t.name}</span>
                      <span className={s.d}>{formatMs(t.duration_ms)}</span>
                    </button>
                  </li>
                ))}
              </ol>
            ) : p.tracksUnavailable === record.id ? (
              // Followed playlist (#42): no track list and no sides, just what Spotify is playing.
              <div className={s.note} role="status">
                <p>Spotify doesn’t share this playlist’s tracks.</p>
                {p.now?.track_name && (
                  <p className={s.nowTrack}>
                    Now playing: <b>{p.now.track_name}</b>
                    {p.now.artist_name ? ` · ${p.now.artist_name}` : ''}
                  </p>
                )}
              </div>
            ) : null)}
        </>
      ) : (
        <p className={s.note}>
          {vinyl
            ? 'Nothing on the platter. Pick a record, or drag one onto the turntable.'
            : `Nothing in the ${room?.format === 'cd' ? 'tray' : 'deck'}. Pick a record, or drag one onto the player.`}
        </p>
      )}
    </section>
  )
}

/** "Playing on" (UX spec §10): the Spotify Connect devices Spotify reports for this account. */
function DevicePicker() {
  const { devices, deviceId, now } = usePlayback()
  const active = deviceId ?? devices.find((d) => d.is_active)?.id ?? ''
  if (!devices.length)
    return (
      <div className={s.devrow}>
        Playing on <b>{now?.device_name ?? 'no device yet'}</b>
      </div>
    )
  return (
    <label className={s.devrow}>
      Playing on
      <select
        value={active}
        onChange={(e) => void chooseDevice(e.target.value)}
        onFocus={() => void loadDevices()}
      >
        {!active && <option value="">Choose a device</option>}
        {devices
          .filter((d) => d.id)
          .map((d) => (
            <option key={d.id} value={d.id ?? ''} disabled={d.is_restricted}>
              {d.name} · {deviceNote(d.type)}
            </option>
          ))}
      </select>
    </label>
  )
}

function deviceNote(type: string): string {
  const t = type.toLowerCase()
  if (t === 'computer') return 'Spotify app'
  if (t === 'smartphone' || t === 'tablet') return 'Spotify app'
  if (t === 'speaker' || t === 'tv' || t === 'avr' || t === 'stb' || t === 'castvideo' || t === 'castaudio')
    return 'Spotify Connect'
  return type
}
