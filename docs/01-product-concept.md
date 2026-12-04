# True Library — Product Concept (Draft v0.1)

Nov 20, 2026 · @Boris

## Problem

Streaming gave us every album ever made, and took away the feeling of owning any of them. A saved album in Spotify is a row in a list sorted by "recently added"; it has no place, no neighbours, and no story.

What a record collector has, and a streaming listener lost:

- **A place for everything.** You know the Coltrane is on the second shelf, left of the Mingus. Spatial memory is how people actually find things.
- **Deliberate acquisition.** Buying a record was a decision. Saving an album is a tap you forget a minute later, so the library silts up.
- **Curation as a ritual.** Re-arranging shelves, adding dividers, pulling a stack for a dinner party — the organising is part of the pleasure, not a chore.
- **Grab-and-go.** Before a trip you pick five records from different shelves and put them in a bag. Nothing in streaming does "these albums, together, for now".

The tools that exist answer this with folders and playlists. Folders are boring: they are a filing system, not a collection. Playlists are track-level and flatten albums into songs. Neither has a sense of place, and neither is pleasant to spend time in.

## Vision

**True Library puts your streaming albums back on a shelf.** Every album you keep gets one real place in a room you like being in. You pull a few from different shelves into a bag, and the bag is what you play, unless you just pull one record and put it on.

Three principles we design against:

1. **One album, one place.** An album sits in exactly one spot on one shelf. Bags and stickers point at it, they never duplicate it. This constraint is what makes the library feel physical and is the main thing folders get wrong.
2. **Albums are whole.** The unit is the album, played start to finish. Tracks exist, but they are not what you organise.
3. **Handling is the fun.** Dragging a sleeve onto a shelf, flipping through a crate, zipping a bag: every action should feel like touching an object, never like editing a database row.

For now it is a personal tool for one listener (me), Spotify-backed, mobile and web first.

## The collection metaphor

The whole app is one room with furniture in it; every feature maps to a thing a collector would recognise.

| Object | What it is | Folder-world equivalent | Rules |
| --- | --- | --- | --- |
| Room | The space your library lives in, with a wallpaper (living room, office, kitchen…) | none | One room in MVP; mood only, no data |
| Shelf | A named row of albums in a fixed, hand-chosen order, optionally split by divider cards | folder | Ordered; an album's slot is meaningful |
| Divider card | A labelled tab inside a shelf ("A–F", "Blue Note years") | sub-folder | Purely visual grouping, no nesting |
| Album (copy) | Your copy of a streaming album: sleeve, place, stickers, notes, date added, play count | saved album | Exactly one shelf slot, or the crate |
| The table / archive crates | The table: where freshly brought-in albums lie, unsorted and unlabelled. Crates: the archive, for albums you keep but don't want on display | "recently added" | Table is temporary, with a gentle nudge to sort; crates are a permanent home you flip through |
| Sticker | A keyword on the sleeve ("rainy", "deep work", "Sunday cooking") | tag | Many per album; optional colour. After MVP |
| Bag | A portable pick of albums from any shelves, in play order | playlist of albums | References only; can hold mixtapes and smaller bags |
| Mixtape | A Spotify playlist, shown as a cassette | playlist | Shelved like an album: one slot, standing as a cassette among the records; can also go in bags |
| Turntable | The player: what is spinning now, and the bag it came from | now playing | Plays albums whole |

The distinction that matters: **shelves answer "where does this live?", bags answer "what am I taking with me?", stickers answer "what is it like?"** Folders try to answer all three with one mechanism, which is why they feel dead.

**Format is a setting, like the room.** Alongside the wallpaper, you pick what kind of collector you are, and the shelves and player change to match:

| Format | On the shelf | The player | Small touches |
| --- | --- | --- | --- |
| Vinyl (default) | 12" sleeves standing face-out, wide wooden shelves | Turntable with platter and tonearm | Optional "flip to side B" pause halfway through an album |
| CD | Jewel cases, narrower shelves, spines readable when packed tight | Tray-loading CD player with a track display | Track numbers shown like a display readout |
| Cassette | Tape cases in a rack, tight rows | Tape deck with turning reels | Side A / side B, "rewind" when an album restarts |

The format only changes the look; every album works in every format. Cover art stays square and untouched in all three (no cropping to a cassette J-card). Vinyl ships first; CD and cassette come later.

## Key flows

The core loop is **get it → shelve it → bag it → play it**. Stickers join the loop after the MVP. Each step below is a user story plus how it should feel.

1. **Get an album.** *As a listener, I want an album I discover to become mine, so it stops being a search result.*
   - Search Spotify inside True Library, or save as usual in Spotify; on next sync it lands on the table.
   - First run puts all saved albums on the table at once. A full table is fine; it is the "boxes from the move" moment.
2. **Shelve it.** *I want to put an album in a certain place so I can find it there again.*
   - Drag the sleeve from the table onto a shelf, or into an archive crate; neighbours slide apart to make room. On mobile: tap album, tap "Shelve", pick shelf, nudge left/right.
   - Optional one-off "tidy" sorts a shelf by artist, year or sleeve colour; after that, order is manual again.
3. **Sticker it (after MVP).** *I want to mark albums by mood or use, so I can find them by feeling, not just by name.*
   - Add stickers from a short recent list or type a new one. Stickers render as small labels on the sleeve's edge or the shelf lip, never on the cover art (Spotify's branding rules forbid drawing on artwork).
4. **Pack a bag.** *I want to take several albums from different shelves with me to listen to.*
   - Open a bag (it docks at the bottom of the screen), walk the shelves, tap albums to drop them in. Reorder inside the bag. Name it: "Weekend at the coast".
   - Shelf slots of bagged albums show a small "in a bag" marker, the way a gap on a real shelf reminds you a record is out.
