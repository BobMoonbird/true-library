# True Library — AI Technical Strategy, Implementation Plan & Evals

Nov 20, 2026 · @Boris

## Summary

True Library gets a "librarian": one button that reads your current Spotify state and proposes a full arrangement — named shelves, separator cards inside them, and a place for every album and mixtape. You preview it in the room, keep what you like, and nothing moves until you accept.

The key bets:

- **Suggest, never rearrange.** The AI writes a proposal (a diff against your current room). You accept shelf by shelf, card by card. Locked shelves are never touched.
- **Deterministic first, model second.** Code does the counting (what you saved, when, how often you play it); the model only does what code can't: grouping by feel and naming things well.
- **Compliance shapes the architecture.** Spotify's Developer Policy (III.14) says not to "ingest Spotify Content into a machine learning or AI model". So the model never sees Spotify API payloads or listening history. It sees open catalog records (MusicBrainz, matched by UPC) plus your own shelf names. This is the biggest open risk; see the last section.
- **Small and cheap.** 300–500 albums fit in one model call (~25K tokens). One run costs cents, so no fine-tuning, no vector DB, no training.

## Inputs: what "current Spotify state" means

We read five signals, all still available to Development Mode apps after the [February 2026 changes](https://developer.spotify.com/documentation/web-api/references/changes/february-2026). Popularity, label and followers are gone from albums and artists, and batch lookups (`GET /albums`, `GET /artists`) were removed, so enrichment comes from open catalogs instead.

| Signal | Endpoint | Used for | Goes to the model? |
| --- | --- | --- | --- |
| Saved albums + date saved | `GET /me/albums` | The full set to place; "new arrivals" | No — only the UPC, used to look up MusicBrainz |
| Your playlists (owned) | `GET /me/playlists`, `/playlists/{id}/items` | Mixtapes to shelve; playlists that already act like shelves ("Sunday", "Run") become shelf seeds | Only the playlist name you wrote |
| Followed playlists | `GET /me/playlists` | Shelved as mixtapes; metadata only, no contents | Only the name |
| Top artists / tracks (short, medium, long term) | `GET /me/top/{type}` | "Heavy rotation" shelf, ordering within shelves | No — rules in code |
| Recently played (last 50) | `GET /me/player/recently-played` | "Near the turntable" pile; staleness | No — rules in code |
| Followed artists | `GET /me/following` | Tie-breaker for artist separators | No |

Enrichment outside Spotify: album UPC (`external_ids`, kept after Spotify [reverted its removal](https://developer.spotify.com/documentation/web-api/references/changes/march-2026)) → MusicBrainz release group → artist, title, year, country, release type, community tags. MusicBrainz core data is CC0. Albums with no match (~5–15% expected) are placed by rules only and flagged "unsorted".

The user's own words are the richest input: existing shelf names, separator labels, locked shelves, and a free-text brief ("keep jazz apart, I think in decades").

## Architecture

The librarian is one new Worker route (`POST /librarian/plan`) on the existing stack: React PWA, Cloudflare Worker, D1, IndexedDB. No new services, no vector database, no training.

[embedded content: librarian pipeline · 6 steps across device and Worker]

Spotify data stays on the device and in deterministic code; only the Worker talks to the model, and only with open catalog data.

- **Model:** Claude Sonnet for full-room plans (one call, ~25K tokens in, ~6K out); Claude Haiku for separator-only runs and name suggestions. Structured outputs enforce the JSON schema. Temperature low for stability.
- **Prompt shape:** system prompt with the shelving philosophy and 6–8 good names from your own shelves (few-shot); the user turn is a compact table, one line per item: `a17 | Artist | Title | 1997 | GB | album | ambient, downtempo`. Prompt caching on the system part.
- **Big libraries:** above ~800 items, two passes: first cluster names only ("propose 12 shelves"), then assign items in batches of 200 against those shelves.
- **Caching:** MusicBrainz lookups cached in D1 forever (respect its 1 request/second limit, descriptive User-Agent). Plans stored per run so you can compare and undo.
- **Cost:** a few cents per full plan at current API prices; separator runs under a cent. A daily cap protects against loops.

## Output contract: the shelf plan

The model returns one JSON object, enforced by structured outputs (JSON schema), and the Worker validates it again before the client sees it. Items are referenced by our internal short IDs (`a17`, `m4`), never by name, so the model cannot invent albums.

```json
{
  "plan_version": 1,
  "shelves": [
    {
      "id": "s_new_1",
      "name": "After Midnight",
      "subtitle": "slow electronic, low light",
      "based_on": "existing:s3 | playlist:m4 | new",
      "separators": [
        { "label": "Ambient", "kind": "theme", "items": ["a17", "a203"] },
        { "label": "1990s", "kind": "era", "items": ["a41"] }
      ],
      "why": "12 albums tagged ambient/downtempo, mostly saved in winter"
    }
  ],
  "left_on_table": ["a88"],
  "notes": "Kept your Jazz shelf as is (locked)."
}
```

Rules the validator enforces (and evals measure):

1. **One album, one place.** Every input item appears exactly once across separators or `left_on_table`. No unknown IDs.
2. **Locked shelves are untouched:** same items, same order, same name.
3. **Sizes:** 4–60 items per shelf; 0–8 separators per shelf; 2+ items per separator, unless the separator is an artist letter.
4. **Separator kinds:** `artist_letter`, `artist`, `era`, `theme`, `mood`, `format`, `custom`. The kind drives the card's look (letter tab vs. paper label).
5. **Labels:** shelf name 1–24 characters, separator label 1–16 characters; no emoji; no album or artist names unless the separator kind is `artist`.
6. **`why` is grounded:** it may only cite tags, years, counts or user words present in the input.

If validation fails, the Worker repairs mechanically where it can (drop duplicates, move orphans to `left_on_table`) and retries the model once with the error list. A second failure shows the partial plan with a note, never a crash.

## UX: how suggestions feel

The librarian is a person in the room, not a settings page. It leaves a proposal on the shelves as "pencil": ghosted shelf labels and paper separator cards with a dashed edge. Nothing is real until you ink it.

- **Entry points:** "Ask the librarian" in the room menu; a nudge when 10+ albums lie on the table; first-run onboarding ("Want me to shelve your 412 albums?").
- **Brief (optional):** one line of text plus three toggles: *keep my shelves* (locks all existing), *how I think* (genre / era / mood / artist A–Z), *shelf count* (few big / many small).
- **Preview:** the room re-renders with the proposal. Each shelf shows its name, its `why` line on the lip, and an Accept / Skip pair. Separator cards sit between records like real dividers; tap one to rename, drag to move, swipe to remove.
- **Partial apply:** accept one shelf, all shelves, or "just the separators" for an existing shelf. Unaccepted items stay where they were.
- **Undo:** every apply is one entry in history; "Put it back" restores the previous room in one tap.
- **Rerun keeps your edits:** accepted shelves become locked inputs for the next run, so the librarian learns your taste without any training.
- **Separator suggestions alone:** on any shelf, "Add cards" proposes only separators for that shelf (cheap, fast, the most frequent action after setup).

Branding stays safe: cards and labels sit between or below covers, never over artwork.

## Implementation plan

We ship a rules-only librarian first, so the feature has value even if Spotify says no to the model. The model arrives behind two gates: a written answer from Spotify plus a good MusicBrainz match rate, then the eval bar.

[embedded content: AI roadmap · 4 phases, 2 gates, roughly 6–8 weeks of evenings]

Durations assume side-project evenings and weekends; phases are not to scale.

- **Phase 0, spike:** email Spotify developer support with the exact data flow; run your library through UPC → MusicBrainz and count matches; hand-shelve your albums in the app (this becomes the gold set).
- **Phase 1, rules only:** "New arrivals" stays the table; "Heavy rotation" from top items; each owned playlist with 8+ albums' worth of tracks can seed a shelf; A–Z artist cards on any shelf over 30 albums. Same preview/accept UI the model will use later.
- **Phase 2, Librarian v1:** `/librarian/plan` route, prompt + schema, validator and repair, preview in the room, eval harness with layers 1–3 in CI.
- **Phase 3, cards and taste:** separator-only runs per shelf, the brief and toggles, reruns that keep accepted shelves, monthly taste eval against your gold.
- **Later:** two-pass plans for 800+ albums; Apple Music as a second import source; stickers (keywords) as model input once they exist.

## Evals

The ship gate is simple: 100% valid plans, at least 0.7 run-to-run stability, and you accept at least 60% of suggested shelves on your own library. Everything below exists to hit those three numbers and keep them there when prompts or models change.

**Test set (built once, versioned in the repo):**

- **Your library, hand-shelved.** Export your real arrangement after 2–3 weeks of manual use. That is the gold standard, and the only one that matters for taste.
- **4 synthetic libraries** built from open MusicBrainz data: "jazz head" (300 albums, deep in one genre), "omnivore" (500, 40 genres), "decades" (200, mainstream pop/rock), "messy" (350, 20% unmatched, duplicates, compilations, deluxe editions).
- **Edge cases:** 5 albums; 1,500 albums; every shelf locked; a brief that contradicts the library ("sort by mood" with no tags).

**Four layers of checks:**

| Layer | What it checks | How | Target |
| --- | --- | --- | --- |
| 1. Hard checks (code) | Schema valid; each album once; no unknown IDs; locked shelves untouched; size and label limits | Validator, every run, in CI | 100% |
| 1. Hard checks (code) | Grounding: every `why` cites only tags, years, counts in the input | String match against the input record | ≥ 98% |
| 2. Stability (code) | Same input, 3 runs: how similar are the groupings? | Adjusted Rand Index between runs | ≥ 0.7 |
| 2. Stability (code) | Rerun after accepting half: accepted shelves unchanged | Diff | 100% |
| 3. Quality (LLM judge) | Coherence: do items on a shelf belong together? | Claude grades each shelf 1–5 against a rubric, sees tags only | Mean ≥ 4.0 |
| 3. Quality (LLM judge) | Names: specific, evocative, not generic ("Rock", "Misc" score 1) | Same rubric | Mean ≥ 4.0 |
| 3. Quality (LLM judge) | Separators: do cards make browsing faster (useful split, not one per album)? | Same rubric | Mean ≥ 3.8 |
| 3. Quality (LLM judge) | Brief followed: "decades" brief yields era separators | Rubric item | ≥ 90% |
| 4. Taste (you) | Agreement with your own shelving | Pairwise: share of album pairs together in gold that are together in plan | ≥ 0.6 |
| 4. Taste (you) | In-app: shelves accepted, cards kept, albums moved after accept | Local event log, no third-party analytics | 60% accepted; < 10% moved |

**Judge calibration:** before trusting the LLM judge, you grade 40 shelves blind; the judge must agree within 1 point on 85% of them. Recheck whenever the judge prompt changes.

**Cadence:** layers 1–3 run in CI on every prompt or model change (~5 minutes, a few dollars). Layer 4 runs monthly, or after a big library change. Results land in a small eval table in the repo, one row per run, so regressions are visible.

## Risks, terms and open questions

The one risk that could kill the feature is Spotify's terms, not the AI. Everything else is ordinary product risk.

| Risk | Why it matters | Mitigation |
| --- | --- | --- |
| Spotify Developer Policy III.14 | It forbids training on Spotify Content "or otherwise ingest[ing]" it into an AI model. Sending saved-album payloads to an LLM is plausibly "ingesting". | Model sees only MusicBrainz records and your own words. Listening signals stay in deterministic code. Ask Spotify developer support in writing before building phase 2. |
| Spotify Developer Policy III.13 | It bans analysing Spotify Content to create "derived listenership metrics" or user profiles. | No stored taste profile, no scores. Rules like "played in the last 30 days" are computed on the fly and shown, never kept. |
| Unmatched albums | Deluxe editions, regional releases and compilations often lack a clean UPC match. | Fuzzy match on artist + title + track count as fallback; unmatched go to the table, labelled. |
| Bland names | LLMs default to "Chill Vibes". | Name rubric in evals; few-shot examples of good names from your own shelves. |
| Plans feel random | Rerunning gives a different room. | Accepted shelves lock; temperature low; stability eval. |
| Privacy | Your library is personal. | Model calls from the Worker only; no logging of inputs; provider with no training on API data; local event log only. |
| Cost | Unbounded reruns. | Max 10 full plans a day per user; separator-only runs are small. |

I'm not a lawyer; the III.14 reading above is a conservative interpretation, and Spotify's answer may be stricter or looser.

**Open questions:**

- Will Spotify confirm that sending MusicBrainz data (not Spotify payloads) to an LLM is fine for a Development Mode app? If not, fallback is phase 1 only: rules + MusicBrainz tags + a local naming dictionary, no model.
- Is Apple Music (MusicKit) a better first source for the AI feature, given its terms?
- Do separator cards belong in MVP, or only after the room has been used manually for a while?

**Sources:** [Spotify Developer Policy](https://developer.spotify.com/policy/) · [Feb 2026 Web API changelog](https://developer.spotify.com/documentation/web-api/references/changes/february-2026) · [Feb 2026 migration guide](https://developer.spotify.com/documentation/web-api/tutorials/february-2026-migration-guide) · [March 2026 changelog](https://developer.spotify.com/documentation/web-api/references/changes/march-2026)
