import type { User } from '@tl/spotify'
import { useEffect } from 'react'
import { create } from 'zustand'
import { getMeta, setMeta } from '../data/db'
import { db } from '../data/db-instance'
import { auth, handleLoginRedirect, onSessionLost, spotify } from './spotify'

/**
 * - signed-out: never signed in, or signed out on purpose.
 * - expired: Spotify ended the session (refresh token rejected). The library stays; only Spotify
 *   features pause until "Sign in again" (#43).
 */
export type SessionStatus = 'loading' | 'signed-out' | 'expired' | 'signed-in'

interface SessionState {
  status: SessionStatus
  user: User | null
  error: string | null
}

export const useSessionStore = create<SessionState>(() => ({ status: 'loading', user: null, error: null }))

/** Set when the session was lost rather than ended by the user; cleared on sign-in or sign-out. */
const LOST_KEY = 'spotify_session_lost'

/** Tells the app's other tabs to re-read the session (sign-in, sign-out, session lost). */
const channel = typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel('tl-session')
const announce = () => channel?.postMessage('changed')

let started = false

/** Run once at start-up: finish a login redirect, then load who is signed in. */
export async function startSession(): Promise<void> {
  if (started) return
  started = true
  onSessionLost(() => void markLost())
  if (channel) channel.onmessage = () => void loadSession()
  const error = await handleLoginRedirect()
  if (await auth.isSignedIn()) {
    // A fresh login replaces a lost session.
    if (await getMeta<boolean>(db, LOST_KEY)) {
      await setMeta(db, LOST_KEY, null)
      announce()
    }
  }
  await loadSession(error)
}

/** Read the session from IndexedDB (and Spotify, for who is signed in). */
async function loadSession(error: string | null = null): Promise<void> {
  if (!(await auth.isSignedIn())) {
    const lost = (await getMeta<boolean>(db, LOST_KEY)) === true
    useSessionStore.setState({ status: lost ? 'expired' : 'signed-out', user: null, error })
    return
  }
  try {
    const user = await spotify.me()
    await setMeta(db, 'user_id', user.id)
    useSessionStore.setState({ status: 'signed-in', user, error })
  } catch (e) {
    // Offline: stay usable from the local library. A rejected token has already called markLost.
    if (!(await auth.isSignedIn())) return
    useSessionStore.setState({
      status: 'signed-in',
      user: null,
      error: e instanceof Error ? e.message : String(e),
    })
  }
}

async function markLost(): Promise<void> {
  await setMeta(db, LOST_KEY, true)
  useSessionStore.setState({ status: 'expired', user: null })
  announce()
}

export function useSession(): SessionState {
  useEffect(() => {
    void startSession()
  }, [])
  return useSessionStore()
}

export async function signOut(): Promise<void> {
  await auth.signOut()
  await setMeta(db, LOST_KEY, null)
  useSessionStore.setState({ status: 'signed-out', user: null, error: null })
  announce()
}
