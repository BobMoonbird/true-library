# True Library — handoff bundle

Everything from the True Library project on claude.ai, exported as local files for Claude Code. Exported 2026-12-04.

**To start building:** unzip, `cd true-library-handoff`, run `claude`, and paste the prompt from `KICKOFF.md`. `CLAUDE.md` is loaded automatically and gives Claude Code the project context and rules.

```
CLAUDE.md                          project memory for Claude Code (rules, stack, reading order)
KICKOFF.md                         first prompt to paste (scaffold + M0/M1)
docs/
  00-overview.md                   all decisions so far (project overview doc)
  01-product-concept.md            Product Concept (Draft v0.1)
  02-playback-and-tech-options.md  Playback & Tech Options
  03-ai-librarian-strategy.md      AI Technical Strategy, Implementation Plan & Evals
  04-technical-implementation-plan.md  Technical Implementation Plan  ← build spec
  research/licensing-and-royalties.md  Music Streaming Licensing & Royalty Models
prototypes/
  desktop.html                     clickable desktop prototype (open in a browser)
  mobile.html                      clickable mobile prototype (open in a browser)
design/
  README.md                        how to use the design-canvas export
  canvas.json                      board layout and titles
  boards/*.dc.html                 9 artboards (style board, wallpapers, mobile, desktop, formats)
```

**What didn't come across:**

- Diagrams embedded in the docs (architecture, organising model, roadmaps) appear as `[embedded content: …]` placeholders; the surrounding text carries their meaning. Open the original doc links in `docs/00-overview.md` to see them.
- The design boards need the claude.ai design-canvas runtime (`support.js`) to render; use them as source for tokens and component styling. The two prototypes open standalone.
