# True Library — build plan for M0 and M1

- Status: **approved and in progress** (UX final since 2026-12-04: `docs/ux-spec.md`)
- Date: 2026-12-04
- Based on: `KICKOFF.md`, `docs/04-technical-implementation-plan.md`, `docs/02-playback-and-tech-options.md` (spikes), ADR-001 (GitHub Pages)

**Goal of M1 (v0.1):** Boris uses True Library daily at https://bobmoonbird.github.io/true-library/ — sign in with Spotify, import saved albums and playlists onto the table, arrange them on shelves, pile records on the Stack and play them through Spotify. All data is local (IndexedDB); export to JSON. No server yet.

**How to read this:** steps run in order unless marked *parallel*. Each step is one or a few small PRs, ends with green CI, and lists what Boris can check. ★ marks a checkpoint where Boris looks at something real before we go on.

**Status (2026-12-04):** steps 1–4, the step 6 data layer, 12 and 13 are merged. Steps 5 and 7 (shell + room skeleton) are in the `m1/07-shell` PR. Steps 8–11 run in parallel threads, split below. S1 and S2 still wait for Boris's OK to deploy.

## Parallel split for steps 6–11

The final UX is in `docs/ux-spec.md`; §13 maps its sections to these steps. Each thread owns its folder and branch. Shared files (`app/Shell.tsx`, `app/SheetHost.tsx`, `app/router.tsx`, `ui/*`, `data/hooks.ts`, `state/ui.ts`) change only through small, additive edits; replace your own `SheetHost` case, don't restructure the file.

| Thread | Steps | Branch | Owns | Touches lightly |
|---|---|---|---|---|
| A. Shelving | 8 | `m1/08-shelving` | `features/shelving/*` (record sheet, Place sheet, shelf + new shelf sheets, drag engine, undo history, remove/restore actions) | `SheetHost` cases record/place/shelf/new-shelf; `data-drop` hooks in `features/room/Bookcase.tsx`; card drag in `features/dock/Dock.tsx` |
| B. Stack + Play | 9 | `m1/09-play` | `features/player/*`, `features/play/*`, Stack actions | `SheetHost` case no-device; Stack tab in `Dock.tsx`; `data-drop="player"` |
| C. Find + import | 6, 10 | `m1/10-find` | `features/find/*`, Spotify search call in `packages/spotify` | Empty-room card in `RoomScreen.tsx` |
| D. Style | 11 | `m1/11-style` | `features/style/*` | `SheetHost` case style |

Each thread rebases on `main` after the shell PR merges and adds its own E2E spec file in `apps/web/e2e/` (one file per thread). `?demo` / `?demo=reset` seeds a demo library for local testing.

---

## Overview

| # | Step | Delivers | Depends on |
|---|------|----------|------------|
| 0 | Repo + decisions | This repo, ADR-001, this plan | — |
| **M0 — spikes (prove the risky parts, throwaway code)** ||||
| S1 | Pages + base path + PKCE login | Login round trip on prod URL and on 127.0.0.1 | 0 |
| S2 | Playing a Stack | Answer: how many track URIs per play call; remote vs SDK | S1 |
| S3 | ~~Shelving gesture on touch~~ | **Closed** by the final UX (`docs/ux-spec.md` §1, §6): drag everywhere (press-and-hold on touch) plus the Place sheet | — |
| S4 | ~~UX review of the prototypes~~ | **Closed** 2026-12-04: prototype v2 is the final MVP UX (`prototypes/v2/index.html`, `docs/ux-spec.md`) | — |
| **M1 — local MVP (v0.1)** ||||
| 1 | Workspace + CI skeleton | pnpm monorepo, Biome, Vitest, Playwright, CI | M0 done |
| 2 | `packages/core` | Schema v1 (zod), fractional index, "one album, one place" | 1 |
| 3 | `packages/ui` | Tokens, fonts, vinyl Sleeve / ShelfRail / Deck | 1 (*parallel* to 2) |
| 4 | `packages/spotify` | PKCE, refresh, rate-limited queue, typed calls, Player | 1, S1, S2 |
| 5 | App shell + deploy | Router, 3 destinations (Room, Find, Play) + Style sheet, dock, Dexie, PWA, manual Pages workflow | 2, 3 |
| 6 | Sign in + import | Albums + playlists land "On the table" | 4, 5 |
| 7 | Room screen | Wallpaper, bookcase in 3 layouts, table + Stack objects, turntable, sleeve stand | 3, 5 |
| 8 | Shelving | Record sheet, Place sheet, drag (mouse + touch), shelves, undo, remove/restore | 7 |
| 9 | Stack + play | Stack, player bar, Play screen, sleeve stand, side B pause | 4, 7, S2 |
| 10 | Find | Search Spotify, Saved on Spotify (import UI), removed list | 6 (*parallel* to 8–9) |
| 11 | Style | Style sheet: wallpaper, wood, format (vinyl only), side B pause | 7 (*parallel* to 8–10) |
| 12 | Export | Download library as JSON | 2, 5 |
| 13 | `apps/api` stub | Hono `/health` + D1 migration v1, not deployed | 2 (*any time*) |
| 14 | Polish + release v0.1 | Perf budget, a11y, E2E for the core loop, tag | all |

