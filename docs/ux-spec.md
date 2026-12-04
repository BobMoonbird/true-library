# True Library — MVP UX spec (final)

- Status: **FINAL for MVP (M1)**, approved by Boris on 2026-12-04
- Source of truth: the clickable prototype `prototypes/v2/index.html` (live: https://claude.ai/artifact/Y65somYzncA1n8Va7yeyrR). When this text and the prototype disagree, the prototype wins; ask Boris for anything neither covers.
- Supersedes for UX: `prototypes/desktop.html`, `prototypes/mobile.html`, and the S3 and S4 spikes in `build-plan.md`. S3 is decided below, and S4 is this document.
- Mock-only parts of the prototype (generated covers, fake playback, the "UX test" panel, the scenarios) are **not** product features.

## 1. Changes to the build plan

| Build plan said | Final UX |
|---|---|
| 5 tabs: Room, Find, Shelves, Play, Style | **3 destinations: Room, Find, Play.** There is no Shelves page; you arrange shelves in the room. Style is a sheet opened from the top bar. |
| S3: drag on desktop, Place sheet on touch | **Both work on both.** Mouse: drag after moving 6 px. Touch: press and hold for 330 ms, then drag. Moving more than 9 px before that scrolls instead. A tap always opens the record sheet, which has "Give it a place". |
| Table and turntable dock in the room | The table and the Stack are **objects in the room**, plus a **bottom dock** that opens on either of them (see §4). |
| Place sheet picks a shelf | The Place sheet picks a shelf **and a slot** (see §5). |
| — | **Three shelf layouts** (Covers by default, plus Spines and Flip bin) and a **now-playing sleeve stand** beside the player. |

## 2. Layout and navigation

- **Desktop (≥900 px):** top bar (brand · Room/Find/Play · Style · avatar), the screen, the dock, and a player bar.
- **Phone (<900 px):** compact top bar, the screen, the dock (collapsed by default), a mini player, and a tab bar (Room/Find/Play). Safe-area insets are respected.
- The phone uses its own layout, never a scaled-down desktop.
- Moving to Find or Play on a phone collapses the dock.
- Only screens scroll; the app shell never scrolls.
- Routes use hash routing per ADR-001: `#/room`, `#/find`, `#/play`.

## 3. Room

- Wallpaper (5 options) with a floor. The header holds the room name, a counts line (records · shelves · on the table), the **layout switch** (Spines / Covers / Flip bin) and **Find in my room**.
- **Bookcase:** one compartment per shelf. Each shelf scrolls sideways. Its lip shows a label button (opens the shelf sheet), markers (orange dot = playing, light dot = holds a Stack record) and a count. An empty shelf reads "empty shelf, drop records here".
- **Layouts:**
  - **Covers (default):** face-out sleeves (128 px desktop, 104 px phone) with title and artist *below* the artwork, one shelf per row.
  - **Spines:** dense, the first record face-out, two shelf columns on desktop.
  - **Flip bin:** overlapping sleeves. Hovering lifts one and shows its name on the lip; on touch you tap. Note the Spotify rule against cropping artwork when reviewing this layout.
- Nothing is ever drawn on artwork. Markers and labels go on spines, captions or lips.
- **Side zone (desktop):** the player on a sideboard, the **now-playing stand** beside it, and below it the **Stack object** and the **Table object**.
- **Phone:** the Stack and Table objects sit in a row above the bookcase. The player is the mini player.
- **Stack object:** sleeves leaning on a rack. The front one is tagged "1 · next". Tag "Stack · n", hand-written note "plays next, in order".
- **Table object:** a small table with up to 5 sleeves lying at angles. Tag "On the table · n", note "new, not shelved yet".
- Both objects open the dock on their tab and accept drops.
- **+ New shelf** below the bookcase opens a name sheet. The new shelf goes last and scrolls into view.
- **Find in my room:** filters live. Matches get an orange outline and the rest dim to 18%. A line under the header names the shelves that matched (with "Open" when there is one match). The first match scrolls into view. With no match it offers "Search Spotify".
- **Empty room (first run):** a card explains that albums land on the table first, with the button "Bring in my Spotify library" (goes to Find → Saved on Spotify).

## 4. Dock (the table and the Stack in reach)

- The header has two tabs: **On the table n** and **Stack n**, plus a collapse button. Tapping the active tab collapses the dock. Both tabs are drop targets even when collapsed (Stack adds at the end).
- **Table tab:** a wooden table-top surface. Records lie rotated −5° to +5°, with title and artist on a paper tag below.
  - Hint: "**New arrivals lie here until they get a place.** Drag one onto a shelf, or tap it."
- **Stack tab:** a dark wooden rack. A "turntable ←" cap sits on the left and records run left to right in play order. Number tags read "1 · next" (orange), then 2, 3 and so on.
  - Hint: "**Records pulled off the shelves to play next.** Left plays first; drag to reorder."
  - Buttons: Clear, **Play the stack**.
- A record in the Stack **stays on its shelf** (one album, one place) and gets a marker there.

## 5. Record sheet and placing

- A tap on any record (shelf, dock, Play crate) opens the **record sheet**: a right drawer on desktop, a bottom sheet on phone. Swipe down or Esc closes it.
- **Record sheet contents:**
  - Cover, title and artist.
  - Facts: Place ("Late Night, 4 of 12 · next to X and Y"), Released/tracks, Played, and Stack position if it has one.
  - Actions: **Play now**, **+ Stack** or **Take off the stack**, **Give it a place** or **Move to another place**, and **Back to the table**.
  - **Remove from library…**
  - On a locked shelf, the move and remove actions are hidden.
- **Place, step 1 (shelf):** a list of shelves. Locked shelves are disabled. The current shelf has a dashed border. The rules librarian's pick (M3) is highlighted, and the M1 version shows no pick. "Or a new shelf…" creates a shelf and goes to step 2.
- **Place, step 2 (slot):** a mini shelf of the other records with tappable gaps. The orange gap is the chosen slot. The default is alphabetical by artist, or the current slot if the record is already on that shelf. A line reads "After X, before Y" / "First on the shelf" / "at the end". Buttons: ← Shelves, **Place it here**.
- **Remove from library (DECIDED):**
  - The record sheet shows an inline confirm stating its consequences: the shelf gap closes, the record leaves the Stack, and playback stops if it is playing.
  - Buttons: "Keep it" and **Remove** (red).
  - Removing affects True Library only and never unsaves on Spotify. The record becomes a `removed` tombstone.
  - It can be undone, and restored from Find → Saved on Spotify → "Removed from your library" → Restore, which puts it back on the table.

## 6. Drag and drop (all pointer types)

- **Pick up:** a ghost sleeve (72 px) follows the pointer. On touch it sits above the finger. The source dims to 25%. Touch gives a short vibration where supported.
- **Drop targets:**
  - Shelf compartment or shelf-sheet grid: insert at a gap.
  - Stack rack: insert at a gap, or reorder.
  - Stack tab or Stack object: add at the end.
  - Table tab, Table object or table surface: back to the table. A card dragged from the Stack is only taken off the Stack.
  - Player, now-playing stand or player bar: play now.
- Locked shelves refuse drops with a toast.
- **Drop position:** gaps sit between the other records, ignoring the one being dragged. Use the nearest gap on the x axis (in grids, the nearest row first). The mark only moves to a new gap once that gap is at least 14 px closer than the current one, so it doesn't flicker. A 4 px orange caret, clipped to the visible container, marks the gap.
- **Label:** a floating label names the result: "after Blue · before Getz/Gilberto", "first on Late Night", "after X, at the end", "number 2 · …" for the Stack, "play it now", "back on the table", "take it off the stack". On touch the device ticks (`vibrate(4)`) when the gap changes.
- **Edge scroll:** a shelf scrolls sideways only after the pointer rests within 44 px of its edge for 280 ms, faster the closer it gets. The screen scrolls vertically the same way, within 56 px.
- A click right after a drag is ignored.

## 7. Undo and feedback

- Every change to place, shelf, Stack or library takes a snapshot first. The toast shows the result plus **Undo** for 5 s; other toasts last 2.2 s.
- Ctrl/Cmd+Z undoes on desktop. Keep at least 30 steps of history.
- Toast examples: "Punisher → Sunday Morning, 2 of 12", "Added to the stack · number 3", "Blue removed from your library".

## 8. Shelf sheet

- Opened from a shelf's lip label. It has:
  - An editable name, saved on change.
  - A **Locked** toggle: no moves in or out, and the librarian skips the shelf.
  - **Tidy once by** Artist / Year / Colour, a one-off sort that can be undone, after which the order is manual again.
  - A grid of covers with a position number. Drag reorders (touch: press and hold).
  - **Remove shelf**, which needs a second tap to confirm. Its records go back to the table; records are never deleted.

## 9. Find

- **Search Spotify:** a big search field plus tabs. Results show cover, title, artist · year, and either **+ Add to table** or a link to where the record lives ("Late Night" / "On the table").
- With no query, show suggestions ("New from artists on your shelves").
- **Saved on Spotify (n):** albums, then "Your playlists become mixtapes", as rows with checkboxes. Records already in the library are greyed out ("in library").
  - Select all / Clear. A sticky bar reads "**Put n on the table**", and confirming goes to the Room with the table open.
  - After the lists comes the "Removed from your library" restore list.
- Note for the build: this Find searches Spotify and handles importing. Searching your own library is "Find in my room" (§3). Build-plan step 10's local search maps onto that.

## 10. Play

- **Flip through panel:**
  - Filter chips: Everything, each shelf, On the table, Gathering dust (not played for 90 days or more).
  - A horizontal crate of covers (snap-scroll) with the current one raised. Arrow buttons and ←/→ keys move through it.
  - Meta for the current record: title, artist, place, last played.
  - Actions: **Put it on**, **+ Stack**, and **Pull one for me** (random).
- **Now-playing panel:**
  - The player (turntable for vinyl) with the **sleeve stand** beside it.
  - Title and artist.
  - A **Playing on** device picker: This browser · Web Playback / phone · Spotify app / speakers · Spotify Connect.
  - The track list, split into Side A / Side B for vinyl. Tapping a track plays it.
- **Side B pause** (vinyl, on by default, toggled in Style): playback pauses at the halfway track and shows "Side A is over. Flip the record to keep going." with **Flip to side B**.
- **No active device:** a sheet "Spotify isn't awake" with **Open Spotify and play** and "Not now". This is the Web API no-active-device error, and the handling from the S2 spike applies.
- **Player bar (desktop):** cover, title · current track, prev/play/next track, progress, "Up next: X", and the device chip.
- **Mini player (phone):** spinning disc or cover, title, "artist · on device", play/pause and next record, plus a thin progress line.
- Both the player bar and the mini player accept drops.
- Playing a record takes it off the Stack. When a record ends, the next Stack record starts.

## 11. Style sheet

- Wallpaper tiles: Living room, Home office, Kitchen, Late night, Beach house. Dark walls switch the room text to light.
- Format: Vinyl (MVP) / CD (later) / Cassette (later). These change visuals only, and in M1 CD and cassette are shown as "later".
- Furniture: Walnut / Oak / White ash.
- Listening: the "Pause to flip to side B" toggle.
- Shelf layout lives in the room header, not in Style.

## 12. Out of MVP scope (in the prototype for context only)

- Librarian **Pencil in places / Accept all / Erase** in the table tab, and **Suggest shelves** (pencil plan sheet) on first run. These are **M3** (rules-only). M1 shows neither button.
- Everything in the UX test panel.

## 13. Mapping to build-plan steps

- **Step 5 (shell):** §2, with 3 destinations, the dock area and the Style sheet.
- **Step 6 (import):** §9 Saved on Spotify, plus the §3 empty room.
- **Step 7 (room):** §3 and §4 visuals, the layouts, the stand and the objects. The 500-sleeve budget applies to every layout.
- **Step 8 (shelving):** §5, §6, §7 and §8, plus remove/restore.
- **Step 9 (Stack + play):** §4 Stack, §10 and the player bar/mini player.
- **Step 10 (find):** §9 Spotify search plus §3 room search.
- **Step 11 (style):** §11.
- **S3 spike:** closed by §1 and §6. Still verify press-and-hold on a real iOS Safari device in step 8.

## 14. Open questions (do not block M1; default in brackets)

- Which shelf layout should win long-term? [ship all three; Covers default]
- Is Flip bin acceptable under Spotify's "don't crop artwork" rule? [keep it, review before public release]
- Name of the up-next pile. ["Stack"]
- Should the librarian's slot guess be alphabetical even on hand-ordered shelves? [alphabetical in Place step 2; M3 revisits]
- Should a phone's dock open by default when the table has records? [collapsed; objects in the room open it]
- Can you play a Spotify search result before adding it? [no, only "Add to table"]
- Is the side B pause charming or annoying in daily use? [on by default, toggle in Style]
- Not yet tested by Boris: resuming on another screen size, and the first-run flow.
