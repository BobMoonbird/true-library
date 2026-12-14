import { describe, expect, test } from 'vitest'
import { spotifyAppLink, spotifyWebUrl } from './config'

describe('Spotify links (ADR-003)', () => {
  test('the app link is the record’s Spotify URI', () => {
    expect(spotifyAppLink('spotify:album:abc')).toBe('spotify:album:abc')
  })
  test('the web link opens the album or playlist page', () => {
    expect(spotifyWebUrl('spotify:album:abc')).toBe('https://open.spotify.com/album/abc')
    expect(spotifyWebUrl('spotify:playlist:p1')).toBe('https://open.spotify.com/playlist/p1')
    expect(spotifyWebUrl('nonsense')).toBe('https://open.spotify.com/')
  })
})
