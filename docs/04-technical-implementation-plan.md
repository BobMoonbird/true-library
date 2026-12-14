# True Library — Technical Implementation Plan

Nov 21, 2026 · @Boris

## Summary

**GitHub is home base, a local-first PWA is the product, and one small Cloudflare Worker is the only server.** This plan turns the earlier research (`02-playback-and-tech-options.md`, `03-ai-librarian-strategy.md`, the desktop prototype in `prototypes/desktop.html`) into a build order. Target: one person, evenings and weekends, close to zero running cost.

Five decisions:

1. **Code, issues, CI and releases live on GitHub** (`bobmoonbird/true-library`, one monorepo). GitHub Actions builds, tests and deploys everything.
2. **Frontend: React + Vite + TypeScript PWA, local-first.** IndexedDB is the source of truth on each device; the app works fully offline for browsing and arranging.
3. **Spotify: browser-side PKCE login, two player adapters** (remote control on phone, Web Playback SDK on desktop) behind one `Player` interface, as decided earlier.
4. **Backend: one Cloudflare Worker + D1** for sync, backup and the AI librarian. GitHub Pages can host the static app but cannot run this part, and n8n should not sit in the request path.
5. **n8n is the ops side-car**, not the product: watchdogs, alerts and Spotify-policy monitoring. Scheduled product jobs run as Worker Cron Triggers or GitHub Actions instead.

**What changed from the earlier research:** hosting is now a choice between GitHub Pages (everything on GitHub) and Cloudflare Pages (recommended, see Release platform). The Worker, D1, data model and AI plan are unchanged.

## System overview

**Three places run code: your device (the PWA), Cloudflare (static hosting, one Worker, one database) and GitHub (CI/CD and backups).** Spotify, MusicBrainz and the Claude API are called, never hosted.

[embedded content: architecture · devices, Cloudflare, Spotify, GitHub, n8n]

The device talks to Spotify directly for login, import and playback; the Worker only ever sees library data. n8n sits outside the product and only watches.

## Repository and tooling on GitHub

**One pnpm monorepo, so the domain rules (one album, one place; plan validator) are written once and shared by app, Worker and evals.**

```
true-library/
  apps/
    web/            React PWA (Vite)
    api/            Cloudflare Worker (Hono) + D1 migrations
  packages/
    core/           domain types, zod schemas, fractional indexing,
                    plan validator, rules-only librarian
    spotify/        typed Web API client, PKCE, Player adapters
    ui/             design tokens, fonts, shelf/sleeve/turntable components
  evals/            librarian test libraries, judge prompts, results.csv
  .github/
    workflows/      ci.yml, deploy-web.yml, deploy-api.yml, backup.yml, evals.yml
    ISSUE_TEMPLATE/
  docs/adr/         one short file per decision (ADR-001 hosting, ...)
```

| Concern | Choice | Notes |
| --- | --- | --- |
| Package manager | pnpm workspaces | Fast, strict; Turborepo only if builds get slow |
| Language | TypeScript strict, everywhere | Shared types between Worker and app |
| Lint / format | Biome | One tool instead of ESLint + Prettier |
| Unit tests | Vitest | `core` and `spotify` at high coverage; UI lightly |
| E2E | Playwright + MSW (mocked Spotify) | Login, import, shelve, play; runs on every PR |
| CI | GitHub Actions | Lint, typecheck, test, build on every PR; deploy on merge to `main` |
| Planning | GitHub Issues + one Projects board | Columns: Next, Doing, Done; milestones = M0–M5 below |
| Dependencies | Renovate (or Dependabot) | Weekly grouped PRs; auto-merge patch updates when CI is green |
| Secrets | GitHub Actions secrets + Worker secrets | Only `CLOUDFLARE_API_TOKEN` and `ANTHROPIC_API_KEY`; no Spotify secret exists (PKCE) |
| Releases | Tags `v0.x` + GitHub Releases | Release notes generated from PR titles |

**Environments:** `local` (Vite dev + `wrangler dev` with local D1), `preview` (every PR), `production` (`main`). Spotify only accepts exact, registered HTTPS redirect URIs, so register three: `http://127.0.0.1:5173/`, one stable preview URL, and production.

## Frontend implementation

**The UI reads only from IndexedDB; Spotify and the Worker only ever write into it.** That one rule gives instant start-up, offline browsing and a simple mental model: screens never wait on the network.

