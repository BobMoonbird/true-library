import type { LibraryRecord } from '@tl/core'
import {
  type Device,
  NoActiveDeviceError,
  type NowPlaying,
  type Player,
  problemOf,
  RemoteSpotifyPlayer,
  SdkPlayer,
  SPOTIFY_APP_LINK,
  toNowPlaying,
} from '@tl/spotify'
import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect } from 'react'
import { create } from 'zustand'
import { getMeta, setMeta } from '../../data/db'
import { db } from '../../data/db-instance'
import { explainSpotify, logSpotify } from '../../session/problems'
import { spotify } from '../../session/spotify'
import { useSessionStore } from '../../session/useSession'
import { useUi } from '../../state/ui'
import { toast } from '../../ui/toast'
import { stackRecordIds, takeOffStack } from '../play/stack'
import { recordEnded, recordOf, shouldPauseForSideB, sideBStart, type Track } from './logic'

/**
 * The turntable (build-plan step 9, UX spec §10). True Library has no audio of its own: it
 * remote-controls Spotify through one Player adapter and mirrors what Spotify reports here.
 *
 * A Stack plays one record at a time: the first record starts by its own context (so Spotify keeps
 * the album or playlist intact, followed playlists included), it leaves the Stack, and when it ends
 * the next Stack record starts. Spotify's own queue is not used, because queued tracks cut in
 * after the current track instead of after the record. This needs the app open to move on to the
 * next record; spike S2 (ADR-003) decides whether long Stacks go to Spotify in one call instead.
 */
export interface PlaybackState {
  /** The library record on the platter, or null (nothing, or something from outside the library). */
  recordId: string | null
  playing: boolean
  /** Last state Spotify reported, and when (for the progress bar between polls). */
  now: NowPlaying | null
  receivedAt: number
  /** Track list of `recordId` (empty while loading, or for playlists Spotify won't list). */
  tracks: Track[]
  /** Record whose track list Spotify refused to share (a followed playlist, since Feb 2026). */
  tracksUnavailable: string | null
  /** Paused at the end of side A, waiting for "Flip to side B". */
  sideBWait: boolean
  /** Record whose side B already started in this play, so it doesn't pause twice. */
  flippedFor: string | null
  /** Device chosen in "Playing on"; undefined lets Spotify use the active one. */
  deviceId: string | null
  devices: Device[]
  /** Record waiting for Spotify to wake up (the no-device sheet), and whether we're waiting now. */
  pending: string | null
  waking: boolean
  /** After a play command, ignore polls that still show the old context until this time. */
  expect: { uri: string; until: number } | null
}

export const usePlayback = create<PlaybackState>(() => ({
  recordId: null,
  playing: false,
  now: null,
  receivedAt: 0,
  tracks: [],
  tracksUnavailable: null,
  sideBWait: false,
  flippedFor: null,
  deviceId: null,
  devices: [],
  pending: null,
  waking: false,
  expect: null,
}))

const set = usePlayback.setState
const get = usePlayback.getState

let player: Player | null = null

/** Desktop gets the Web Playback SDK adapter (a stub that falls back to remote until spike S2). */
export function getPlayer(): Player {
  if (!player) {
    const opts = {
      deviceId: () => get().deviceId ?? undefined,
      // The chosen device is gone (Spotify app restarted): follow whichever device is active.
      onDeviceLost: () => set({ deviceId: null }),
    }
    const desktop = typeof window !== 'undefined' && window.matchMedia('(min-width: 900px)').matches
    player = desktop ? new SdkPlayer(spotify, opts) : new RemoteSpotifyPlayer(spotify, opts)
  }
  return player
}

/** Swap the adapter (tests). */
export function setPlayerForTests(p: Player | null): void {
  player = p
}

const signedIn = () => useSessionStore.getState().status === 'signed-in'

function couldNotReach(e: unknown, action = 'command') {
  logSpotify(action, e)
  if (e instanceof NoActiveDeviceError) return
  toast(explainSpotify(e))
}

/**
 * A player command failed. Spotify often did what we asked anyway (an unreadable reply, a stale
 * state, iOS dropping the answer while the app was in the background), so before telling the
 * user, read /me/player again: if it shows the wanted state, apply it quietly and report success
 * (#59). Premium and allowlist problems are explained straight away (#45).
 */
async function settle(
  action: string,
  e: unknown,
  done: (now: NowPlaying | null) => boolean,
): Promise<boolean> {
  logSpotify(action, e)
  const problem = problemOf(e)
  if (problem !== 'premium' && problem !== 'not-allowlisted' && problem !== 'no-device') {
    const now = await spotify
      .playbackState()
      .then(toNowPlaying)
      .catch(() => undefined)
    if (now !== undefined && done(now)) {
      set({ expect: null })
      await receive(now)
      return true
    }
  }
  if (problem !== 'no-device') toast(explainSpotify(e))
  return false
}

// ---------------------------------------------------------------------------------------------
// Putting records on

