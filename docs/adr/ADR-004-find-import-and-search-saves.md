# ADR-004: Selective import, and "Add to table" saves in Spotify

- Status: accepted
- Date: 2026-12-04
- Decided by: Boris (save on add, decision card 2026-12-04); selective import follows the final UX (prototype v2, `docs/ux-spec.md` §9)

(ADR-003 is reserved for Stack playback, after spike S2.)

## Context

Build-plan step 6 said every saved album and playlist lands on the table. The final UX (§9) instead lists what you saved on Spotify as rows with checkboxes, and "Put n on the table" brings in only the ones you pick. Separately, Find → Search Spotify can add albums you never saved. The sync treats Spotify saves as the source of truth: in a full import, any `saved` record missing from Spotify becomes a `gone` ghost. Without special handling, an album added from search would turn into a ghost on the next sync.

## Decision

1. **The import is selective.** `importLibrary` takes a `select` option. Find reads the whole Spotify library (a "scan", kept in memory only), and the user picks the arrivals. Every scan still refreshes known records and ghosts the ones that left Spotify.
2. **Background resync never adds records.** It runs on app open and every 30 minutes, and only refreshes and ghosts what is already in the library. New saves show up as "n not in your room" under Saved on Spotify.
3. **"Add to table" from search also saves the item in Spotify** (`PUT /me/library`: an album is saved, a playlist is followed). The local write comes first. If Spotify fails, a toast says so and the record stays on the table.
4. Removing a record still never unsaves it in Spotify (unchanged, see the ADR-002 addendum).

## Consequences

- One rule keeps holding: everything in the library is saved on Spotify, so ghosting needs no exceptions.
- Undoing an add doesn't unsave the item in Spotify. The item then simply shows up again under Saved on Spotify as "not in your room".
- Saving writes to the user's Spotify account. This is the only place True Library does that, and only on an explicit tap.

## Alternatives considered

- **Import everything automatically** (build plan step 6): replaced by the final UX.
- **True Library only, with no Spotify save:** needs a per-record marker so that sync never ghosts these records. Boris chose the save instead.