| Layer | Choice | Why |
| --- | --- | --- |
| Framework | React 19 + Vite + TypeScript | Kept from earlier research; biggest ecosystem for drag and motion |
| Routing | TanStack Router (file routes) | Typed params (`/shelf/$id`), easy hash-mode fallback if hosted on GitHub Pages |
| Local data | Dexie (IndexedDB) + `liveQuery` | Reactive queries; every screen re-renders when a sync lands |
| Server/API state | TanStack Query | Spotify fetches, retries, 429 back-off |
| UI state | Zustand | Player state, drag state, current room and format |
| Drag and drop | dnd-kit (pointer + touch sensors) | Shelving, packing the Stack, separators |
| Motion | Motion (Framer) with `prefers-reduced-motion` | Sleeve pull-out, record drop, needle |
| Styling | CSS Modules + CSS custom properties from `packages/ui` tokens | Walnut/oak, paper, needle-orange; no runtime CSS-in-JS |
| Fonts | Bricolage Grotesque + JetBrains Mono via Fontsource, self-hosted | Works offline, no Google Fonts call |
| PWA | vite-plugin-pwa (Workbox) | Precache the app shell; runtime cache for cover images |

**Modules, mapped to the prototype's five screens:**

| Screen | Module | Key components | Data |
| --- | --- | --- | --- |
| Room | `features/room` | Wallpaper, ShelfUnit, Table (unshelved arrivals), Turntable dock | rooms, shelves, albums |
| Find | `features/find` | Search box, filters, virtualised results (TanStack Virtual) | local index first; Spotify search for adding new |
| Shelves | `features/shelf` | Shelf, Sleeve, SeparatorCard, label on the shelf lip | shelf items by fractional key |
| Play | `features/player` | Turntable, Stack, device picker, "Open Spotify" fallback | `Player` adapter + Zustand |
| Style | `features/style` | Wallpaper picker, format switch (vinyl now; CD, cassette later) | room settings |

**Implementation notes:**

- **Format is a theme, not a fork.** `vinyl`, `cd` and `cassette` each export the same small set of components (`Sleeve`, `ShelfRail`, `Deck`). The room swaps the set; data never changes.
- **Artwork is untouchable.** Sleeves render the Spotify cover URL as-is, never cropped or overlaid. Labels, Stack markers and play buttons live on the shelf lip or sleeve edge (branding rules).
- **Desktop drags, touch places.** Drag (dnd-kit) is the desktop gesture. On phones the mobile prototype (`prototypes/mobile.html`) leads: tap a record on the table to open the "Place" sheet with the librarian's pick highlighted, and reorder in a Reorder mode. The same sheet is the keyboard path and gives Playwright a reliable route.
- **Optimistic writes.** A drop writes to Dexie and appends to a local change log in one transaction; sync pushes it later (see Backend).
- **Performance budget:** 500 sleeves with lazy-loaded `<img>` and `content-visibility: auto` per shelf; first paint under 1 s on a mid-range phone from cache.
- **Install:** web app manifest with the room as start URL; prompt to install after the first successful import.

## Spotify integration

**All Spotify calls go from the browser with the user's own token; the Worker only uses that token to check who is calling.** No client secret exists anywhere, which keeps the Worker free of Spotify credentials.

**Auth (Authorization Code + PKCE):**

1. App generates a code verifier, redirects to Spotify with the scopes below; redirect URI is the app root (`/?code=…`), so it works even on static hosting without a callback route.
2. App exchanges the code for access + refresh tokens directly at Spotify's token endpoint.
3. Tokens live in IndexedDB; a refresh runs 5 minutes before expiry and on any 401.
4. Every Worker call carries `Authorization: Bearer <spotify token>`. The Worker calls `GET /me`, caches `token-hash → user id` for 10 minutes in memory, and rejects users not on its allowlist (mirrors the 5 Development Mode users).

**Scopes, requested once:**

| Scope | Needed for |
| --- | --- |
| `user-library-read`, `user-library-modify` | Import saved albums; save/un-save from True Library |
| `playlist-read-private`, `playlist-read-collaborative` | Mixtapes |
| `user-read-playback-state`, `user-modify-playback-state`, `user-read-currently-playing` | Remote-control player |
| ~~`streaming`, `user-read-email`, `user-read-private`~~ | Dropped: no Web Playback SDK (ADR-003) |
| `user-top-read`, `user-read-recently-played`, `user-follow-read` | Rules-only librarian (on device only) |

**Import and resync:**

