# ADR-003: Play opens Spotify; the turntable is a remote

- Status: accepted (supersedes the "SdkPlayer on desktop" part of docs/04 "Player adapters")
- Date: 2026-12-14
- Decided by: Boris (picked "links by default, plus an optional remote")

## Context

True Library planned two player adapters: remote control of the Spotify app on phones
(`/me/player`) and the Web Playback SDK in the desktop tab. The SDK never shipped (it was a stub that
fell back to remote), and starting playback through `PUT /me/player/play` caused most player bugs:
"Spotify isn't awake" when no device was active, device juggling, and commands failing while a
phone's Spotify app sat in the background (the iPhone pause bug, #59). In-app audio is also the part
of the product that leans hardest on Spotify's developer rules and on Premium.

## Decision

True Library plays no audio and does not start playback by itself. **Play opens the record in
Spotify**, and the turntable follows Spotify and works as a remote.

- **Play** ("Put it on", "Play now", a drop on the player, "Play all", the mini player's next
  record) opens the album or playlist in Spotify:
  - phone: the `spotify:album:…` app link; if the app hasn't taken over after 2 s (not installed),
    the open.spotify.com page opens instead;
  - desktop: `https://open.spotify.com/album/…` in one reused tab (`tl-spotify`), which the Spotify
    desktop app picks up when installed. If the browser blocks the tab, a toast offers "Open Spotify".
  - It works signed out too. The record leaves the Stack and counts as played here.
- **The remote** (unchanged UI): while Spotify plays anywhere, the player bar / mini player and the
  Play screen follow `/me/player` and offer pause/play, previous/next track, tapping a track, side B
  pause and "Playing on". When a remote command can't get through (no device, or Spotify asleep in
  the background), the toast offers "Open Spotify" instead of "try again".
- **The Stack** stays. Its first record opens in Spotify. While True Library is open and following,
  the next Stack record starts on the same device (remote `play` by context) when one ends. If that
  fails, a toast offers to open it in Spotify. Spotify's queue is still not used: queued tracks cut
  in after the current track, not after the record.
- The "Spotify isn't awake" sheet and the `SdkPlayer` adapter are gone. Scopes `streaming`,
  `user-read-email` and `user-read-private` are no longer requested.

## Consequences

- No more "no active device" path when starting a record; Premium only matters for the remote.
- Opening the album in Spotify shows the album page; on most clients the user presses play there
  once. True Library can't force it to start.
- Leaving True Library for Spotify (phone) means the Stack only advances while True Library is open.
- Tokens granted before this change still carry the old scopes; that is harmless, and a new sign-in
  asks for the smaller set.

## Alternatives considered

- **Links only** (no remote): simplest, but loses the turntable feel, side B pause and the Stack's
  auto-advance. Boris wanted to keep the turntable.
- **Keep the in-app player and fix bugs**: keeps the device juggling and the SDK work, and the bugs
  were structural.
- **Stack as one Spotify queue** (`/me/player/queue`): queued tracks interleave with the current
  record's tracks.
