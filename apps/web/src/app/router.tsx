import {
  createHashHistory,
  createRootRoute,
  createRoute,
  createRouter,
  redirect,
} from '@tanstack/react-router'
import { FindScreen } from '../features/find/FindScreen'
import { PlayScreen } from '../features/play/PlayScreen'
import { RoomScreen } from '../features/room/RoomScreen'
import { Shell } from './Shell'

/** Hash routing (ADR-001): #/room, #/find, #/play. GitHub Pages has no rewrites. */
const root = createRootRoute({ component: Shell })

const index = createRoute({
  getParentRoute: () => root,
  path: '/',
  beforeLoad: () => {
    throw redirect({ to: '/room' })
  },
})
const room = createRoute({ getParentRoute: () => root, path: '/room', component: RoomScreen })
const find = createRoute({
  getParentRoute: () => root,
  path: '/find',
  validateSearch: (s: Record<string, unknown>): { tab: 'search' | 'saved' } => ({
    tab: s.tab === 'saved' ? 'saved' : 'search',
  }),
  component: FindScreen,
})
const play = createRoute({ getParentRoute: () => root, path: '/play', component: PlayScreen })

export const router = createRouter({
  routeTree: root.addChildren([index, room, find, play]),
  history: createHashHistory(),
  defaultPreload: false,
})

declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router
  }
}
