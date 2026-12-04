import type { User } from '@tl/spotify'
import { useEffect } from 'react'
import { create } from 'zustand'
import { setMeta } from '../data/db'
import { db } from '../data/db-instance'
import { auth, handleLoginRedirect, spotify } from './spotify'

interface SessionState {
  status: 'loading' | 'signed-out' | 'signed-in'
  user: User | null
  error: string | null
}

export const useSessionStore = create<SessionState>(() => ({ status: 'loading', user: null, error: null }))

let started = false

/** Run once at start-up: finish a login redirect, then load who is signed in. */
export async function startSession(): Promise<void> {
  if (started) return
  started = true
  const error = await handleLoginRedirect()
  if (!(await auth.isSignedIn())) {
    useSessionStore.setState({ status: 'signed-out', user: null, error })
    return
  }
  try {
    const user = await spotify.me()
    await setMeta(db, 'user_id', user.id)
    useSessionStore.setState({ status: 'signed-in', user, error })
  } catch (e) {
    // Offline or token revoked: stay usable from the local library.
    const signedIn = await auth.isSignedIn()
    useSessionStore.setState({
      status: signedIn ? 'signed-in' : 'signed-out',
      user: null,
      error: e instanceof Error ? e.message : String(e),
    })
  }
}

export function useSession(): SessionState {
  useEffect(() => {
    void startSession()
  }, [])
  return useSessionStore()
}

export async function signOut(): Promise<void> {
  await auth.signOut()
  useSessionStore.setState({ status: 'signed-out', user: null, error: null })
}
