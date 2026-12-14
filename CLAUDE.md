# True Library — context for Claude Code

True Library is a personal music library manager that puts Spotify albums "back on a shelf": one room, shelves with one place per album, a table for new arrivals, archive crates, a Stack/bag of albums to play, and a turntable that opens records in Spotify and remote-controls it. Owner: bobmoonbird (GitHub). One listener for now, up to 5 under Spotify Development Mode.

## Read first

1. `docs/00-overview.md` — every decision so far, in one page.
2. `docs/build-plan.md` — **the ordered M0/M1 build plan.** Follow its steps in order.
3. `docs/04-technical-implementation-plan.md` — **the build spec**: repo layout, stack, schema v1, sync protocol, Spotify auth/scopes, Player adapters, CI/CD, milestones. When docs disagree, this one wins (it is the newest).
4. `docs/01-product-concept.md` — what and why; core loop, metaphor, scope.
5. `docs/02-playback-and-tech-options.md` — Spotify 2026 constraints and endpoints.
6. `docs/03-ai-librarian-strategy.md` — AI librarian (M3+ only; don't build early).
7. `prototypes/desktop.html`, `prototypes/mobile.html` — clickable UI reference; open in a browser. Match their look, layout and interaction patterns.
8. `design/` — design-canvas source (needs a runtime that isn't included; mine it for tokens, don't try to run it). See `design/README.md`.
9. `docs/research/licensing-and-royalties.md` — background only.

## Non-negotiables

- **One album, one place.** `record.shelf_id` is a single nullable column (NULL = on the table). Stacks/bags only reference records.
- **Local-first.** UI reads only from IndexedDB (Dexie). Spotify and the Worker write into it.
- **Never touch artwork.** Spotify cover URLs render as-is: no crop, overlay, or controls on the art. Labels go on the shelf lip / sleeve edge.
- **No audio engine, no starting playback ourselves.** Play opens the record in Spotify (app link on phones, open.spotify.com on desktop); the turntable follows and steers Spotify through `RemoteSpotifyPlayer` (`/me/player`). No Web Playback SDK. See `docs/adr/ADR-003-play-in-spotify-with-remote.md`.
- **PKCE only, no client secret anywhere.** Worker authenticates by calling Spotify `GET /me` with the user's token.
- **Never store listening signals** (top items, recently played) — compute on the fly (Spotify Developer Policy III.13).
- **No Spotify data to any AI model** (III.14). The librarian model, when it exists, sees MusicBrainz records + the user's own words only.
- Format (vinyl/CD/cassette) is a theme swap, never a data change. Vinyl first.

## Stack (from the plan)

pnpm monorepo · TypeScript strict · React 19 + Vite · TanStack Router + Query · Dexie · Zustand · dnd-kit · Motion · CSS Modules + tokens · Fontsource (Bricolage Grotesque, JetBrains Mono) · vite-plugin-pwa · Cloudflare Worker (Hono) + D1 · Vitest · Playwright + MSW · Biome · GitHub Actions · Renovate.

## Open decisions — ask, don't assume

- ~~Hosting for M1~~ **Decided:** GitHub Pages at https://bobmoonbird.github.io/true-library/ (see `docs/adr/ADR-001-hosting-github-pages.md`: base path, hash routing, 127.0.0.1 dev, Worker on Cloudflare from M2).
- ~~Repo visibility~~ **Decided:** public (2026-12-04).
- Custom domain, n8n hosting, Cloudflare account for the M2 Worker.
- Final name for the up-next pile ("Stack" in prototypes; "bag" in older docs). Use `stack` in code until decided.

## Working rules

- Build milestone by milestone (M0 → M1 → …); don't start the AI librarian before M3.
- Write an ADR in `docs/adr/` for each decision you make or the owner settles.
- Keep secrets out of the repo. The only secrets are `CLOUDFLARE_API_TOKEN` and (later) `ANTHROPIC_API_KEY`; the Spotify Client ID is public and goes in `.env.example`.
