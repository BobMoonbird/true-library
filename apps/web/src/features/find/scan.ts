import { problemOf } from '@tl/spotify'
import { useEffect } from 'react'
import { create } from 'zustand'
import { db } from '../../data/db-instance'
import { NOT_ALLOWLISTED } from '../../session/problems'
import { clearCheckpoint, scanWithCheckpoint } from './checkpoint'
import { applyScan, type Scan, type ScanProgress, writeContext } from './library'
import { type FindSource, useFindSource } from './source'

/** Resync while the app is open (docs/04 "Import and resync"): on open and every 30 minutes. */
export const RESYNC_EVERY_MS = 30 * 60 * 1000

interface ScanState {
  status: 'idle' | 'scanning' | 'done' | 'error'
  progress: ScanProgress | null
  scan: Scan | null
  scannedAt: number | null
  error: string | null
  /** Started from Find (the user is waiting on it), not a quiet background resync. */
  foreground: boolean
}

export const useScan = create<ScanState>(() => ({
  status: 'idle',
  progress: null,
  scan: null,
  scannedAt: null,
  error: null,
  foreground: false,
}))

let running: Promise<Scan | null> | null = null

/**
 * Read the whole Spotify library and apply it (refresh + ghosts, no new arrivals). One scan at a
 * time; a second caller gets the running one. It runs outside any screen, so leaving Find doesn't
 * stop it, and an interrupted scan resumes from its checkpoint.
 */
export function runScan(source: FindSource, opts: { foreground?: boolean } = {}): Promise<Scan | null> {
  if (opts.foreground) useScan.setState({ foreground: true })
  if (running) return running
  useScan.setState({ status: 'scanning', progress: null, error: null, foreground: !!opts.foreground })
  running = (async () => {
    try {
      const scan = await scanWithCheckpoint(db, source, (progress) => useScan.setState({ progress }))
      await applyScan(db, scan, await writeContext(db))
      await clearCheckpoint(db)
      useScan.setState({ status: 'done', scan, scannedAt: Date.now(), progress: null })
      return scan
    } catch (e) {
      const error =
        problemOf(e) === 'not-allowlisted' ? NOT_ALLOWLISTED : e instanceof Error ? e.message : String(e)
      useScan.setState({ status: 'error', progress: null, error })
      return null
    } finally {
      running = null
    }
  })()
  return running
}

/** Forget the scan (sign-out, or after a demo reset). */
export function resetScan(): void {
  useScan.setState({
    status: 'idle',
    progress: null,
    scan: null,
    scannedAt: null,
    error: null,
    foreground: false,
  })
  void clearCheckpoint(db)
}

/** Keeps the library in step with Spotify while the app is open. Mounted once, in the shell. */
export function useAutoResync(): void {
  const source = useFindSource()
  useEffect(() => {
    if (!source || source.demo) return
    const tick = () => {
      const { scannedAt, status } = useScan.getState()
      if (status === 'scanning') return
      if (scannedAt === null || Date.now() - scannedAt >= RESYNC_EVERY_MS) void runScan(source)
    }
    tick()
    const id = setInterval(tick, 60_000)
    return () => clearInterval(id)
  }, [source])
}
