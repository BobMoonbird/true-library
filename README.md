# True Library

A personal record library over Spotify: a room with shelves (one album, one place), a table for new arrivals, a Stack to play next, and a turntable that drives Spotify. Local-first PWA, hosted at https://bobmoonbird.github.io/true-library/.

- Start here: [`CLAUDE.md`](CLAUDE.md), [`docs/00-overview.md`](docs/00-overview.md), [`docs/build-plan.md`](docs/build-plan.md)
- Decisions: [`docs/adr/`](docs/adr/)
- UI reference: open [`prototypes/desktop.html`](prototypes/desktop.html) and [`prototypes/mobile.html`](prototypes/mobile.html) in a browser

## Run locally

Needs Node 22+ and pnpm 10 (`corepack enable`).

```sh
pnpm install
cp .env.example apps/web/.env.local
pnpm dev            # http://127.0.0.1:5173/ (use 127.0.0.1, not localhost: Spotify only accepts that)
```

| Command | Does |
| --- | --- |
| `pnpm lint` / `pnpm format` | Biome check / fix |
| `pnpm typecheck` | `tsc` in every package |
| `pnpm test` | Vitest, all packages |
| `pnpm build` | Production build (base path `/true-library/`) |
| `pnpm e2e` | Playwright against the production build at `http://127.0.0.1:4173/true-library/` |

If Playwright can't download its browser, run E2E with a local Chrome: `PW_CHROME_PATH=/path/to/chrome pnpm e2e`.

## Layout

```
apps/web        React PWA (Vite)
apps/api        Cloudflare Worker (Hono) + D1, from M2
packages/core   domain types, zod schemas, fractional indexing, invariants
packages/spotify  Spotify Web API client, PKCE, Player adapters
packages/ui     design tokens, fonts, components
evals/          librarian evals (M3+)
docs/           product, tech, ADRs, build plan
prototypes/     clickable HTML prototypes (reference)
design/         design-canvas source (reference)
```

The original handoff notes are in [`docs/handoff-README.md`](docs/handoff-README.md).
