import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../../data/db-instance'
import { Sheet } from '../../ui/Sheet'
import { notNow, usePlayback, wakeSpotifyAndPlay } from '../player/usePlayback'

/**
 * "Spotify isn't awake" (UX spec §10): the Web API's no-active-device error. Opening the Spotify
 * app with the spotify: link wakes it; we then wait for a device and play the record on it.
 */
export function NoDeviceSheet() {
  const { pending, waking } = usePlayback()
  const record = useLiveQuery(async () => (pending ? await db.records.get(pending) : undefined), [pending])
  return (
    <Sheet title="Spotify isn’t awake" onClose={notNow}>
      <p style={{ fontSize: 15, lineHeight: 1.5, marginBottom: 14 }}>
        To play {record ? `“${record.title}”` : 'this record'}, True Library needs Spotify open somewhere. On
        a phone, open the Spotify app once. On a computer, open Spotify there.
      </p>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <button
          type="button"
          className="btn primary block"
          disabled={waking}
          onClick={() => void wakeSpotifyAndPlay()}
        >
          {waking ? 'Waiting for Spotify…' : 'Open Spotify and play'}
        </button>
        <button type="button" className="btn block" onClick={notNow}>
          Not now
        </button>
      </div>
    </Sheet>
  )
}
