import type { LibraryRecord } from '@tl/core'
import type { ReactNode } from 'react'
import { Cover } from '../records/Cover'
import s from './Furniture.module.css'

/** Vinyl turntable. CD player and cassette deck arrive with the formats (post-MVP). */
export function Turntable({ size = 210, playing = false }: { size?: number; playing?: boolean }) {
  return (
    <div
      className={`${s.turn} ${playing ? s.on : ''}`}
      style={{ '--s': `${size}px` } as React.CSSProperties}
      data-drop="player"
      title="Drop a record here to play it"
    >
      <div className={s.platter}>{playing && <div className={s.vinyl} />}</div>
      <div className={s.arm} />
      <div className={s.led}>33⅓ · {playing ? 'PLAYING' : 'STANDBY'}</div>
    </div>
  )
}

/** The now-playing sleeve stand beside the player (UX spec §3, §10). */
export function SleeveStand({
  record,
  playing,
  width = 104,
  onOpen,
}: {
  record: LibraryRecord | null
  playing: boolean
  width?: number
  onOpen?: (() => void) | undefined
}) {
  return (
    <button
      type="button"
      className={s.stand}
      style={{ '--w': `${width}px` } as React.CSSProperties}
      data-drop="player"
      onClick={onOpen}
      disabled={!record}
      title="Now playing stand"
    >
      {record ? (
        <Cover record={record} className={s.sleeve} />
      ) : (
        <div className={s.sleeveEmpty}>the sleeve of what’s playing stands here</div>
      )}
      <div className={s.ledge} />
      <div className={s.feet}>
        <i />
        <i />
      </div>
      <div className={s.cap}>{record ? (playing ? 'now playing' : 'paused') : 'empty stand'}</div>
    </button>
  )
}

/** Desktop side zone: player and stand on a sideboard, room objects below. */
export function SideZone({ player, objects }: { player: ReactNode; objects: ReactNode }) {
  return (
    <div className={s.sideZone}>
      <div className={s.onTop}>{player}</div>
      <div className={s.sideboard}>
        <div className={s.door} />
        <div className={s.door} />
      </div>
      <div className={s.legs}>
        <i />
        <i />
      </div>
      <div className={s.objs}>{objects}</div>
    </div>
  )
}