5. **Play.** *I want to put the bag on and not think about it.*
   - Tap Play on a bag: albums play whole, in bag order. Or skip the bag entirely: tap any sleeve on a shelf and choose Play now, and it goes straight onto the turntable. "Shuffle albums" changes album order but keeps tracks in sequence.
   - The turntable shows the current sleeve big, the rest of the bag as a stack beside it.
6. **Find.** *I want to find something by name or by vibe.*
   - One search box over artist, title, stickers and notes; results light up their slots on the shelves instead of opening a separate list.

## Organising model

Three independent ways to organise, each with one job: **place** (exactly one: a shelf slot, the table, or an archive crate), **stickers** (many, descriptive) and **bags** (many, for listening).

[embedded content: organising model · shelves, crate, bag, turntable]

A bag never owns albums: packing one leaves it on its shelf with a marker, so the library cannot drift into duplicates.

- **Nesting lives in bags, not shelves.** "Playlists of playlists" is a bag holding mixtapes and smaller bags. A "Summer" bag can hold a "Beach" bag and a "Road trip" bag; playing the big one plays its contents in order. Max depth 3, so it stays a bag, not a filing cabinet.
- **Smart crates (later).** A saved sticker search ("rainy" and before 1980) shown as a crate that fills itself. It is the only dynamic container; shelves and bags are always hand-made.
- **Sorting is an action, not a mode.** Shelves keep the order you gave them. "Tidy by artist" rearranges once and you can undo it.
- **Keyword search is global.** It matches artist, album, year, stickers and your notes (Spotify no longer exposes record labels to hobby apps), and answers by pointing at shelf slots.
- **Spotify stays the source of truth for "saved".** Saving in True Library saves in Spotify; un-saving in Spotify moves the album to a "Gone" crate rather than silently deleting its place and stickers.

## AI librarian (new requirement)

**The librarian suggests a full arrangement — shelves, separator cards, a place for every album and mixtape — from your current Spotify state, and you decide what stays.** It turns the first-run "boxes from the move" table into a shelved room in one tap, and later keeps new arrivals tidy.

- **What it reads:** saved albums (and when you saved them), your playlists, followed playlists, top artists and tracks, recently played, plus your own shelf names, locked shelves and an optional one-line brief ("I think in decades").
- **What it suggests:** named shelves ("After Midnight", "Dutch 80s"), separator cards inside each shelf (artist letter, artist, era, theme, mood), and which albums stay on the table.
- **How it feels:** a pencil draft in the room — ghosted shelf labels and dashed paper cards. Accept per shelf, per card or all at once; undo in one tap. Locked shelves are never touched. "Add cards" on any shelf suggests only separators.
- **Principles:** suggest, never rearrange; it only arranges what you already have; deterministic rules first, model second.
- **Constraint:** Spotify's Developer Policy forbids ingesting Spotify Content into an AI model, so the model sees open MusicBrainz records and your own words, never Spotify data. A rules-only version ships first.

Details, plan and evals: see `03-ai-librarian-strategy.md`.

## Scope

The MVP is the core loop for one person with 300–500 albums: import, shelve, bag, play.

| Area | MVP (v0.1) | Later |
| --- | --- | --- |
| Library | Import Spotify saved albums and playlists (as mixtapes) onto the table; periodic re-sync | Other sources (Bandcamp, local files, Discogs for a physical collection) |
| Shelves | Create, rename, reorder shelves; drag albums into slots; divider cards; archive crates | Multiple rooms; shelf styles (crate, cube unit, wall rack) |
| AI librarian | Suggested shelves and separator cards from your Spotify state; pencil preview, accept per shelf, undo. Rules-only first; model once Spotify confirms and evals pass | Brief and reruns that learn from accepted shelves; stickers as input; Apple Music source |
| Stickers | Not in v0.1 | Free-form keywords with colour, then smart crates from saved searches |
| Bags | Albums and mixtapes, ordered, named | Nested bags; share a bag as a link |
| Playback | Play an album or a bag through Spotify (approach in the technical evaluation doc) | Listening history and spin counts that wear the sleeve |
| Look | 3–4 room wallpapers, switchable | Custom photo wallpaper; time-of-day lighting; CD and cassette formats |
| Platform | Installable web app (PWA), phone and desktop | Native wrapper if the web player limits us |
| Account | Sign in with Spotify, single user | Nothing more planned |

**Non-goals:** recommendations or discovery feeds (the AI librarian arranges what you already have; it never suggests new music), social features, track-level playlist editing, replacing the Spotify app for podcasts and search, multi-user accounts.

## Open questions and success signals

- [ ] Must every album be shelved eventually, or can the crate be a permanent home? Decided: new albums lie on the table until sorted; archive crates are a permanent home, so not everything needs a shelf.
- [ ] When a bag is playing, should its albums visibly leave the shelf (a gap), or only get a marker?
- [ ] How big is the real library: 200 albums or 2,000? This decides whether shelves render as sleeves or as spines. Decided: optimise for 300–500 albums. That is roughly 10–20 shelves of 25–40; sleeves face-out by default, each shelf scrolls sideways, and a zoomed-out spine view gives the whole-room overview.
- [ ] Do mixtapes (playlists) belong in the MVP, or do we stay strictly album-first? Decided: mixtapes are in the MVP.
- [ ] Does playback require Spotify Premium for every listener? Fine for me; matters if we ever share it.
- [ ] Will Spotify confirm in writing that the AI librarian's data flow (MusicBrainz records to the model, Spotify data kept out) is allowed?
- [ ] Should separator-card suggestions be in MVP, or wait until the room has been used by hand for a few weeks?

We will know it works when I open True Library instead of the Spotify app to choose what to play, new albums get shelved within a week, and I pack at least one bag a week without it feeling like admin.
