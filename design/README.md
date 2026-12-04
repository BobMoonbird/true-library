# Design canvas — "The Listening Room"

Exported from the claude.ai Design artifact (https://claude.ai/artifact/RMAniuCiyAknwk779nEpjq).

`canvas.json` lists the boards, their titles and sizes. Each `boards/*.dc.html` is one artboard.

**These files do not open standalone.** They load `./support.js`, the design-canvas runtime, which belongs to the claude.ai Design tool and is not included. Treat them as **design source**: read the inline `<style>` blocks and markup for colours, type scale, spacing, shelf/sleeve/turntable/cassette/CD shapes and wallpaper treatments, and port those into `packages/ui` tokens and components.

For something you can open in a browser, use `prototypes/desktop.html` and `prototypes/mobile.html` (self-contained; only Google Fonts load from the network).

| Board | Size | What it shows |
| --- | --- | --- |
| Main.dc.html | 1440×1040 | Style board — palette, type, materials |
| Wallpapers.dc.html | 1440×1040 | Room wallpapers |
| Shelf-Mobile.dc.html | 390×844 | Mobile — shelves (interactive) |
| Bag-Mobile.dc.html | 390×844 | Mobile — packing a bag |
| Turntable-Mobile.dc.html | 390×844 | Mobile — turntable |
| Desktop-Room.dc.html | 1440×900 | Desktop — the room (interactive) |
| Formats.dc.html | 1440×1040 | Vinyl, CD, cassette |
| Desktop-CD.dc.html | 1440×900 | Desktop — CD format (interactive) |
| Desktop-Cassette.dc.html | 1440×900 | Desktop — cassette format (interactive) |