/**
 * Play a record now (UX spec §10: "Put it on", "Play now", a drop on the player). It leaves the
 * Stack if it was in it. Returns false if it didn't start; a missing device opens the
 * "Spotify isn't awake" sheet instead.
 */
export async function putOn(recordId: string): Promise<boolean> {
  if (!signedIn()) {
    toast('Sign in with Spotify to play records')
    return false
  }
  const record = await db.records.get(recordId)
  if (!record || record.status === 'removed') return false
  try {
    await getPlayer().play([{ uri: record.id }])
  } catch (e) {
    if (e instanceof NoActiveDeviceError) {
      logSpotify('play', e)
      set({ pending: record.id, waking: false })
      useUi.getState().openSheet({ kind: 'no-device' })
      return false
    }
    if (!(await settle('play', e, (now) => now?.context_uri === record.id && now.is_playing))) return false
  }
  await started(record)
  return true
}

async function started(record: LibraryRecord) {
  set({
    recordId: record.id,
    playing: true,
    sideBWait: false,
    flippedFor: null,
    tracks: [],
    now: null,
    receivedAt: Date.now(),
    expect: { uri: record.id, until: Date.now() + 10_000 },
  })
  await takeOffStack(record.id)
  await markPlayed(record.id)
  const room = await db.rooms.toCollection().first()
  toast(`${(room?.format ?? 'vinyl') === 'vinyl' ? 'Needle down' : 'Playing'} · ${record.title}`)
  void loadTracks(record)
}

async function loadTracks(record: LibraryRecord) {
  const id = record.id.split(':')[2] ?? ''
  let tracks: Track[] = []
  let unavailable = false
  try {
    tracks = record.kind === 'album' ? await spotify.albumTracks(id) : await spotify.playlistTracks(id)
  } catch {
    // Followed playlists: Spotify only lists tracks of playlists you own or collaborate on
    // (Feb 2026), and answers 403 for the rest. Say so instead of showing an empty list.
    unavailable = record.kind === 'mixtape'
  }
  if (get().recordId === record.id)
    set({
      tracks: tracks.map(({ uri, name, duration_ms }) => ({ uri, name, duration_ms })),
      tracksUnavailable: unavailable ? record.id : null,
    })
}

/** Start the Stack: its first record plays now, the rest follow one by one. */
export async function playStack(): Promise<void> {
  const [first] = await stackRecordIds()
  if (!first) {
    toast('Play next is empty')
    return
  }
  await putOn(first)
}

/** Next record from the Stack (mini player, and when a record ends). */
export async function nextRecord(): Promise<void> {
  const [first] = await stackRecordIds()
  if (first) {
    await putOn(first)
    return
  }
  toast('Play next is empty')
}

// ---------------------------------------------------------------------------------------------
// Transport

export async function togglePlay(): Promise<void> {
  const s = get()
  if (s.sideBWait) return flipToSideB()
  if (!s.playing && !s.now && !s.recordId) return playStack()
  const wasPlaying = s.playing
  set({ playing: !wasPlaying })
  try {
    await (wasPlaying ? getPlayer().pause() : getPlayer().resume())
  } catch (e) {
    // Nothing to resume on any device: put the record on again (or ask to wake Spotify). Only in
    // this case: any other failure must not restart the record from track 1 (#59).
    if (e instanceof NoActiveDeviceError) {
      logSpotify(wasPlaying ? 'pause' : 'resume', e)
      set({ playing: wasPlaying })
      if (!wasPlaying && s.recordId) await putOn(s.recordId)
      return
    }
    const ok = await settle(wasPlaying ? 'pause' : 'resume', e, (now) =>
      // Pausing when Spotify has nothing playing (or nothing at all) is a pause.
      wasPlaying ? !now?.is_playing : !!now?.is_playing,
    )
    if (!ok) set({ playing: wasPlaying })
  }
}

export async function nextTrack(): Promise<void> {
  const before = get().now?.track_uri ?? null
  await getPlayer()
    .next()
    .catch((e) => settle('next', e, (now) => !!before && !!now?.track_uri && now.track_uri !== before))
}

export async function previousTrack(): Promise<void> {
  const before = get().now?.track_uri ?? null
  await getPlayer()
    .previous()
    .catch((e) =>
      // "Previous" either goes back a track or back to the start of this one.
      settle(
        'previous',
        e,
        (now) => !!before && !!now?.track_uri && (now.track_uri !== before || (now.progress_ms ?? 0) < 5000),
      ),
    )
}

/** Tap a track in the track list. Starting on side B counts as having flipped. */
export async function playTrack(index: number): Promise<void> {
  const { recordId, tracks } = get()
  const track = tracks[index]
  if (!recordId || !track) return
  try {
    await getPlayer().playFrom(recordId, track.uri)
  } catch (e) {
    if (!(await settle('play track', e, (now) => now?.track_uri === track.uri && now.is_playing))) return
  }
  set({
    playing: true,
    sideBWait: false,
    flippedFor: index >= sideBStart(tracks.length) ? recordId : null,
    expect: { uri: recordId, until: Date.now() + 10_000 },
  })
}

