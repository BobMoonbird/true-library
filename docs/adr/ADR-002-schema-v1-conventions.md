# ADR-002: Schema v1 conventions

- Status: accepted
- Date: 2026-12-04
- Decided by: Claude (build plan step 2); change freely before M2 ships sync

## Context

Schema v1 is defined once in `packages/core/src/schema.ts` (zod) and used by Dexie on each device and D1 on the server. A few conventions aren't in the implementation plan but matter for sync.

## Decision

1. **Column names are snake_case** in TypeScript too, so a row maps 1:1 to a D1 row and a change-log `fields_json` needs no renaming.
2. **Every `updated_at` (and other timestamps) is an integer of epoch milliseconds.** Per-field last-writer-wins is then a number compare; no timezone or ISO-format pitfalls.
3. **Imported records use their source URI as id** (`spotify:album:…`, `spotify:playlist:…`). Two devices importing the same album before their first sync create the same row, not a duplicate. Rows the user creates (shelves, stacks, …) get a random prefixed id (`shelf_…`).
4. **Order is a fractional-index string `position`** on records, shelves, separators, stacks and stack items, compared with plain `<` (code-unit order). Records on the table also have a `position`, ordered among the table.
5. **`stack_item` has its own `id`** (the plan's sketch keyed it by stack + position), because the same record may appear twice in a Stack and sync needs a stable row id.
6. **`record_link` and `catalog_record` keep composite/natural keys**; their change-log `row_id` is `record_id|service` and `upc`.
7. **Separator kinds** follow the librarian strategy: `artist_letter`, `artist`, `era`, `theme`, `mood`, `format`, `custom`.

## Consequences

- `validateLibrary()` in core checks the structural rules (one place per record, no dangling refs, no stack cycles); tests run it after every operation.
- Renaming a column later means a Dexie version bump and a D1 migration, as usual.

<<<<<<< HEAD
## Addendum (step 13): server tables

On D1 every per-user table also has `user_id` and is keyed by `(user_id, id)`, because imported record ids are Spotify URIs and are the same for every user. `catalog_record` is a shared MusicBrainz cache keyed by `upc`. `user.rev` holds the latest change-log revision per user. A test checks that the migration has a column for every field of every core schema.
=======
## Addendum: removing a record completely (Boris, 2026-12-04)

`record.status` gains a third value, `removed`. Removing a record takes it off its shelf or the table and out of every stack, and hides it everywhere. The row stays as a tombstone, so:

- the next import doesn't bring it back while it's still saved in Spotify;
- sync (M2) can tell other devices about the removal (deleted rows such as stack items are logged as `{"_deleted": true}`);
- the user can undo or restore it later, and it comes back onto the table.

A removed album returns by itself only if it is saved in Spotify **again after** the removal (its Spotify `added_at` is newer). Mixtapes have no saved-at time, so a removed mixtape stays removed until the user restores it.

Removing in True Library **does not** unsave the album in Spotify. Whether to offer that too is open.
>>>>>>> m1/05-import-export
