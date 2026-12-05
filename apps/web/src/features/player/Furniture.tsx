import type { Format, LibraryRecord } from '@tl/core'
import type { ReactNode } from 'react'
import { useRoom } from '../../data/hooks'
import { Cover } from '../records/Cover'
import s from './Furniture.module.css'

/** Vinyl turntable. */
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

/**
 * Tray CD player (design/boards/Desktop-CD): brushed-silver body, the disc under a smoked lid,
 * an amber display. Same footprint and drop target as the turntable.
 */
export function CdPlayer({ size = 210, playing = false }: { size?: number; playing?: boolean }) {
  return (
    <div
      className={`${s.cd} ${playing ? s.on : ''}`}
      style={{ '--s': `${size}px` } as React.CSSProperties}
      data-drop="player"
      data-player="cd"
      title="Drop a record here to play it"
    >
      <div className={s.slot} />
      <div className={s.well}>{playing && <div className={s.disc} />}</div>
      <div className={s.amber}>{playing ? '▶ PLAY' : '■ STOP'}</div>
      <div className={s.cdKeys}>
        <i />
        <i />
        <i />
      </div>
    </div>
  )
}

/**
 * Tape deck (design/boards/Desktop-Cassette): dark body, a cassette window with two reels that
 * turn while playing, and a row of piano keys. Same footprint and drop target as the turntable.
 */
export function TapeDeck({ size = 210, playing = false }: { size?: number; playing?: boolean }) {
  return (
    <div
      className={`${s.deck} ${playing ? s.on : ''}`}
      style={{ '--s': `${size}px` } as React.CSSProperties}
      data-drop="player"
      data-player="cassette"
      title="Drop a record here to play it"
    >
      <div className={s.bay}>
        <div className={s.tape}>
          <div className={s.jlabel}>
            <span>{playing ? 'SIDE A' : 'C-46'}</span>
          </div>
          <div className={s.window}>
            <i className={s.reel} />
            <i className={s.reel} />
          </div>
        </div>
      </div>
      <div className={s.keys}>
        <i />
        <i className={playing ? s.down : ''} />
        <i />
        <i className={playing ? '' : s.down} />
      </div>
    </div>
  )
}

const PLAYERS: Record<Format, typeof Turntable> = {
  vinyl: Turntable,
  cd: CdPlayer,
  cassette: TapeDeck,
}

/**
 * The player furniture for the room's format (Style → Format). Format is a theme swap only:
 * every player is the same drop target and plays the same way.
 */
export function Player(props: { size?: number; playing?: boolean }) {
  const room = useRoom()
  const Deck = PLAYERS[room?.format ?? 'vinyl']
  return <Deck {...props} />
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
