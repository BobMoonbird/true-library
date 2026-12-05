import { useState } from 'react'
import { debugEnabled, useSpotifyLog } from '../session/problems'

/** Small on-screen log of failed Spotify calls; only with `?debug` (see session/problems.ts). */
export function SpotifyDebug() {
  const [on] = useState(debugEnabled)
  const entries = useSpotifyLog((s) => s.entries)
  if (!on) return null
  return (
    <aside
      aria-label="Spotify log"
      style={{
        position: 'fixed',
        top: 8,
        right: 8,
        zIndex: 70,
        maxWidth: 'min(360px, calc(100vw - 16px))',
        maxHeight: '40vh',
        overflow: 'auto',
        background: 'rgba(0,0,0,0.8)',
        color: '#fff',
        font: '11px/1.4 var(--tl-font-mono, monospace)',
        padding: 8,
        borderRadius: 8,
        pointerEvents: 'auto',
      }}
    >
      <strong>Spotify log</strong>
      {entries.length === 0 && <div>No failed calls yet.</div>}
      {entries
        .slice()
        .reverse()
        .map((e) => (
          <div key={`${e.at}-${e.action}`}>
            {new Date(e.at).toLocaleTimeString()} {e.action}: {e.code}
            <div style={{ opacity: 0.7 }}>{e.message}</div>
          </div>
        ))}
    </aside>
  )
}
