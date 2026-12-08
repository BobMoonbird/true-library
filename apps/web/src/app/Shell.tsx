import { Outlet, useRouterState } from '@tanstack/react-router'
import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect } from 'react'
import { db } from '../data/db-instance'
import { Dock } from '../features/dock/Dock'
import { useAutoResync } from '../features/find/scan'
import { PlayerBar } from '../features/player/PlayerBar'
import { RoomLight } from '../features/room/light/RoomLight'
import { ShelvingLayer } from '../features/shelving/ShelvingLayer'
import { SessionNotice } from '../session/SessionNotice'
import { useUi } from '../state/ui'
import { SpotifyDebug } from '../ui/SpotifyDebug'
import { Toasts } from '../ui/Toasts'
import { SheetHost } from './SheetHost'
import s from './Shell.module.css'
import { TabBar, TopBar } from './TopBar'

const isPhone = () => window.matchMedia('(max-width: 899px)').matches

/**
 * Desktop: top bar · screen · dock · player bar. Phone: top bar · screen · dock · mini player ·
 * tab bar (UX spec §2). Wood and format live on <html> so tokens.css switches them everywhere.
 */
export function Shell() {
  const path = useRouterState({ select: (r) => r.location.pathname })
  const collapseDock = useUi((u) => u.collapseDock)
  const room = useLiveQuery(() => db.rooms.toCollection().first(), [])
  useAutoResync()

  // Moving to Find or Play on a phone collapses the dock.
  useEffect(() => {
    if (path !== '/room' && isPhone()) collapseDock()
  }, [path, collapseDock])

  useEffect(() => {
    document.documentElement.dataset.format = room?.format ?? 'vinyl'
    document.documentElement.dataset.wood = room?.wood ?? 'walnut'
    document.documentElement.dataset.shelfFrame = room?.shelf_frame ?? 'cabinet'
    document.documentElement.dataset.shelfEdge = room?.shelf_edge ?? 'standard'
    // Style → Show record names. Off: shelves and the dock hide titles; labels stay for screen readers.
    document.documentElement.dataset.recordNames = room?.show_record_names === false ? 'off' : 'on'
  }, [room?.format, room?.wood, room?.shelf_frame, room?.shelf_edge, room?.show_record_names])

  return (
    <div className={s.app}>
      <TopBar />
      <main className={s.main}>
        <div className={s.screen} key={path}>
          <Outlet />
        </div>
      </main>
      <Dock />
      <PlayerBar />
      <TabBar />
      <SheetHost />
      <Toasts />
      <RoomLight />
      <SpotifyDebug />
      <SessionNotice />
      <ShelvingLayer />
    </div>
  )
}
