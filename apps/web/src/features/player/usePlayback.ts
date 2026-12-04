import { create } from 'zustand'

/**
 * What is playing, for markers in the room and the stand. Placeholder until build-plan step 9
 * wires the Player adapters (RemoteSpotifyPlayer / SdkPlayer) into it.
 */
interface PlaybackState {
  recordId: string | null
  playing: boolean
}

export const usePlayback = create<PlaybackState>(() => ({ recordId: null, playing: false }))