---

## Step 0 — Repo and decisions (this PR)

- Public repo `bobmoonbird/true-library` (decided 2026-12-04) seeded with the handoff bundle (`docs/`, `prototypes/`, `design/`, `CLAUDE.md`, `KICKOFF.md`).
- `docs/adr/ADR-001-hosting-github-pages.md`, `docs/adr/ADR-000-template.md`, `.env.example`.
- **Decisions still open** (none block M0):
  - Name of the up-next pile (`stack` in code until decided).
  - Cloudflare account for the M2 Worker (not needed in M1).
  - Custom domain, n8n hosting (not needed in M1).

## M0 — spikes

Spikes live on short-lived `spike/*` branches and are not merged into `main` (except S1's deploy workflow, which step 5 reuses). Each ends with a short note in `docs/spikes/` and, where it settles something, an ADR.

### S1 — GitHub Pages, base path and PKCE login

- **Build:** one-page Vite app with `base: '/true-library/'` for build and `/` for dev, dev server on `127.0.0.1:5173`; PKCE login using the redirect URI `origin + BASE_URL`; after login show `GET /me` and the count from `GET /me/albums`. Deploy with a minimal `deploy-web.yml` (Pages source "GitHub Actions").
- **Proves:** both registered redirect URIs work exactly as registered; tokens survive reload in IndexedDB; refresh works; the hash router leaves `?code=` alone; a service worker can register under `/true-library/`.
- **Boris checks ★:** open the production URL on phone and desktop, sign in, see your album count.
- **Needs:** Boris's OK to deploy this spike page.

### S2 — Playing a Stack

- **Build:** on the S1 page, pick two albums and play them as one Stack: (a) remote control of the Spotify app via `PUT /me/player/play` with flattened track URIs; (b) in a desktop tab via the Web Playback SDK device. Try 50, 100, 300, 800 URIs.
- **Proves:** the URI limit per play call; whether long Stacks need "play first album + queue the rest" (`POST /me/player/queue`); the "no active device" path (deep link `spotify:` then retry); SDK loads under the Pages CSP meta tag.
- **Outcome:** ADR-003 "How a Stack plays". If the limit is low, M1 plays one album and queues the rest (plan, Milestones section).
- **Boris checks ★:** press play on the phone page, music starts in the Spotify app; same in a desktop browser tab.

### S3 — Shelving gesture on touch (*parallel*)

- **Build:** a bare shelf with 30 sleeves using dnd-kit pointer + touch sensors, next to the mobile prototype's "Place" sheet.
- **Proves:** whether drag feels acceptable on iOS Safari and Android Chrome, or touch stays sheet-only (current prototype direction) with drag for desktop.
- **Outcome:** confirm or change the "Desktop drags, touch places" rule.

### S4 — UX review of the prototypes (*parallel, separate thread*)

- Running now in its own thread: rebuild the plain HTML prototype to evaluate the UX.
- **Outcome:** a short list of UX changes. Anything accepted goes into steps 7–11 below before they start.

**M0 exit:** S1–S3 notes written, ADR-003 (Stack playback) and any gesture/UX changes agreed with Boris. Tag nothing.

## M1 — local MVP

### 1. Workspace and CI skeleton

- **Delivers:** pnpm workspace matching the plan's tree (`apps/web`, `apps/api`, `packages/core|spotify|ui`, `evals/` placeholder); TypeScript strict with project references; Biome; Vitest; Playwright; `.github/workflows/ci.yml` (install, lint, typecheck, unit tests, build, E2E) on every PR; Renovate config; issue templates; GitHub milestones M0–M5.
- **Tests:** CI green on empty packages with one smoke test each.

### 2. `packages/core` — domain

- **Delivers:** zod schemas for schema v1 (`record`, `record_link`, `room`, `shelf`, `separator`, `stack`, `stack_item`, `catalog_record`, `plan`, `change_log`); TS types derived from them; fractional-index helpers (between, before, after, rebalance); invariants: a record has at most one `shelf_id`, moving is atomic, stacks only reference records; change-log entry builder for the M2 outbox.
- **Tests:** high-coverage unit tests, including property tests for fractional keys (ordering always holds after N random inserts).

### 3. `packages/ui` — look (*parallel to 2*)

- **Delivers:** tokens as CSS custom properties (walnut/oak, paper, needle-orange, type scale, spacing, radii, shadows) extracted from `prototypes/*.html` and `design/boards/*.dc.html`; Bricolage Grotesque + JetBrains Mono via Fontsource (self-hosted, no Google Fonts); vinyl `Sleeve` (artwork untouched, label on the edge), `ShelfRail`, `Deck`, tab bar, bottom sheet, wallpapers.
- **Tests:** a dev-only component gallery route; Playwright screenshots of the gallery to catch regressions.
- **Boris checks ★:** the gallery next to the prototype — does it feel like the same room?

### 4. `packages/spotify` — Spotify client and Player

- **Delivers:** PKCE (verifier, redirect, code exchange) using the S1 approach; token storage + refresh 5 min before expiry and on 401; request queue (max 4 in flight, honours `429 Retry-After`); typed calls: `/me`, `/me/albums` (paged), `/me/playlists` (paged), playlist tracks, `/me/player/*`, `/me/player/devices`; `Player` interface, `RemoteSpotifyPlayer` (with ADR-003's Stack strategy), `SdkPlayer` (real if S2 went well, else a stub that falls back to remote).
- **Tests:** MSW-backed unit tests for paging, refresh, 429 back-off, no-active-device.

### 5. App shell and deploy

- **Delivers:** Vite + React 19 app with `base` per ADR-001; TanStack Router (hash history) with 3 destinations Room, Find, Play and Style as a sheet (desktop top bar + phone tab bar, dock with Table/Stack tabs, player bar / mini player; UX spec §2); Dexie DB v1 from the core schemas; Zustand stores (player, drag, current room/format); vite-plugin-pwa (manifest, app-shell precache, cover-image runtime cache, "New version on the shelf – reload" prompt); CSP meta tag; `deploy-web.yml` publishing `main` to Pages, **manual (`workflow_dispatch`) only** until Boris says otherwise.
- **Tests:** Playwright loads `/true-library/` from a production build, navigates all tabs, reloads offline.
- **Boris checks ★:** the empty room is live at the production URL and installs as an app on the phone.
- **Needs:** Boris's OK before the first production deploy.

### 6. Sign in and import

- **Delivers:** "Sign in with Spotify"; first import of saved albums and playlists (mixtapes) into Dexie, all landing "On the table"; resync on open and every 30 min (stop at first known `added_at`); removed-in-Spotify → `status = gone` ghost sleeve; progress UI for big libraries.
- **Tests:** E2E with MSW: sign in → import 120 albums + 8 playlists → table shows 128.
- **Boris checks ★:** sign in with your real account; your whole library is on the table.

### 7. Room screen

- **Delivers:** wallpaper, bookcase in Covers (default) / Spines / Flip bin layouts, the table and the Stack as room objects, turntable and sleeve stand, room search highlighting (UX spec §3–4); 500-sleeve performance budget (lazy images, `content-visibility: auto`).
- **Tests:** E2E renders the room with a 500-record fixture; Lighthouse/first-paint check from cache.

### 8. Shelving

- **Delivers:** create, rename, reorder and delete shelves (delete sends records back to the table, never deletes records); **remove a record from the library completely** (logic done in step 6, ADR-002 addendum; UI needs a confirm + undo, and a way to see and restore removed records); drag on mouse and touch (press-and-hold 330 ms, gap-based drop with dead zone, slow edge scroll, "after X · before Y" label) and the two-step Place sheet (shelf, then slot) per UX spec §5–8; removed list + Restore lives under Find → Saved on Spotify; verify press-and-hold on a real iOS Safari device; keyboard path through the same sheet; undo for every shelve; every write goes to Dexie + change log in one transaction.
- **Tests:** core invariants re-checked after each E2E action; E2E "shelve 10 records by sheet, reorder, undo".
- **Boris checks ★:** shelve a real evening's worth of albums on desktop and phone.

### 9. Stack and play

- **Delivers:** add records (and mixtapes) to the Stack from table, shelves and Find; reorder and remove; Play screen with turntable, now-playing, device picker, "Open Spotify" fallback; desktop uses `SdkPlayer` with silent fallback to remote.
- **Tests:** MSW E2E for play / pause / next / no-device; unit tests for Stack flattening.
- **Boris checks ★:** build a three-album Stack on the phone and listen through it.

### 10. Find (*parallel to 8–9*)

- **Delivers:** Find has two tabs (UX spec §9): Search Spotify (results can only be added to the table) and Saved on Spotify (import progress, mixtapes, removed records with Restore). Local search lives in the room's "Find in my room" box (done in step 7).
- **Tests:** unit tests on the search index; E2E search → place.

### 11. Style (*parallel to 8–10*)

- **Delivers:** the Style sheet (UX spec §11): wallpaper (living room, home office, kitchen, late night, beach house), wood (walnut, oak, ash), format (vinyl active, CD/cassette "coming later"), side B pause toggle; stored on `room` (`wood` and `side_b_pause` added in migration 0002).
- **Tests:** E2E switches wallpaper and survives reload.

### 12. Export

- **Delivers:** "Download library" → JSON of all user tables (no tokens, no listening data); format versioned so `POST /import-json` can restore it in M2.
- **Tests:** round-trip unit test (export → parse with core schemas).

### 13. `apps/api` stub (*any time after 2*)

- **Delivers:** Hono Worker with `GET /health`; D1 migration for schema v1 generated from the core schemas; typed stubs for `/sync`, `/export`, `/import-json`; CORS helper allowing `https://bobmoonbird.github.io` and `http://127.0.0.1:5173`; runs with `wrangler dev` locally. **Not deployed in M1** (needs a Cloudflare account; ADR-001).
- **Tests:** Vitest with Miniflare for `/health` and the migration.

### 14. Polish and release v0.1

- **Delivers:** a11y pass (focus order, labels, reduced motion); perf budget met; full E2E for the core loop (sign in → import → shelve → stack → play → export); README "how to run locally"; tag `v0.1` + GitHub Release.
- **Boris checks ★:** use it for a few days; collect issues for M2.

---

## Things to know about GitHub Pages while building (from ADR-001)

- Dev runs at `http://127.0.0.1:5173/` (root), production at `/true-library/`. Always build URLs from `import.meta.env.BASE_URL`.
- Hash routing (`#/shelves/…`), no deep-link rewrites needed.
- No PR previews: rely on CI + local dev for review; real Spotify only locally or on production.
- No custom headers: CSP in a meta tag.
- **The API is not on Pages.** From M2 the Worker runs on Cloudflare (different origin, CORS, bearer token). Decide on the Cloudflare account before M2.

## After M1 (for orientation only)

M2 sync + turntable (deploy the Worker, outbox sync, D1 backups) → M3 rules-only librarian → gate → M4 Librarian v1 → gate → M5 cards & taste. See `docs/04-technical-implementation-plan.md` and `docs/03-ai-librarian-strategy.md`.