- **First import:** page through `GET /me/albums` (it already returns each album with its first page of tracks, so the removed batch `GET /albums` is rarely needed) and `GET /me/playlists`. New items land "On the table".
- **Resync:** on app open and every 30 minutes while open, fetch saved albums newest first and stop at the first known `added_at`. A full diff runs weekly to catch removals.
- **Removed in Spotify:** the album keeps its shelf slot as a greyed "ghost sleeve" (`status = gone`) until the user clears it. True Library never deletes a placement on its own.
- **Enrichment:** UPC from `external_ids` is sent to the Worker, which looks up MusicBrainz (1 request/second, cached forever in `catalog_record`) for original year and tags.
- **Rate limits:** one request queue in `packages/spotify`; honour `429 Retry-After`; at most 4 requests in flight.

**Player adapters (one interface):**

```ts
interface Player {
  play(item: Album | Mixtape | Stack, startAt?: number): Promise<void>
  pause(): Promise<void>
  next(): Promise<void>
  previous(): Promise<void>
  state$: Observable<NowPlaying | null>
}
```

| Adapter | Used on | How it plays a Stack | Fallback |
| --- | --- | --- | --- |
| `RemoteSpotifyPlayer` | Phone (default) | `PUT /me/player/play` with the Stack flattened to track URIs from cached tracklists; mixtapes you don't own play by `context_uri` | No active device → deep link `spotify:` to wake the app, then retry |
| ~~`SdkPlayer`~~ (dropped, ADR-003: Play opens Spotify) | Desktop browser | Same call, targeted at the SDK's own device id | SDK fails to load → switch to `RemoteSpotifyPlayer` silently |

Spike to verify in M0: the maximum number of track URIs one play call accepts, and whether a long Stack needs to be split into a play call plus queued items.

## Backend

**One Cloudflare Worker (Hono router) with about ten routes; it stores library data, never audio and never Spotify payloads beyond what the schema needs.**

| Route | Purpose |
| --- | --- |
| `GET /health` | Liveness + D1 reachable (for uptime checks and n8n) |
| `GET /sync?since=<rev>` | Changes since the client's last seen revision |
| `POST /sync` | Push a batch of local changes; returns accepted changes + new `rev` |
| `GET /export` | Whole library as one JSON file (user-facing backup) |
| `POST /import-json` | Restore from that file |
| `POST /catalog/lookup` | UPCs in, MusicBrainz records out (cached in D1) |
| `POST /librarian/plan` | AI librarian: full plan or one shelf's separators (phase 2+) |
| `GET /librarian/plans/:id` | Fetch a stored plan for compare and undo |
| `POST /events` | Optional: local librarian accept/skip counts for the taste eval |

**Sync protocol (simple, because there are at most 5 users and usually 1–2 devices each):**

- Each mutation is a row change: `{table, id, fields, updated_at, device_id}`. The client keeps them in a local `outbox` table.
- `POST /sync` applies changes in one D1 batch. Conflicts resolve **per field, last writer wins** by `updated_at`, ties broken by `device_id`. For shelving this is safe: a fractional position key plus a single `shelf_id` column means two devices can't put one album in two places.
- Every applied change bumps a per-user `rev` in `change_log`. Devices pull with `GET /sync?since=<rev>` on open, on focus and after each push.
- No WebSockets or Durable Objects needed. If live multi-device updates ever matter, add one Durable Object per user later.

**Scheduled jobs (Worker Cron Triggers, not n8n):**

| Job | When | What |
| --- | --- | --- |
| Catalog backfill | Nightly | Look up UPCs still missing in `catalog_record`, 1 request/second |
| Change-log compaction | Weekly | Drop change rows older than 90 days once all devices have pulled |
| Plan cap reset | Daily | Reset the 10-full-plans-a-day counter |

**AI librarian route** follows the AI strategy doc exactly: rules first on device, then (after the Spotify answer and match-rate gate) Claude Sonnet for full plans and Haiku for separators, JSON-schema output, server-side validator and one repair retry. The model only sees MusicBrainz records and the user's own words.

**Worker secrets:** `ANTHROPIC_API_KEY` (phase 2+), `ALLOWED_SPOTIFY_IDS`, `MUSICBRAINZ_USER_AGENT`. CORS allows only the production and preview origins.

## Storage

**The same schema exists twice: Dexie tables on each device and D1 tables in the cloud, both generated from the zod schemas in `packages/core`.** Your arrangement is the valuable data; Spotify can always be re-fetched.

