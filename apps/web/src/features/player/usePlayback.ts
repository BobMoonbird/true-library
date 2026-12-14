import type { LibraryRecord } from '@tl/core'
import {
  type Device,
  NoActiveDeviceError,
  type NowPlaying,
  type Player,
  problemOf,
  RemoteSpotifyPlayer,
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
import { toast, toastAction } from '../../ui/toast'
import { stackRecordIds, takeOffStack } from '../play/stack'
import { recordEnded, recordOf, shouldPauseForSideB, sideBStart, type Track } from './logic'
import { openInSpotify } from './openInSpotify'

/**
 * The turntable (build-plan step 9, UX spec §10, ADR-003). True Library has no audio of its own.
 * Playing a record opens it in Spotify (the app on a phone, open.spotify.com on desktop). Once
 * Spotify plays, the turntable follows it through /me/player and works as a remote: pause, skip,
 * tracks, side B pause, "Playing on".
 *
 * The Stack: its first record opens in Spotify and leaves the Stack. While True Library is open and
 * following, the next Stack record starts on the same device (remote) when one ends. Spotify's own
 * queue is not used, because queued tracks cut in after the current track instead of after the
 * record.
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
  expect: null,
}))

const set = usePlayback.setState
const get = usePlayback.getState

let player: Player | null = null

/** The remote, on phone and desktop alike (no Web Playback SDK, ADR-003). */
export function getPlayer(): Player {
  if (!player) {
    player = new RemoteSpotifyPlayer(spotify, {
      deviceId: () => get().deviceId ?? undefined,
      // The chosen device is gone (Spotify app restarted): follow whichever device is active.
      onDeviceLost: () => set({ deviceId: null }),
    })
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
  cantSteer(e)
  return false
}

/**
 * A remote command didn't get through. Premium and allowlist problems are explained; anything
 * else (no device, or a phone's Spotify app asleep in the background, as in the iPhone pause bug)
 * offers to open Spotify, which wakes it, instead of asking to try again.
 */
function cantSteer(e: unknown) {
  const problem = problemOf(e)
  if (problem === 'premium' || problem === 'not-allowlisted') {
    toast(explainSpotify(e))
    return
  }
  const uri = get().now?.context_uri ?? get().recordId
  toastAction(
    problem === 'no-device' ? 'Spotify isn’t playing anywhere.' : 'Spotify didn’t answer.',
    'Open Spotify',
    () => void openInSpotify(uri),
  )
}

const blocked = (recordId: string) =>
  toastAction('The browser blocked the Spotify tab.', 'Open Spotify', () => void putOn(recordId))

// ---------------------------------------------------------------------------------------------
// Putting records on

/**
 * Play a record now (UX spec §10: "Put it on", "Play now", a drop on the player): open it in
 * Spotify (ADR-003), which plays it; the turntable follows once it does. It leaves the Stack.
 * Works signed out too: Spotify does the playing. Call it straight from the click (no await
 * before it), so the browser allows the Spotify tab. Returns false if the tab was blocked.
 */
export function putOn(recordId: string): Promise<boolean> {
  if (!openInSpotify(recordId)) {
    blocked(recordId)
    return Promise.resolve(false)
  }
  return handedOver(recordId)
}

async function handedOver(recordId: string): Promise<boolean> {
  const record = await db.records.get(recordId)
  if (!record) return false
  await takeOffStack(record.id)
  await markPlayed(record.id)
  toast(`Opened in Spotify · ${record.title}`)
  return true
}

/**
 * Start a record on the device Spotify is already playing on (remote): the next Stack record
 * when one ends. If that fails, offer to open it in Spotify instead.
 */
async function playOnDevice(record: LibraryRecord): Promise<boolean> {
  try {
    await getPlayer().play([{ uri: record.id }])
  } catch (e) {
    if (!(e instanceof NoActiveDeviceError)) {
      if (await settle('play', e, (now) => now?.context_uri === record.id && !!now.is_playing)) {
        await started(record)
        return true
      }
      return false
    }
    logSpotify('play', e)
    toastAction(`Up next: ${record.title}`, 'Open Spotify', () => void putOn(record.id))
    return false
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

/**
 * Start the Stack ("Play all", the mini player's next record): its first record opens in Spotify,
 * the rest follow one by one while True Library is open. Callers pass the first record's id,
 * which they already show, so the Spotify tab opens within the click.
 */
export function playStack(firstId: string | null | undefined): Promise<boolean> {
  if (!firstId) {
    toast('Play next is empty')
    return Promise.resolve(false)
  }
  return putOn(firstId)
}

export const nextRecord = playStack

// ---------------------------------------------------------------------------------------------
// Transport

/** Play/pause. With nothing on Spotify yet, Play opens the last record (or `nextId`) there. */
export async function togglePlay(nextId?: string | null): Promise<void> {
  const s = get()
  if (s.sideBWait) return flipToSideB()
  if (!s.playing && !s.now) {
    await playStack(s.recordId ?? nextId)
    return
  }
  const wasPlaying = s.playing
  set({ playing: !wasPlaying })
  try {
    await (wasPlaying ? getPlayer().pause() : getPlayer().resume())
  } catch (e) {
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
// Devices ("Playing on")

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
    const record = next ? await db.records.get(next) : undefined
    if (record) await playOnDevice(record)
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
