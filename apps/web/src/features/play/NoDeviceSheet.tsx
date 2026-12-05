import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../../data/db-instance'
import { Sheet } from '../../ui/Sheet'
import { notNow, usePlayback, wakeSpotifyAndPlay } from '../player/usePlayback'

const WEB_PLAYER = 'https://open.spotify.com/'

/**
 * "Spotify isn't awake" (UX spec §10): the Web API's no-active-device error. Opening the Spotify
 * app with the spotify: link wakes it; we then wait for a device and play the record on it.
 */
export function NoDeviceSheet() {
  const { pending, waking } = usePlayback()
  const record = useLiveQuery(async () => (pending ? await db.records.get(pending) : undefined), [pending])
  const name = record ? `“${record.title}”` : 'this record'
  // Same breakpoint as getPlayer(): desktop gets the Web Playback SDK adapter.
  const desktop = window.matchMedia('(min-width: 900px)').matches
  return (
    <Sheet title="Spotify isn’t awake" onClose={notNow}>
      {desktop ? (
        // #44: desktop uses the SDK stub until spike S2, so this browser can't play by itself yet.
        <p style={{ fontSize: 15, lineHeight: 1.5, marginBottom: 14 }}>
          To play {name}, open Spotify on any device: the Spotify app on this computer or your phone, or the{' '}
          <a href={WEB_PLAYER} target="_blank" rel="noreferrer">
            web player at open.spotify.com
          </a>{' '}
          in another tab. True Library can’t play in this browser on its own yet.
        </p>
      ) : (
        <p style={{ fontSize: 15, lineHeight: 1.5, marginBottom: 14 }}>
          To play {name}, True Library needs Spotify open somewhere. On a phone, open the Spotify app once. On
          a computer, open Spotify there.
        </p>
      )}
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
