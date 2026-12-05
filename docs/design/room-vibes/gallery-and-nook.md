# Room vibes: quiet gallery (#52) and listening nook (#53)

Part of epic #19. Two new wallpapers, chosen in Style like the other five. Nothing else about the room changes:
same shelves, same layouts (Spines / Covers / Flip bin), same objects, same drag and drop.

## Quiet gallery (#52)

![Gallery: spines and covers on desktop, spines on phone](gallery.png)

- **Wall:** limewashed white with a faint concrete grain, three soft pools of light from a ceiling track.
  The track and its three spotlights are drawn in `RoomDecor`; the pools are part of the wallpaper token.
- **Floor:** polished concrete with saw-cut seams.
- **Shelves:** the wooden case disappears. Each shelf becomes a pale niche in the wall with the shelf lip
  (in the chosen wood) as its ledge.
- **Face-out vs spine-out (the feature it needs):** it reuses what the Spines layout already has: the first
  record on each shelf is face-out, the rest spine-out. In the gallery that face-out sleeve is hung like a print:
  a white mat and a brass picture light above it. In Covers every sleeve gets the mat. No new data, no new
  setting, no change to Bookcase.tsx or RecordViews.tsx: the rules key on `data-room` / `data-layout` on the room.
- **Artwork:** the mat and the light are box-shadows *outside* the sleeve; nothing is drawn on the art.
- "Now spinning" stays on the sleeve stand by the turntable, unchanged.

## Listening nook (#53)

![Nook on desktop and phone, city at night](nook.png)

![The four weathers: rain, snow, fog, city at night](nook-weathers.png)

- **Wall:** dark plum-brown panelling with a dado line and a warm reading-lamp glow (top right). Dark wall, so
  room text turns light like Late night.
- **Floor:** a woven rug over dark boards.
- **Window:** between the room name and the tools on desktop, top right on phones. Decorative only:
  no clicks, hidden from screen readers.

### Which weather

No location and no weather API (ask Boris before adding one). The clock picks it:

| When | Weather |
|---|---|
| 20:00 to 06:00 local | city at night |
| Day, November to March | snow, rain or fog, changes once a day |
| Day, April to October | rain or fog, changes once a day |

The window rechecks every 10 minutes, so the city lights come on at 20:00. For testing,
`localStorage['tl.weather'] = 'rain' | 'snow' | 'fog' | 'city'` pins one.

### Motion spec

| Weather | Moving layers | Motion | Duration |
|---|---|---|---|
| Rain | 2 sheets of dashes, 9° slant | translateY, linear, loop | 0.7 s and 1.05 s |
| Snow | 2 layers of flakes | translate down with a 6 px sideways drift | 16 s and 11 s |
| Fog | 2 fog banks | translateX, one reversed | 48 s and 75 s |
| City | lit windows; a few switch on and off | opacity steps | 9 s |

Static extras: drops on the glass (rain), tree line (fog), skyline and moon (city).

**Reduced motion** (`prefers-reduced-motion: reduce`): every animation stops; the window is a still picture of the
same weather.

### Performance budget (low-end phones)

- CSS only. No JS per frame, no canvas, no images. One 10-minute timer.
- Only `transform` and `opacity` animate (compositor), on at most 2 layers; phones (< 900 px) animate **1** layer.
- No `filter`/`blur`. Masks and gradients are static inside the moving layers, so they raster once.
- The window's sky has `contain: strict`; it is about 118 × 59 px on phones, 150–230 px wide on desktop.
- The browser pauses the animations in hidden tabs.
