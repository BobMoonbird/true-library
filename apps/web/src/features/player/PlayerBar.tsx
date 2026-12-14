import { Link } from '@tanstack/react-router'
import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useState } from 'react'
import { db } from '../../data/db-instance'
import { useStackItems } from '../../data/hooks'
import { Icon } from '../../ui/Icon'
import { Cover } from '../records/Cover'
import { formatMs } from './logic'
import s from './PlayerBar.module.css'
import { nextRecord, nextTrack, previousTrack, togglePlay, usePlayback, usePlaybackSync } from './usePlayback'

/** Progress of the current track, moved on locally between Spotify polls. */
export function useProgress(): { at: number; of: number } {
  const { now, receivedAt, playing } = usePlayback()
  const [, tick] = useState(0)
  useEffect(() => {
    if (!playing) return
    const t = setInterval(() => tick((n) => n + 1), 1000)
    return () => clearInterval(t)
  }, [playing])
  const of = now?.duration_ms ?? 0
  const base = now?.progress_ms ?? 0
  const at = Math.min(of, base + (playing && now?.is_playing ? Date.now() - receivedAt : 0))
  return { at, of }
}

/**
 * Player bar (desktop) and mini player (phone), UX spec §10. Both are drop targets
 * (`data-drop="player"`, wired by the drag engine) and follow Spotify while signed in.
 */
export function PlayerBar() {
  usePlaybackSync()
  const p = usePlayback()
  const record = useLiveQuery(
    async () => (p.recordId ? await db.records.get(p.recordId) : undefined),
    [p.recordId],
  )
  const room = useLiveQuery(() => db.rooms.toCollection().first(), [])
  const items = useStackItems()
  const nextId = items?.find((i) => i.kind === 'record')?.ref
  const next = useLiveQuery(async () => (nextId ? await db.records.get(nextId) : undefined), [nextId])
  const { at, of } = useProgress()
  const pct = of ? (at / of) * 100 : 0

  const title = record?.title ?? p.now?.track_name ?? 'Nothing playing'
  const line = record
    ? `${record.artist}${p.now?.track_name ? ` · ${p.now.track_name}` : ''}`
    : p.now
      ? (p.now.artist_name ?? '')
      : 'Drop a record on the player bar to play it'
  const device = p.now?.device_name ?? 'No device'
  const vinyl = (room?.format ?? 'vinyl') === 'vinyl'
  const canPlay = !!(record || p.now || nextId)
  const ppLabel = p.sideBWait ? 'Flip to side B' : p.playing ? 'Pause' : 'Play'

  // Nothing loaded on Spotify and no record: the player stays out of sight (it still shows while
  // dragging, as a drop target).
  const idle = !record && !p.now

  return (
    <div className={s.wrap} data-idle={idle || undefined}>
      <section className={s.pbar} data-drop="player" aria-label="Player">
        <Link to="/play" className={s.now}>
          {record ? <Cover record={record} className={s.cover} /> : <span className={s.disc} />}
          <div className={s.nowText}>
            <div className={s.t}>{title}</div>
            <div className={s.a}>{line}</div>
          </div>
        </Link>
        <div className={s.mid}>
          <div className={s.ctrls}>
            <button
              type="button"
              aria-label="Previous track"
              onClick={() => void previousTrack()}
              disabled={!p.now}
            >
              <Icon name="prev" size={18} />
            </button>
            <button
              type="button"
              className={s.pp}
              aria-label={ppLabel}
              onClick={() => void togglePlay(nextId)}
              disabled={!canPlay}
            >
              <Icon name={p.playing ? 'pause' : 'playFill'} size={20} />
            </button>
            <button type="button" aria-label="Next track" onClick={() => void nextTrack()} disabled={!p.now}>
              <Icon name="next" size={18} />
            </button>
          </div>
          <div className={s.prog}>
            <span>{formatMs(at)}</span>
            <div className={s.bar}>
              <div className={s.fill} style={{ width: `${pct}%` }} />
            </div>
            <span>{formatMs(of)}</span>
          </div>
        </div>
        <div className={s.right}>
          <span className={s.next}>
            {next ? (
              <>
                Up next: <b>{next.title}</b>
              </>
            ) : (
              'Play next is empty'
            )}
          </span>
          <Link to="/play" className={`${s.dev} ${p.now ? '' : s.off}`}>
            <i />
            {device}
          </Link>
        </div>
      </section>
      <section className={`${s.mini} ${p.playing ? s.on : ''}`} data-drop="player" aria-label="Mini player">
        {record && !vinyl ? <Cover record={record} className={s.cover} /> : <span className={s.disc} />}
        <Link to="/play" className={s.m}>
          <div className={s.t}>{title}</div>
          <div className={s.a}>
            {record || p.now
              ? `${record?.artist ?? p.now?.artist_name ?? ''} · on ${device}`
              : 'Tap a record, then Play'}
          </div>
        </Link>
        {canPlay && (
          <>
            <button type="button" aria-label={ppLabel} onClick={() => void togglePlay(nextId)}>
              <Icon name={p.playing ? 'pause' : 'playFill'} size={20} />
            </button>
            <button type="button" aria-label="Next record" onClick={() => void nextRecord(nextId)}>
              <Icon name="next" size={18} />
            </button>
          </>
        )}
        <div className={s.mprog}>
          <i style={{ width: `${pct}%` }} />
        </div>
      </section>
    </div>
  )
}
