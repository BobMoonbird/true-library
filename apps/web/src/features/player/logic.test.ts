import type { NowPlaying } from '@tl/spotify'
import { describe, expect, test } from 'vitest'
import {
  daysSincePlayed,
  formatMs,
  playedLabel,
  recordEnded,
  recordOf,
  shouldPauseForSideB,
  sideBStart,
  type Track,
} from './logic'

const tracks = (n: number): Track[] =>
  Array.from({ length: n }, (_, i) => ({ uri: `spotify:track:t${i}`, name: `T${i}`, duration_ms: 1000 }))

const np = (over: Partial<NowPlaying> = {}): NowPlaying => ({
  is_playing: true,
  track_uri: 'spotify:track:t0',
  track_name: 'T0',
  artist_name: 'A',
  context_uri: 'spotify:album:a',
  album_uri: 'spotify:album:a',
  progress_ms: 10_000,
  duration_ms: 200_000,
  device_name: 'Phone',
  ...over,
})

describe('side B', () => {
  test('starts at the halfway track, side A gets the odd one', () => {
    expect(sideBStart(8)).toBe(4)
    expect(sideBStart(7)).toBe(4)
    expect(sideBStart(2)).toBe(1)
  })

  const base = { enabled: true, kind: 'album', tracks: tracks(8), alreadyFlipped: false }
  test('pauses when the first side B track plays', () => {
    expect(shouldPauseForSideB({ ...base, now: np({ track_uri: 'spotify:track:t4' }) })).toBe(true)
    expect(shouldPauseForSideB({ ...base, now: np({ track_uri: 'spotify:track:t3' }) })).toBe(false)
    expect(shouldPauseForSideB({ ...base, now: np({ track_uri: 'spotify:track:t5' }) })).toBe(false)
  })
  test('only once, only for albums, only when on and playing', () => {
    const now = np({ track_uri: 'spotify:track:t4' })
    expect(shouldPauseForSideB({ ...base, now, alreadyFlipped: true })).toBe(false)
    expect(shouldPauseForSideB({ ...base, now, kind: 'mixtape' })).toBe(false)
    expect(shouldPauseForSideB({ ...base, now, enabled: false })).toBe(false)
    expect(shouldPauseForSideB({ ...base, now: { ...now, is_playing: false } })).toBe(false)
    expect(
      shouldPauseForSideB({ ...base, now: np({ track_uri: 'spotify:track:t1' }), tracks: tracks(1) }),
    ).toBe(false)
  })
})

describe('recordEnded', () => {
  const t = tracks(3)
  const onLast = np({ track_uri: 'spotify:track:t2', progress_ms: 190_000 })
  test('Spotify stops and rewinds after the last track', () => {
    expect(recordEnded(onLast, np({ is_playing: false, progress_ms: 0 }), t)).toBe(true)
    expect(recordEnded(onLast, null, t)).toBe(true)
  })
  test('autoplay takes over with something else', () => {
    expect(recordEnded(onLast, np({ context_uri: null, track_uri: 'spotify:track:other' }), t)).toBe(true)
  })
  test('not while the last track is still going, or paused mid-track', () => {
    expect(recordEnded(onLast, { ...onLast, progress_ms: 195_000 }, t)).toBe(false)
    expect(recordEnded(onLast, { ...onLast, is_playing: false, progress_ms: 100_000 }, t)).toBe(false)
  })
  test('not when an earlier track was playing', () => {
    expect(recordEnded(np(), np({ is_playing: false, progress_ms: 0 }), t)).toBe(false)
    expect(recordEnded(onLast, null, [])).toBe(false)
  })
})

test('recordOf prefers the context, then the album', () => {
  const known = (id: string) => id === 'spotify:album:a' || id === 'spotify:playlist:p'
  expect(recordOf(np(), known)).toBe('spotify:album:a')
  expect(recordOf(np({ context_uri: 'spotify:playlist:p' }), known)).toBe('spotify:playlist:p')
  expect(recordOf(np({ context_uri: 'spotify:playlist:x' }), known)).toBe('spotify:album:a')
  expect(recordOf(np({ context_uri: null, album_uri: 'spotify:album:z' }), known)).toBeNull()
  expect(recordOf(null, known)).toBeNull()
})

test('last played labels and dust', () => {
  const day = 86_400_000
  const now = 1_000 * day
  expect(playedLabel(undefined, now)).toBe('not played here yet')
  expect(playedLabel(now - 1000, now)).toBe('played today')
  expect(playedLabel(now - day - 1, now)).toBe('played yesterday')
  expect(playedLabel(now - 12 * day, now)).toBe('last played 12 days ago')
  expect(daysSincePlayed(undefined, now - 100 * day, now)).toBe(100)
  expect(daysSincePlayed(now - 3 * day, now - 100 * day, now)).toBe(3)
  expect(formatMs(185_000)).toBe('3:05')
  expect(formatMs(null)).toBe('0:00')
})
