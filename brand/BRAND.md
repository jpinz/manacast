# ManaCast brand: mark, principles and flow

## The mark: "Card & Cast"

![ManaCast mark](manacast-mark.svg)

Two cards on an ink tile tell the product's story:

- **Ivory outline (back):** the physical card held up to the webcam.
- **Yellow card (front):** the copy ManaCast puts on stream, carrying a `((•))` broadcast signal.

The front card tilts toward the viewer (+7°) and the physical card tilts away (−12°), so the mark reads as one card being lifted off the table and onto the screen. It uses filled shapes instead of thin outlines, so it stays legible at favicon size.

| File | Use |
|---|---|
| `manacast-mark.svg` | Default mark and favicon (ink tile, full color). |
| `manacast-mark-mono.svg` | Single color with knocked-out signal, using `currentColor` for inline SVG on any solid background. |
| `manacast-lockup.svg` | Mark and wordmark for dark backgrounds. "Mana" uses Ivory and "Cast" uses Action Yellow. |

### Construction

- 48 × 48 grid, tile radius 11 (≈23%).
- Front card: 21 × 30 (playing-card ratio ≈ 0.7), radius 3.5, rotated +7° around (28, 23). Its 2px ink edge separates it from the back card.
- Back card: 19 × 27 outline, 2.5 stroke, rotated −12°.
- Signal: 2.6 radius dot and arcs with radii 4.5 and 8, 2.3 stroke, round caps.

### Usage

- **Minimum size:** 16px for the tiled mark; 20px for the mono mark.
- **Clear space:** at least a quarter of the mark's width on every side.
- **Wordmark:** Allo 700 with roundness 70, tracking approximately −0.02em, written as one word, ManaCast, with a capital C. The lockup SVG uses live text. Outline it before using the lockup where the font is unavailable.
- **Colors:** Landing Ink `#082c38`, Ivory `#f4f8ec`, Action Yellow `#ffd45c`. Only the signal card is yellow.
- **Don't:** recolor the cards individually, remove the tilt, add shadows or glows, place the full-color mark on yellow, or use official Magic mana symbols in place of the signal. ManaCast is not affiliated with Wizards of the Coast.

## Design principles

1. **The card is the star.** Every screen, overlay and frame exists to show a card. Interface chrome stays quiet so the card and its details carry the stream.
2. **Yellow means live.** Action Yellow is reserved for things that are live or actionable: the cast card, primary actions, selected controls and the current result. If something is yellow, it is happening now or can be clicked.
3. **Readable at stream size.** Overlay text and the mark must survive 1080p downscaling, bitrate compression and a small Twitch player. Prefer filled shapes, high contrast and generous sizes over hairlines and microtype.
4. **Local by default, and visibly so.** Video stays in the browser and card data goes straight to local OBS. Design should reinforce that: no cloud metaphors, plain-language privacy notes beside camera controls, and secrets masked.
5. **The streamer is mid-show.** Assume the user is live with one hand holding a card. Settings are changed before the show. During the show, the app must work without needing attention, and its status must be readable at a glance.
6. **Mat before lift.** Matte tonal zones and thin rules create depth. Physical tilt and shadow belong only to illustrated cards, echoing the mark.
7. **Credit the source.** Card data and imagery come from Scryfall. Attribution is part of the design, not a footnote to hide.

## Core flow

```mermaid
flowchart LR
  A[Landing page] -->|Launch app| B[Grant camera access]
  B --> C[Pick camera and resolution]
  C --> D[Connect OBS WebSocket<br/>port + password]
  D --> E[Copy overlay URL]
  E --> F[Add OBS Browser Source]
  F --> G((Live))
  G --> H[Hold card to camera]
  H --> I{Recognized?}
  I -->|Match| J[Card panel on preview<br/>and in OBS]
  I -->|Below threshold| H
  J --> K[Card history and<br/>celebration if valuable]
  K --> H
```

### Flow by moment

| Moment | Goal | What the UI does |
|---|---|---|
| **Discover** (landing) | Understand ManaCast in five seconds. | Shows the illustrated mat with a card being cast; offers one yellow "Launch app" action. |
| **Set up** (once) | Connect camera and OBS without confusion. | Opens camera access first, then the OBS setup tab with numbered steps, a copyable URL and connection status. |
| **Tune** (pre-show) | Make recognition and the overlay fit the stream. | Uses the Recognition, Overlay and Effects tabs while the live preview stays mounted, so changes appear immediately. |
| **Stream** (live) | Hold up a card and have it appear on stream. | Shows a confident match in yellow and pushes it to OBS. Low-confidence results stay silent rather than showing wrong cards. Status dots always include text. |
| **Recover** | Fix problems mid-show. | Explains busy cameras (OBS Virtual Camera hint), lost OBS connections (auto-retry and status) and unknown cards (history unchanged) in one sentence, with one action. |

### States to design for

- **Camera:** off → requesting → live → busy/denied.
- **OBS:** disconnected → connecting → connected → auth failed.
- **Recognition:** idle → scanning → matched → low confidence → filtered out (set or query).
- **Overlay:** hidden → showing card → celebrating → reduced motion.
