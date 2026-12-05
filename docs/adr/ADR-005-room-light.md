# ADR-005: Room light and ambient colour

- Status: proposed (2026-12-05, issues #50 and #57, epic #19)
- Code: `apps/web/src/features/room/light/`

## Decision

The room is lit automatically. There is no setting.

**Time of day (#50).** `lightAt(hour)` blends keyframes over the local clock: a cool, even light
at noon, warm low sun from about 17:00 (golden hour), a desk-lamp pool after about 20:00, and a
soft sunrise around 7:00. There is no location, so the day is a fixed one (sunrise ~6:00, sunset
~20:00). Real sunrise and sunset would need the user's location; that needs Boris's OK first.
The sun's position moves a slanting light patch across the wall and sets which way furniture and
bookcase shadows fall (`--tl-light-shadow-x`).

**Ambient colour (#57).** While a record plays, the room picks up its cover's most vivid common
colour, softened to light (saturation ≤ 60 %, lightness 42–62 %): a glow around the player, a
pool on the wall, the turntable's felt mat and the drawn vinyl's centre label. Paused: the pool
drops to half. Nothing plays: gone. The colour is read from an off-screen copy of the cover in a
24 × 24 canvas. If the image server doesn't allow that (no CORS), the record's spine colour is
used, so the tint is always stable per record.

**How it's wired.** `<RoomLight/>` (mounted once in the shell) writes `--tl-light-*` custom
properties on `<html>`. `light.css` paints them on `.tl-wall::after` in rooms whose root has
`data-room-light` (Room and Play), and furniture shadows read them with fallbacks. Every
wallpaper gets the light; new wallpapers need nothing extra. The properties are registered with
`@property`, so changes fade over ~2 s; with `prefers-reduced-motion` they switch instantly.

Preview: `?light=dawn|day|golden|night` (or an hour like `?light=18.5`) and `?tint=%23RRGGBB`.

## Rules

1. **Artwork is never touched.** Light lands on the wall, the floor and the furniture only.
   The light layer sits under the shelves, the records and the text. Covers are never tinted,
   overlaid, filtered or cropped. Reading a cover's pixel colours for the room is not a change to
   the artwork.
2. **Contrast.** Everything the light lays over the wall (wash, sun, lamp, ambient pool, each at
   its strongest point) must keep the room's faintest wall text (`--room-ink` at 75 %) at
   **4.5:1 or more** (WCAG 2.2 AA) against the wallpaper's base colour. `fitLight()` enforces
   this at run time: it turns down, in this order, the ambient pool, the lamp, the sun and the
   wash, and only a layer that is actually lowering contrast. A test checks every wallpaper at
   every half hour with extreme tints (white, black, pure primaries).
3. **Light, not paint.** Ambient pool ≤ 20 % opacity (10 % paused), lamp ≤ 38 %, wash ≤ 32 %.
   A tint never becomes a background behind text or controls.
4. **Automatic.** No new setting, no stored data. The tint is computed on the fly and not kept.

## Not done here (follow-ups)

- A highlight on the spine edge (in `RecordViews`, owned by other batches; spine colours could
  later come from the same cover sampler).
- Real sunrise/sunset from location (ask first).
