import { useState } from 'react'
import s from './SessionNotice.module.css'
import { signIn } from './spotify'
import { useSession } from './useSession'

/**
 * Shown when Spotify ended the session (#43). Gentle by design: the library, shelves and Stack are
 * all local and keep working; only Spotify features (play, import, search) wait for a new sign-in.
 */
export function SessionNotice() {
  const session = useSession()
  const [hidden, setHidden] = useState(false)
  if (session.status !== 'expired' || hidden) return null
  return (
    <section className={s.notice} role="dialog" aria-labelledby="session-notice-title">
      <h2 id="session-notice-title" className={s.title}>
        Spotify signed you out
      </h2>
      <p className={s.body}>Your records and shelves are safe here. Sign in again to play and add music.</p>
      <div className={s.actions}>
        <button type="button" className="btn sm" onClick={() => setHidden(true)}>
          Not now
        </button>
        <button type="button" className="btn sm dark" onClick={() => void signIn()}>
          Sign in again
        </button>
      </div>
    </section>
  )
}
