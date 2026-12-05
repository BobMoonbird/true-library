import { Link } from '@tanstack/react-router'
import { ScanPill } from '../features/find/ScanPill'
import { signIn } from '../session/spotify'
import { useSession } from '../session/useSession'
import { useUi } from '../state/ui'
import { Icon, type IconName } from '../ui/Icon'
import s from './Shell.module.css'

export const DESTINATIONS: { to: '/room' | '/find' | '/play'; label: string; icon: IconName }[] = [
  { to: '/room', label: 'Room', icon: 'room' },
  { to: '/find', label: 'Find', icon: 'find' },
  { to: '/play', label: 'Play', icon: 'play' },
]

export function TopBar() {
  const openSheet = useUi((u) => u.openSheet)
  const session = useSession()
  return (
    <header className={s.topbar}>
      <div className={s.brand}>
        <span className={s.disc} />
        True Library
      </div>
      <nav className={s.nav} aria-label="Main">
        {DESTINATIONS.map((d) => (
          <Link key={d.to} to={d.to}>
            {d.label}
          </Link>
        ))}
      </nav>
      <div className={s.right}>
        <ScanPill className={s.pill ?? ''} />
        <button type="button" className={s.pill} onClick={() => openSheet({ kind: 'style' })}>
          <Icon name="style" size={16} /> Style
        </button>
        {session.status === 'signed-in' ? (
          <span className={s.avatar} title={session.user?.display_name ?? 'Signed in with Spotify'}>
            {(session.user?.display_name ?? '♪').slice(0, 1).toUpperCase()}
          </span>
        ) : session.status === 'signed-out' || session.status === 'expired' ? (
          <button type="button" className="btn sm dark" onClick={() => void signIn()}>
            {session.status === 'expired' ? 'Sign in again' : 'Sign in with Spotify'}
          </button>
        ) : null}
      </div>
    </header>
  )
}

export function TabBar() {
  return (
    <nav className={s.tabbar} aria-label="Main">
      {DESTINATIONS.map((d) => (
        <Link key={d.to} to={d.to}>
          <Icon name={d.icon} size={22} />
          {d.label}
        </Link>
      ))}
    </nav>
  )
}
