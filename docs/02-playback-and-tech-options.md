# True Library — Playback & Tech Options

Nov 20, 2026 · @Boris

## Recommendation

**Don't build an audio player. Build a remote control for Spotify, plus an in-browser turntable on desktop.** True Library owns the library (shelves, stickers, bags); Spotify owns the audio.

1. **Phone (main case): remote-control mode.** Pressing Play on a bag calls the Web API player endpoints, and the music plays in the Spotify app already on the phone. Background play, lock screen, headphones, CarPlay and offline all just work, because they are Spotify's problem.
2. **Desktop browser: turntable mode.** The Web Playback SDK turns the True Library tab into a Spotify Connect device, so a bag can play inside our own UI.
3. **Behind one playback interface.** Both modes sit behind a small `Player` adapter (`play(bag)`, `pause`, `next`, `nowPlaying`). A later non-Spotify source (a self-hosted Navidrome server, say) becomes one more adapter, not a rewrite.

Stack: an installable web app (PWA) on static hosting, a tiny serverless function and database for sync, and **"Sign in with Spotify" as the only login.** Running cost should be zero on free tiers.

## Spotify constraints in 2026

A personal project fits Spotify's rules today, but only just, so we build for one listener and avoid depending on anything Spotify could cut.

**Development Mode is now the hobby tier.** Since the [February 2026 update](https://developer.spotify.com/blog/2026-02-06-update-on-developer-access-and-platform-security), a Development Mode app needs the owner on Spotify Premium, allows up to 5 authorised users, and is meant for personal, non-commercial use. If the owner's Premium lapses, the app stops working. Extended (public) access has been limited since May 2025 to established, large-scale apps, so True Library stays a personal tool unless we change sources.

**What we rely on is still there.** Per the [February 2026 changelog](https://developer.spotify.com/documentation/web-api/references/changes/february-2026):

| Need | Endpoint | Status |
| --- | --- | --- |
| Import saved albums | `GET /me/albums` | Available |
| Album details and tracks | `GET /albums/{id}` | Available; batch `GET /albums` removed, so fetch one at a time and cache |
| Save or un-save an album | `PUT` / `DELETE /me/library` (URIs) | New generic endpoint replaces the per-type ones |
| Search to add albums | `GET /search` | Max 10 results per page (was 50) |
| Play, pause, skip, queue, devices | `/me/player/*` | Available |
| Mixtapes (playlists) | `GET /playlists/{id}/items` | Track list only for playlists you own or collaborate on; playing any playlist by URI still works |
| Record label, popularity | album fields | Removed: no "search by label" in v1 |

**Original release year needs a second source.** An album's `release_date` is the date of that edition, so a 2019 remaster reads 2019. To show the original year beside it, look the album up in [MusicBrainz](https://musicbrainz.org/doc/MusicBrainz_API) by its UPC from `external_ids`, and cache the result.

**Branding rules shape the design.** Spotify's [design guidelines](https://developer.spotify.com/documentation/design) say album artwork must not be cropped, overlaid with images or text, or covered by playback controls, and Spotify content must link back to Spotify. So **stickers, "in a bag" markers and play buttons go beside or below the cover**, on the sleeve's edge or the shelf, never on the art. The shelf metaphor survives this well: covers stay pristine, the furniture carries the labels.

## Playback options compared

Remote control wins on the phone and the Web Playback SDK wins on desktop; embeds and other services are fallbacks or later bets.

| Option | Where audio plays | Phone | Desktop | Plays a whole bag | Build effort | Verdict |
| --- | --- | --- | --- | --- | --- | --- |
| **A. Remote-control Spotify** (Web API `/me/player`) | Spotify app on any device | Excellent: native app handles background and lock screen | Good, if the Spotify app is open | Yes: send the bag's tracks in order, or queue album by album | Low | **MVP default** |
| **B. Own turntable** ([Web Playback SDK](https://developer.spotify.com/documentation/web-playback-sdk)) | Inside the True Library tab | Fragile: autoplay and background limits; community reports of breakage on iOS and Android | Excellent | Yes, fully in our UI | Medium | **Desktop mode** |
| **C. Spotify embeds** ([iFrame API](https://developer.spotify.com/documentation/embeds/references/iframe-api)) | Spotify widget in our page | Previews only on mobile | Full tracks only when logged in to Spotify in that browser | One album per widget | Very low | Skip; maybe album previews |
| **D. Deep link** (`spotify:album:…`) | Spotify app, after leaving ours | Works | Works | No, one album | None | Fallback button |
| **E. Apple Music** ([MusicKit on the web](https://developer.apple.com/musickit/)) | Our page | Plays, but iOS stops the queue when the screen locks | Full tracks with a subscription; browser quirks | Yes | Medium, plus a separate catalogue | Later, if leaving Spotify |
| **F. Own files** ([Navidrome](https://www.navidrome.org/docs/overview/) / Subsonic API) | Our page, plain audio | Same background limits as any web player | Excellent | Yes | Medium, plus hosting a server and owning the files | Long-term "true" library |
| **G. TIDAL** ([SDK for Web](https://github.com/tidal-music/tidal-sdk-web)) | Our page | n/a | n/a | n/a | n/a | Not viable: third-party web playback is previews only |

Why not A everywhere: on desktop it needs the Spotify app open as a separate window, and the "turntable" feeling is stronger when the record spins in our own room. Why not B everywhere: mobile browsers suspend web audio and its JavaScript in the background, so a bag would stall between albums when the phone locks; MusicKit hits the [same wall on iOS](https://developer.apple.com/forums/thread/699926).

## Architecture

[embedded content: architecture · PWA, two playback adapters, sync API, Spotify]

Only library data crosses to our backend; audio always comes from Spotify, either into the Spotify app (phone) or into the browser tab (desktop).

## AI librarian: what it adds to the stack

**One new Worker route and two small tables; no new services.** The librarian suggests shelves and separator cards from your Spotify state (see `03-ai-librarian-strategy.md` for the full strategy, plan and evals).

- **Route:** `POST /librarian/plan` on the existing Worker. It enriches items via MusicBrainz (UPC from `external_ids`), calls the Claude API with a JSON schema, validates the plan (one album, one place; locked shelves untouched) and returns it. A separator-only variant takes one shelf.
- **Client:** a deterministic rules engine runs on the device first (new arrivals, heavy rotation from `/me/top`, playlist-seeded shelves, A–Z cards). Listening signals never leave it.
- **Data model additions:** `catalog_record` (upc, mbid, year, country, tags; cached forever) and `plan` (id, created_at, brief, json, status: proposed / partly applied / applied / undone). Shelves gain `locked` and separators gain `kind` (artist_letter, artist, era, theme, mood, format, custom).
- **Secrets and limits:** the Claude API key lives only in Worker secrets; daily cap of 10 full plans; MusicBrainz at 1 request/second with a descriptive User-Agent.
- **Compliance:** Spotify's Developer Policy III.14 forbids ingesting Spotify Content into an AI model, so the model sees only MusicBrainz records and your own words. Confirm with Spotify before turning the model on.

## Stack, auth and data

Everything here is chosen so one person can run it on free tiers and rebuild any part in a weekend.

| Layer | Choice | Why |
| --- | --- | --- |
| App | React + Vite + TypeScript, installable PWA | Biggest ecosystem for the hard UI parts; one codebase for phone and desktop |
| Feel | dnd-kit for drag-and-drop, Motion for physics-y transitions | Shelving and packing must feel like handling objects |
| Hosting | Cloudflare Pages (static) | Free, global, zero ops |
| Sync API | One Cloudflare Worker, ~10 routes | Holds no secrets beyond the database binding |
| Database | Cloudflare D1 (SQLite) | Relational fits shelves and bags; free tier is far more than one library needs |
| Local cache | IndexedDB | Opens instantly, browses offline, syncs when online |
| Images | Spotify cover URLs, loaded as is | No copying or cropping of artwork, per the branding rules |

**Auth is just "Sign in with Spotify".** The app uses the Authorization Code flow with PKCE straight from the browser, so there is no client secret and no auth server. The Worker checks each request by calling Spotify `GET /me` with the user's token (cached for a few minutes) and uses the Spotify user ID as the account key. No passwords, no user table beyond that ID, and Spotify's 5-user cap doubles as the allowlist.

**Data model (first cut):**

```
album      (spotify_uri PK, kind: album|playlist, title, artist, year, cover_url, added_at,
            shelf_id NULL = on the table, position, notes, status: saved|gone)
shelf      (id, name, kind: shelf|crate, order, room_id)
divider    (id, shelf_id, label, position)
sticker    (id, name, colour)
album_sticker (album_uri, sticker_id)
bag        (id, name, created_at)
bag_item   (bag_id, position, kind: album|mixtape|bag, ref)
room       (id, wallpaper)
```

Positions use fractional indexing (string keys between neighbours), so dropping an album between two others writes one row, not a renumbered shelf. `album.shelf_id` being a single column is the "one album, one place" rule enforced by the schema. Playlists (mixtapes) are rows of the same table with kind = playlist, so they get a shelf slot too.

## Risks and next steps

The biggest risk is Spotify, not code; we contain it by keeping our library data in our own database and playback behind an adapter.

| Risk | Impact | Mitigation |
| --- | --- | --- |
| Spotify tightens Development Mode again (it did in May 2025 and Feb 2026) | High: endpoints or access could disappear | Our data never lives only in Spotify; export to JSON from day one; adapter for a second source |
| Web Playback SDK breaks on a browser | Medium: desktop turntable down | Remote-control mode is always available as fallback |
| No active Spotify device when pressing Play on the phone | Low, annoying | Detect via `/me/player/devices`; offer "open Spotify" deep link, then retry |
| Sharing with friends later | Capped at 5 Premium users | Accept for now; a public version would need a different source |
| Branding rules vs. sleeve design | Low for a personal app, but it shapes taste | Never draw on artwork; labels on the furniture |
| Spotify reads the AI librarian as "ingesting Spotify Content into an AI model" (Developer Policy III.14) | High for the AI feature: access could be revoked | Model sees MusicBrainz data only; ask Spotify in writing first; rules-only librarian ships regardless |

**Next steps:**

- [ ] Register the Spotify app (Development Mode) and confirm `/me/albums`, `/me/player/play` and the Web Playback SDK work for my account
- [ ] Spike 1: PKCE login + import saved albums into a crate (local only)
- [ ] Spike 2: play a two-album bag in remote-control mode on the phone, and in turntable mode on desktop
- [ ] Spike 3: drag an album onto a shelf on mobile Safari and Chrome; judge the feel
- [ ] Then: Worker + D1 sync, wallpapers, and drag-to-pack: dragging a sleeve from any shelf onto the bag adds it (desktop and mobile), with no explanatory hint text in the UI
- [ ] Email Spotify developer support with the AI librarian data flow and get a written answer
- [ ] Measure the UPC → MusicBrainz match rate on the real library (gate: 85%+)

## Sources

- [Spotify: Update on Developer Access and Platform Security (Feb 2026)](https://developer.spotify.com/blog/2026-02-06-update-on-developer-access-and-platform-security)
- [Spotify: February 2026 Dev Mode migration guide](https://developer.spotify.com/documentation/web-api/tutorials/february-2026-migration-guide)
- [Spotify: Web API changelog, February 2026](https://developer.spotify.com/documentation/web-api/references/changes/february-2026)
- [Spotify: Development Mode quota updates (Jul 2026)](https://developer.spotify.com/blog/2026-07-23-web-api-quota-updates)
- [Spotify: Updating the criteria for extended access (Apr 2025)](https://developer.spotify.com/blog/2025-04-15-updating-the-criteria-for-web-api-extended-access)
- [Spotify: Web Playback SDK](https://developer.spotify.com/documentation/web-playback-sdk)
- [Spotify: iFrame API reference](https://developer.spotify.com/documentation/embeds/references/iframe-api)
- [Spotify: Design & Branding Guidelines](https://developer.spotify.com/documentation/design)
- [Apple: MusicKit](https://developer.apple.com/musickit/) and [forum thread on iOS background queue](https://developer.apple.com/forums/thread/699926)
- [TIDAL SDK for Web](https://github.com/tidal-music/tidal-sdk-web) and [announcement](https://github.com/orgs/tidal-music/discussions/40)
- [Navidrome overview](https://www.navidrome.org/docs/overview/)