**Schema v1** (extends the first cut in the tech-options doc with the licensing doc's service-neutral records and the AI doc's tables):

```
user           (spotify_id PK, display_name, created_at)
record         (id PK, user_id, kind: album|mixtape, title, artist,
                upc NULL, isrc_first NULL, year_original NULL,
                cover_url, added_at, status: saved|gone,
                shelf_id NULL = on the table, position, notes, updated_at)
record_link    (record_id, service: spotify|apple|navidrome, uri, PK(record_id, service))
room           (id, user_id, name, wallpaper, format: vinyl|cd|cassette, updated_at)
shelf          (id, room_id, name, kind: shelf|crate, position, locked, updated_at)
separator      (id, shelf_id, label, kind, position, updated_at)
stack          (id, user_id, name, position, updated_at)          -- the 'bag'
stack_item     (stack_id, position, kind: record|stack, ref, updated_at)
catalog_record (upc PK, mbid, year, country, release_type, tags_json, fetched_at)
plan           (id, user_id, created_at, brief, json, status)
change_log     (user_id, rev, table_name, row_id, fields_json, updated_at, device_id)
```

Notes:

- `record.shelf_id` as one column keeps "one album, one place" enforced by the schema; `position` is a fractional index string.
- `record_link` makes Spotify one source among several, so Apple Music or Navidrome later is a new import adapter, not a migration.
- Stickers (`sticker`, `record_sticker`) arrive post-MVP as a normal migration.
- Listening signals (top items, recently played) are **never stored**, on device or server: computed on the fly for rules, per Developer Policy III.13.
- Migrations: SQL files in `apps/api/migrations`, applied with `wrangler d1 migrations apply` in the deploy workflow; Dexie versions bump in step.

**Backups (three layers):**

| Layer | How | Where | Restore |
| --- | --- | --- | --- |
| User export | "Download library" button → `GET /export` JSON | Your device | `POST /import-json` |
| Nightly DB dump | GitHub Action `backup.yml`: `wrangler d1 export` → encrypted artifact | Private repo `true-library-backups` or Cloudflare R2 | `wrangler d1 execute --file` |
| Point-in-time | D1 Time Travel | Cloudflare | Restore to any minute in the retention window |

Check the D1 Time Travel retention for your plan before relying on it; the nightly dump is the backup that does not depend on Cloudflare.

## Release platform

**Recommendation: deploy the app to Cloudflare Pages from GitHub Actions; keep GitHub Pages as a zero-setup option for M1.** Both are free and both serve a PWA over HTTPS. The difference is everything around the static files.

|  | GitHub Pages | Cloudflare Pages (recommended) |
| --- | --- | --- |
| Setup | Built into the repo; one workflow | Cloudflare account; one workflow with `wrangler pages deploy` |
| URL | `bobmoonbird.github.io/true-library/` (sub-path) | `true-library.pages.dev` or custom domain at root |
| SPA deep links | No rewrites; needs hash routing or the `404.html` trick | `_redirects` file handles it |
| Custom headers (CSP, caching) | Not supported | `_headers` file |
| PR previews | Not built in | Every PR gets a preview URL; one stable branch alias for Spotify login |
| Same origin as API | No: Worker on another domain, CORS required | Yes: route `/api/*` to the Worker, no CORS |
| Fits the rest of the stack | Separate from Worker/D1 | Same dashboard, same token, same logs |

**Release flow:**

1. Work on a branch; open a PR. CI runs lint, typecheck, unit and E2E tests; a preview deploys.
2. Merge to `main` → `deploy-api.yml` runs D1 migrations and deploys the Worker, then `deploy-web.yml` deploys the app.
3. Tag `v0.x` when a milestone lands → GitHub Release with notes.
4. The service worker shows "New version on the shelf – reload" instead of updating mid-session.
5. Rollback: re-run the previous deploy from GitHub Actions, or use Cloudflare's one-click rollback.

**Distribution:** installable PWA (Add to Home Screen on iOS, Install on Android and desktop Chrome/Edge). No app stores for now: a store listing would need Spotify Extended Access, which a personal app won't get. If a native shell is ever needed, wrap the same build with Capacitor.

## Maintenance and ops

**n8n earns its place as the watchdog for things outside the code, above all Spotify changing the rules.** It should not run product logic: a scheduler in the request path or duplicating Worker crons means two places to debug.

Rule of thumb: **inside the product → Worker Cron Trigger; about the code → GitHub Actions; across tools and people → n8n.**

**n8n workflows worth building (in this order):**

