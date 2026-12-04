# ADR-001: Host the web app on GitHub Pages

- Status: accepted
- Date: 2026-12-04
- Decided by: Boris

## Context

The implementation plan (`docs/04-technical-implementation-plan.md`, "Release platform") offered two static hosts for the PWA: Cloudflare Pages (recommended there) and GitHub Pages (acceptable for M1). The app is local-first, so M1 needs no server at all: Spotify is called from the browser with PKCE, and the library lives in IndexedDB.

Boris chose GitHub Pages and registered these Spotify redirect URIs on the app (Client ID `fa3705e05d4a463b89ae446a8daf508e`, Web API + Web Playback SDK):

- `https://bobmoonbird.github.io/true-library/` (production)
- `http://127.0.0.1:5173/` (local dev)

## Decision

The web app is built by GitHub Actions and published to GitHub Pages at **https://bobmoonbird.github.io/true-library/**, with Pages source set to "GitHub Actions" (`actions/upload-pages-artifact` + `actions/deploy-pages`), deploying on every push to `main`.

Rules that follow from it:

1. **Base path.** Vite `base` is `/true-library/` for production builds and `/` for the dev server, so dev matches the registered `http://127.0.0.1:5173/` URI. Code builds URLs from `import.meta.env.BASE_URL`, never from a hard-coded `/`.
2. **Dev host.** The dev server binds `127.0.0.1:5173` (Spotify no longer accepts `localhost`). `strictPort: true`, so a busy port fails loudly instead of silently breaking login.
3. **Redirect URI** = `location.origin + import.meta.env.BASE_URL`, exactly as registered, trailing slash included. Login returns to the app root with `?code=…`; no callback route.
4. **Routing.** TanStack Router with **hash history** (`/true-library/#/shelves/abc`). GitHub Pages has no rewrites, so deep links with browser history would 404. Hash routing needs no `404.html` trick and keeps `?code=` on the root untouched.
5. **PWA.** Manifest `start_url` and `scope` are `./`; the service worker is registered with scope `/true-library/`.
6. **Headers.** GitHub Pages can't set custom headers. CSP goes in a `<meta http-equiv>` tag (covers script/connect/img sources; `frame-ancestors` is not possible). Caching relies on Vite's hashed filenames and the service worker.
7. **Previews.** There are no per-PR preview deploys. PRs are checked by CI (lint, typecheck, unit, Playwright with mocked Spotify). Real-Spotify checks happen locally on `127.0.0.1:5173` or on production.
8. **Secrets.** None needed to deploy: the Client ID is public and lives in `.env.example` / the workflow env.

## Where the API (Worker) lives

GitHub Pages serves static files only. M1 doesn't need a server. From **M2 (sync)** the Hono Worker + D1 still runs on **Cloudflare Workers** (`true-library-api.<account>.workers.dev`, or a custom domain later), on a different origin from the app:

- The Worker sends CORS headers allowing only `https://bobmoonbird.github.io` and `http://127.0.0.1:5173`.
- Auth is the Spotify bearer token in the `Authorization` header, no cookies, so there are no third-party-cookie problems; each request costs one CORS preflight, which is fine at this scale.
- This needs a Cloudflare account and a `CLOUDFLARE_API_TOKEN` GitHub secret before M2 starts. **Open: confirm with Boris before M2.**

## Consequences

- Everything lives on GitHub: code, CI, hosting. No Cloudflare account is needed until M2.
- **GitHub Pages on a private repository needs a paid GitHub plan** (Pro or higher). On a free plan the repo must be public for Pages to work. The repo is public (Boris, 2026-12-04), so Pages works on the free plan.
- No PR previews and no custom headers. Acceptable for one to five users.
- Moving to Cloudflare Pages or a custom domain later means: change Vite `base` to `/`, register a new redirect URI, optionally switch to browser history. Data is unaffected (it's in IndexedDB and, from M2, D1).

## Alternatives considered

- **Cloudflare Pages** (the plan's recommendation): PR previews, `_headers`, same-origin `/api`. Lost because Boris prefers everything on GitHub for now; it stays the natural move if previews or same-origin API start to matter.
- **Browser history + `404.html` copy of `index.html`**: prettier URLs, but every deep link is served with HTTP 404 status before the SPA takes over, and it's one more trick to maintain. Hash routing is simpler for M1.