export async function flipToSideB(): Promise<void> {
  set({ sideBWait: false, playing: true, flippedFor: get().recordId })
  await getPlayer()
    .resume()
    .catch(async (e) => {
      if (!(await settle('flip', e, (now) => !!now?.is_playing))) set({ playing: false })
    })
}

// ---------------------------------------------------------------------------------------------
// Devices and the "Spotify isn't awake" sheet

export async function loadDevices(): Promise<Device[]> {
  if (!signedIn()) return []
  try {
    const devices = await spotify.devices()
    set({ devices })
    return devices
  } catch {
    return get().devices
  }
}

export async function chooseDevice(deviceId: string): Promise<void> {
  set({ deviceId })
  await spotify.transfer(deviceId, get().playing).catch((e) => couldNotReach(e, 'transfer'))
}

/**
 * "Open Spotify and play": wake the app with the spotify: link, then look for a device every
 * 2 seconds for half a minute and play the pending record on the first one that shows up.
 */
export async function wakeSpotifyAndPlay(opts: { tries?: number; everyMs?: number } = {}): Promise<boolean> {
  const pending = get().pending
  set({ waking: true })
  try {
    window.location.href = SPOTIFY_APP_LINK
  } catch {
    // Some browsers refuse unknown schemes; the user can open Spotify by hand.
  }
  const tries = opts.tries ?? 15
  for (let i = 0; i < tries && get().waking; i++) {
    await new Promise((r) => setTimeout(r, opts.everyMs ?? 2000))
    const devices = await loadDevices()
    const device = devices.find((d) => d.is_active) ?? devices.find((d) => !d.is_restricted)
    if (device?.id) {
      set({ deviceId: device.id, waking: false, pending: null })
      useUi.getState().closeSheet()
      toast(`Spotify is awake on ${device.name}`)
      if (pending) await putOn(pending)
      return true
    }
  }
  if (get().waking) {
    set({ waking: false })
    toast('Spotify still isn’t awake. Open it, then try again.')
  }
  return false
}

export function notNow(): void {
  set({ pending: null, waking: false })
  useUi.getState().closeSheet()
}

// ---------------------------------------------------------------------------------------------
// Following Spotify

let handling = Promise.resolve()

/** Apply one state report from Spotify. Serialised so a slow step can't overlap the next poll. */
export function receive(now: NowPlaying | null): Promise<void> {
  handling = handling.then(() => onState(now)).catch(() => {})
  return handling
}

async function onState(now: NowPlaying | null): Promise<void> {
  const s = get()
  // Right after a play command Spotify can still report the old record for a moment.
  if (s.expect && Date.now() < s.expect.until && now?.context_uri !== s.expect.uri) return

  if (s.recordId && recordEnded(s.now, now, s.tracks)) {
    set({ now, receivedAt: Date.now(), playing: false })
    const [next] = await stackRecordIds()
    if (next) await putOn(next)
    return
  }

  const known = new Set(
    (await db.records.bulkGet([now?.context_uri, now?.album_uri].filter((u): u is string => !!u)))
      .filter((r) => r && r.status !== 'removed')
      .map((r) => r?.id as string),
  )
  const recordId = now ? recordOf(now, (id) => known.has(id)) : s.recordId
  const changed = recordId !== s.recordId
  set({
    now,
    receivedAt: Date.now(),
    playing: now?.is_playing ?? false,
    recordId,
    expect: null,
    ...(changed ? { tracks: [], sideBWait: false, flippedFor: null } : {}),
  })
  if (changed && recordId) {
    const record = await db.records.get(recordId)
    if (record) void loadTracks(record)
    return
  }

  const room = await db.rooms.toCollection().first()
  const record = recordId ? await db.records.get(recordId) : undefined
  const p = get()
  if (
    shouldPauseForSideB({
      enabled: (room?.side_b_pause ?? true) && (room?.format ?? 'vinyl') === 'vinyl',
      kind: record?.kind,
      tracks: p.tracks,
      now,
      alreadyFlipped: p.flippedFor === recordId,
    })
  ) {
    set({ sideBWait: true, playing: false, flippedFor: recordId })
    await getPlayer()
      .pause()
      .catch(() => {})
    toast('Side A is over. Flip the record to keep going.')
  }
}

/** Follow Spotify while signed in. Mounted once, by the player bar. */
export function usePlaybackSync(): void {
  const status = useSessionStore((s) => s.status)
  useEffect(() => {
    if (status !== 'signed-in') return
    return getPlayer().state$.subscribe((now) => void receive(now))
  }, [status])
}

// ---------------------------------------------------------------------------------------------
// Last played (this device only, never exported: only plays started here, never Spotify history)

const LAST_PLAYED = 'last_played'

async function markPlayed(recordId: string) {
  const map = (await getMeta<Record<string, number>>(db, LAST_PLAYED)) ?? {}
  map[recordId] = Date.now()
  await setMeta(db, LAST_PLAYED, map)
}

export function useLastPlayed(): Record<string, number> {
  return useLiveQuery(async () => (await getMeta<Record<string, number>>(db, LAST_PLAYED)) ?? {}, []) ?? {}
}