| Workflow | Trigger | Does | Why it matters |
| --- | --- | --- | --- |
| Spotify policy watch | Daily | Reads the Spotify developer blog and Web API changelog RSS/pages; on a new post, sends a summary to Telegram or email and opens a GitHub issue labelled `spotify-change` | Spotify tightened access in May 2025 and Feb 2026; this is the top project risk |
| Spotify health check | Daily | Refreshes a stored test token, calls Spotify `GET /me` and `/me/albums`; alerts on 401/403 | Catches a lapsed Premium or revoked app before you open the app |
| Uptime + backup check | Daily | Pings `/health`; checks the nightly backup artifact exists and is non-empty | Silent backup failure is the classic hobby-project loss |
| Weekly digest | Mondays | Collects open Renovate PRs, failed Actions runs, eval results, D1 size; one message | One glance a week instead of watching dashboards |
| Feedback inbox (later) | Webhook | Form or email from the 4 other allowed users → GitHub issue | Only once friends use it |

**Hosting n8n:** self-host with Docker on a small VPS (or a home server you already run), or n8n Cloud if you'd rather not run a box. If neither appeals, all five workflows can start as scheduled GitHub Actions and move to n8n later; nothing in the product depends on it.

**Other tools recommended for maintenance:**

| Need | Tool | Notes |
| --- | --- | --- |
| Dependency updates | Renovate | Grouped weekly PRs; auto-merge green patch updates |
| Error tracking | Sentry (free tier) | Browser + Worker SDKs; source maps uploaded in CI; scrub tokens |
| Logs | Cloudflare Workers Logs | Structured `console.log` JSON; no third-party log service needed |
| Uptime | Cloudflare Health Checks or UptimeRobot / Better Stack free tier | Alternative to the n8n uptime workflow |
| Code maintenance | Claude Code (GitHub Action or local) | Fix failing Renovate PRs, adapt to Spotify API changes, keep ADRs current |
| Security | GitHub secret scanning, Dependabot alerts, CodeQL | All free on public repos; check availability if the repo is private |
| Docs | `docs/adr/` + README + this Project | Every decision as a one-page ADR |

**Alternatives considered for the backend:** Supabase (Postgres + auth + storage) is the closest all-in-one, but free projects pause after inactivity and auth would duplicate Spotify login. PocketBase on Fly.io is a nice single binary, but adds a server to patch. Cloudflare stays the lowest-maintenance fit.

## Milestones

**You use True Library daily from M1 (about a month in); the AI work from the strategy doc slots in as M3 to M5, behind the same two gates.**

[embedded content: roadmap · M0 to M5, two AI gates]

Summary of the roadmap (from the project overview): M0 spikes → M1 local MVP (v0.1) → M2 sync + turntable → M3 rules librarian → gate → M4 Librarian v1 → gate → M5 cards & taste.

Each milestone ends with a tagged release and is a GitHub milestone holding its issues. M0's spikes can change M1's scope: if the play call can't take a long Stack, M1 plays one album at a time and queues the rest.

## Risks and open decisions

**The architecture keeps every Spotify risk survivable: your arrangement lives in your own database, and audio sits behind an adapter.**

| Risk | Impact | Mitigation |
| --- | --- | --- |
| Spotify tightens Development Mode again | High: import or playback stops | n8n policy watch; JSON export from M1; `record_link` ready for a second source |
| Owner's Premium lapses | High: app stops for everyone | n8n health check alerts within a day |
| AI librarian judged as ingesting Spotify Content (III.14) | High for the AI feature | Written answer from Spotify before phase 2; rules-only librarian ships regardless |
| Long Stacks exceed the play-call limit | Medium: Stack stops early | M0 spike; split into play + queue if needed |
| Web Playback SDK breaks in a browser | Medium: desktop turntable down | Automatic fall back to remote control |
| Sync conflict surprises | Low with 1–2 devices | Per-field last-writer-wins; undo history for every shelve |
| Solo maintainer fatigue | Medium | Renovate auto-merge, weekly digest, ADRs, Claude Code for chores |

**Open decisions:**

- [ ] Hosting: Cloudflare Pages (recommended) or GitHub Pages for M1?
- [ ] n8n: self-host on a VPS, n8n Cloud, or start with GitHub Actions only?
- [ ] Repo visibility: public (free CodeQL, nice portfolio) or private?
- [ ] Custom domain now, or `pages.dev` until M2?
- [ ] Final name for the up-next pile ("Stack" in the prototype)
