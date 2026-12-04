# Kickoff prompt for Claude Code

Unzip this folder, `cd` into it, run `claude`, and paste the prompt below.

---

You're starting the True Library build. Everything designed so far is in this folder: read `CLAUDE.md`, then `docs/00-overview.md` and `docs/04-technical-implementation-plan.md` in full, and open `prototypes/desktop.html` and `prototypes/mobile.html` to see the target UI.

Turn this folder into the `true-library` monorepo described in the implementation plan, keeping the handoff material inside it (`docs/`, `prototypes/`, `design/`). Then work through **M0 and M1**:

1. **Scaffold** the pnpm workspace exactly as the plan's repo tree: `apps/web` (Vite React PWA), `apps/api` (Hono Worker + D1 migrations), `packages/core`, `packages/spotify`, `packages/ui`, `evals/` (empty placeholder), `.github/workflows/ci.yml` (lint, typecheck, test, build), Biome, Vitest, Playwright, `.env.example`, `docs/adr/ADR-000-template.md`.
2. **`packages/core`:** zod schemas for schema v1 (record, record_link, room, shelf, separator, stack, stack_item, catalog_record, plan, change_log), fractional indexing helpers, and the "one album, one place" invariants — with unit tests.
3. **`packages/ui`:** design tokens (colours, type, spacing, radii, shadows) extracted from the prototypes and `design/boards/*.dc.html`; self-hosted fonts via Fontsource.
4. **`packages/spotify`:** PKCE auth (redirect to app root), token refresh, a rate-limited request queue honouring 429 Retry-After, typed calls for `/me/albums`, `/me/playlists`, `/me/player/*`, and the `Player` interface with `RemoteSpotifyPlayer` (SdkPlayer can be a stub for now). Tests with MSW.
5. **`apps/web` M1 local MVP:** Dexie DB; Sign in with Spotify; import saved albums + playlists onto "the table"; Room screen with wallpaper, shelves, table, and turntable dock styled like the prototypes; create/rename/reorder shelves; shelve by drag (desktop, dnd-kit) and by the "Place" sheet (touch); a Stack you can add to and play through the remote player; Style screen with wallpaper picker (vinyl only); JSON export. Use the prototypes' tab structure: Room, Find, Shelves, Play, Style.
6. **`apps/api`:** Hono Worker with `GET /health` and the D1 migration for schema v1; leave sync routes as typed stubs for M2.

Before writing code, give me a short plan and ask me about anything listed under "Open decisions" in `CLAUDE.md` that blocks M1 (at least: hosting target and the Spotify Client ID). Don't deploy anything or create the GitHub repo until I say so. Commit in small steps with clear messages. When M1 is done, run lint, typecheck and tests, and tell me how to run it locally.
