# True Library — working docs (2026-11-21)

Source of truth for decisions so far. Links point to the original claude.ai artifacts; local copies live in this folder (see README.md).

- Product concept (draft v0.1): https://claude.ai/artifact/EKUATnQ9XATy39jTBvvUH7 → docs/01-product-concept.md
- Design & style proposal canvas ("The Listening Room"): https://claude.ai/artifact/RMAniuCiyAknwk779nEpjq → design/
- Playback & tech options: https://claude.ai/artifact/KJvA34dmdMThijKsGwS5Lp → docs/02-playback-and-tech-options.md
- Research — music streaming licensing & artist royalty models: https://claude.ai/artifact/VZRzW5K8kSMt6XpuJaeFZ7 → docs/research/licensing-and-royalties.md
- AI technical strategy, implementation plan & evals: https://claude.ai/artifact/LA79a17uraPriX1qcPYV6v → docs/03-ai-librarian-strategy.md
- Desktop clickable prototype (plain HTML, 5 screens: Room, Find, Shelves, Play, Style; scales to fit + zoom on phones): https://claude.ai/artifact/UKAfrERsZEvy3iNDtJyADW → prototypes/desktop.html
- Mobile clickable prototype (plain HTML, tab bar Room/Find/Play/Shelves/Style, mini + full player, bottom sheets; shown in a phone frame on desktop): https://claude.ai/artifact/CxFSp5pJne2cMYMDq9ydtV → prototypes/mobile.html
- Technical implementation plan (frontend, backend, Spotify, storage, release, ops, milestones): https://claude.ai/artifact/F572XZG77Gi6nn7xd6bCrD → docs/04-technical-implementation-plan.md

## Decisions so far (proposed, not final)
- Metaphor: room (wallpaper) > shelves (one album, one place) > crate (new arrivals); bags = portable, nestable picks of albums/mixtapes/bags; turntable = player.
- Prototypes (2026-11-21) use "On the table" for unshelved arrivals and "Stack" for the up-next pile by the player (name for bag still open).
- Mobile interaction patterns (prototype): shelves scroll sideways; tap a table record → "Place" sheet with the librarian's pick highlighted (no drag on touch); reorder via a Reorder mode; crate = swipe carousel; phone is a remote for the Spotify app (device row shown).
- Stickers (keywords) are post-MVP. MVP loop: import, shelve, bag, play.
- Mixtapes (Spotify playlists) can be shelved like albums (one slot each) and also go in bags.
- Format setting next to the room: vinyl (MVP), CD and cassette (later) change shelf and player visuals only.
- Playback: no own audio engine. Play opens the record in Spotify (app link on phone, open.spotify.com on desktop); the turntable follows and remote-controls Spotify via Web API /me/player (ADR-003, 2026-12-14). No Web Playback SDK.
- Stack: React + Vite PWA on Cloudflare Pages, one Worker + D1 for sync, IndexedDB cache. Auth = Sign in with Spotify (PKCE), Spotify user ID as account key.
- Constraint: Spotify Development Mode (Feb 2026 rules) = owner needs Premium, max 5 users, personal non-commercial use. Branding rules: never crop or overlay album artwork, so labels sit on the shelf lip.
- Look: walnut/oak furniture, paper cards, needle-orange accent, Bricolage Grotesque + JetBrains Mono; wallpapers: living room, home office, kitchen, late night, beach house (+ custom photo later).

## Implementation plan (added 2026-11-21, proposed)
- GitHub = home base: pnpm monorepo bobmoonbird/true-library (apps/web, apps/api, packages/core|spotify|ui, evals), Actions CI/CD, Renovate, ADRs.
- Frontend local-first: Dexie/IndexedDB is source of truth; TanStack Router + Query, Zustand, dnd-kit (desktop drag), Motion, vite-plugin-pwa. Touch uses the Place sheet + Reorder mode.
- Backend: one Worker (Hono) ~10 routes; sync = outbox + per-field last-writer-wins + per-user rev; Worker Cron Triggers for product jobs.
- Hosting: Cloudflare Pages recommended (PR previews, headers, same-origin API); GitHub Pages acceptable for M1.
- n8n = ops side-car only (Spotify policy watch, health check, backup check, weekly digest), never in the request path.
- Milestones: M0 spikes → M1 local MVP (v0.1) → M2 sync + turntable → M3 rules librarian → gate → M4 Librarian v1 → gate → M5 cards & taste.

## AI librarian (added 2026-11-20, proposed)
- Requirement: suggest shelves + separator cards (and a place for every album/mixtape) from the user's current Spotify state; shown as a "pencil" plan in the room; accept per shelf/card, undo; locked shelves untouched; never suggests new music.
- Compliance: Spotify Developer Policy III.14 forbids ingesting Spotify Content into an AI model; III.13 forbids derived listenership metrics/profiles. So the model sees only MusicBrainz records (matched by UPC) + the user's own words; listening signals stay in deterministic on-device rules. Ask Spotify in writing before enabling the model.
- Architecture: one Worker route POST /librarian/plan; Claude (Sonnet for full plans, Haiku for separator-only) with JSON-schema structured output; validator (one album, one place); new tables catalog_record and plan; shelves get `locked`, separators get `kind`.
- Plan: 0 spike (Spotify question, MusicBrainz match rate, hand-shelved gold) → 1 rules-only librarian → gate (Spotify OK, 85%+ matched) → 2 Librarian v1 → gate (100% valid, stability ARI 0.7+, judge 4+) → 3 separator cards + taste; ship at 60% shelves accepted.
- Design canvas not yet updated with librarian boards.

## From licensing research (proposed)
- True Library never licenses audio: it stays a library layer over services the user already pays for.
- Scaling limit is Spotify's API gate (250K MAU for public access), not music rights. Apple MusicKit is the likely second source.
- Store albums as service-neutral records (artist, title, UPC/ISRC) with per-service links; import source pluggable like the player.
