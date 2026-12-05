import { useNavigate } from '@tanstack/react-router'
import { wallpapers } from '@tl/ui'
import { useEffect, useMemo } from 'react'
import { groupByPlace, useLiveRecords, useRoom, useShelves, useStackItems } from '../../data/hooks'
import { type ShelfLayout, useUi } from '../../state/ui'
import { Icon } from '../../ui/Icon'
import { Player, SideZone, SleeveStand } from '../player/Furniture'
import { usePlayback } from '../player/usePlayback'
import { WallPhotoLayer } from '../style/PhotoWall'
import { Bookcase } from './Bookcase'
import { RoomDecor, StackObject, TableObject } from './Objects'
import s from './Room.module.css'
import { matchesRoomQuery } from './search'

const LAYOUTS: [ShelfLayout, string][] = [
  ['spines', 'Spines'],
  ['covers', 'Covers'],
  ['bin', 'Flip bin'],
]

export function RoomScreen() {
  const room = useRoom()
  const shelves = useShelves(room?.id)
  const records = useLiveRecords()
  const stackItems = useStackItems()
  const { layout, setLayout, roomQuery, setRoomQuery, openDock, openSheet } = useUi()
  const playback = usePlayback()
  const navigate = useNavigate()

  const byPlace = useMemo(() => groupByPlace(records ?? []), [records])
  const byId = useMemo(() => new Map((records ?? []).map((r) => [r.id, r])), [records])
  const stacked = useMemo(
    () => new Set((stackItems ?? []).filter((i) => i.kind === 'record').map((i) => i.ref)),
    [stackItems],
  )
  const stackRecords = (stackItems ?? []).flatMap((i) => (i.kind === 'record' && byId.get(i.ref)) || [])
  const table = byPlace.get('') ?? []
  const q = roomQuery.trim()
  const hits = q ? (records ?? []).filter((r) => matchesRoomQuery(r, q)) : []

  // The first match scrolls into view.
  const firstHitId = hits[0]?.id
  useEffect(() => {
    if (!firstHitId) return
    document.querySelector(`[data-record-id="${CSS.escape(firstHitId)}"]`)?.scrollIntoView({
      block: 'nearest',
      inline: 'center',
      behavior: 'smooth',
    })
  }, [firstHitId])

  if (room === undefined || records === undefined) return null // loading from IndexedDB: a frame at most
  const wall = room ? wallpapers[room.wallpaper] : wallpapers.living_room
  const empty = records.length === 0

  const marksFor = (r: (typeof records)[number]) => ({
    playing: playback.recordId === r.id,
    stacked: stacked.has(r.id),
    hit: q ? matchesRoomQuery(r, q) : false,
    dim: q ? !matchesRoomQuery(r, q) : false,
  })
  const openRecord = (recordId: string) => openSheet({ kind: 'record', recordId })
  const playingRecord = playback.recordId ? (byId.get(playback.recordId) ?? null) : null
  const objects = (
    <>
      <StackObject records={stackRecords} onOpen={() => openDock('stack')} />
      <TableObject records={table} onOpen={() => openDock('table')} />
    </>
  )
  const shelfNames = [
    ...new Set(
      hits.map((r) => (r.shelf_id ? shelves?.find((x) => x.id === r.shelf_id)?.name : 'on the table')),
    ),
  ]

  return (
    <div
      className={s.room}
      data-room={room?.wallpaper ?? 'living_room'}
      data-layout={layout}
      data-room-light
      style={wall.dark ? ({ '--room-ink': 'var(--tl-paper)' } as React.CSSProperties) : undefined}
    >
      <div
        className={`${s.wall} tl-wall`}
        data-wallpaper={room?.wallpaper ?? 'living_room'}
        aria-hidden="true"
      >
        <WallPhotoLayer roomId={room?.id} />
        <div className="tl-floor" />
        <RoomDecor wallpaper={room?.wallpaper ?? 'living_room'} />
      </div>

      <div className={s.head}>
        <div>
          <h1>{room?.name ?? 'Living room'}</h1>
          <div className={s.sub}>
            {records.length} records · {shelves?.length ?? 0} shelves · {table.length} on the table
          </div>
        </div>
        {!empty && (
          <div className={s.tools}>
            <fieldset className={s.vseg} aria-label="Shelf layout">
              {LAYOUTS.map(([k, name]) => (
                <button key={k} type="button" aria-pressed={layout === k} onClick={() => setLayout(k)}>
                  {name}
                </button>
              ))}
            </fieldset>
            <label className={s.search}>
              <Icon name="find" size={18} />
              <input
                type="search"
                placeholder="Find in my room"
                value={roomQuery}
                onChange={(e) => setRoomQuery(e.target.value)}
                autoComplete="off"
                enterKeyHint="search"
                aria-label="Find in my room"
              />
            </label>
          </div>
        )}
      </div>

      {!empty && <div className={s.phoneObjs}>{objects}</div>}

      {q && (
        <p
          className={s.sub}
          style={{ position: 'relative', zIndex: 3, color: 'var(--room-ink)', margin: '-8px 0 14px' }}
        >
          {hits.length ? (
            <>
              {hits.length} match{hits.length > 1 ? 'es' : ''}: {shelfNames.join(', ')}.{' '}
              {hits.length === 1 && hits[0] && (
                <button
                  type="button"
                  className={s.ghostBtn}
                  style={{ height: 32 }}
                  onClick={() => firstHitId && openRecord(firstHitId)}
                >
                  Open
                </button>
              )}
            </>
          ) : (
            <>
              Nothing in your room matches.{' '}
              <button
                type="button"
                className={s.ghostBtn}
                style={{ height: 32 }}
                onClick={() => navigate({ to: '/find', search: { tab: 'search' } })}
              >
                Search Spotify
              </button>
            </>
          )}
        </p>
      )}

      {empty ? (
        <div className={s.empty}>
          <h2>An empty room</h2>
          <p>
            Bring in the albums and playlists you saved on Spotify. They land on the table first, then you
            give each one a place.
          </p>
          <button
            type="button"
            className="btn primary"
            onClick={() => navigate({ to: '/find', search: { tab: 'saved' } })}
          >
            Bring in my Spotify library
          </button>
        </div>
      ) : (
        <div className={s.inner}>
          <div>
            <Bookcase
              shelves={shelves ?? []}
              byShelf={byPlace}
              layout={layout}
              marksFor={marksFor}
              onOpenRecord={openRecord}
              onOpenShelf={(shelfId) => openSheet({ kind: 'shelf', shelfId })}
            />
            <div className={s.addShelf}>
              <button type="button" className={s.ghostBtn} onClick={() => openSheet({ kind: 'new-shelf' })}>
                + New shelf
              </button>
            </div>
          </div>
          <SideZone
            player={
              <>
                <Player size={210} playing={playback.playing} />
                <SleeveStand
                  record={playingRecord}
                  playing={playback.playing}
                  onOpen={playingRecord ? () => openRecord(playingRecord.id) : undefined}
                />
              </>
            }
            objects={objects}
          />
        </div>
      )}
    </div>
  )
}
