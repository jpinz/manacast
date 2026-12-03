# Visit: Tailwind + Kobalte-style restyle (app, landing, overlay)

Command: treat (follow-on request). Direction agreed with the user: Kobalte.dev structure and feel; keep ManaCast yellow, Allo, logo; Tailwind everywhere; restyle all three pages.

## Changes
- Tailwind v4 (`tailwindcss`, `@tailwindcss/vite`) wired in vite.config.ts. Shared system in `src/styles/theme.css`: neutral near-black tokens, accent/focus/danger, radii, base layer, `@utility` primitives (btn, field, check, tab, chip). Kobalte states via native `data-*:` variants.
- App: 56px header with chip, underline tabs (scroll instead of 3+2 wrap), camera stage as inset box, teal note callout, flat history rows with set-code chips; "Add card" demoted to secondary so "Start camera" is the single primary. app.css keeps only third-party DOM, ignore-zone handles, native checkbox marks.
- Landing: docs layout — sticky header with persistent "Launch app", left section nav ≥1024, "On this page" scroll-spy ≥1280, 48rem column, inset demo box, tinted callout, details/summary FAQ.
- Overlay: neutral dark / white light panels, chip set code, medium-weight names; runtime vars (--accent, --panel-opacity, data-theme) preserved; transparent page kept.

## Verification
- typecheck clean; vitest 139/140 (pre-existing settings.test failure); build ok.
- DOM probe: 0 contrast fails, no overflow at 375/768/1280/1920 (app, landing). Overlay body text ≥4.5:1, muted ≥5.5:1 worst-case at default opacity.
- Detector: 2 hits on the landing demo toggle switch (icon-tile, status-dot) — false positives (real switch).
- Fresh-look review acted on: competing yellow primaries. Not acted on (pre-existing, out of scope): tiny overlay in app preview at 1280, mobile settings below history, light-theme price olive mix, follow-panel name clipping.

## Not checked
Live camera, real OBS connection, Safari/Firefox, 200% zoom on the new layout.

## Noted bug (pre-existing, not fixed)
If saved history fails validation, App.tsx sets the history error inside a signal initializer, which Solid rejects; the page fails to render.

## Follow-up: landing as a product page
User feedback: the landing read as a docs page. Removed the docs sidebars, "On this page" TOC and scroll-spy. Now a 72rem product layout: split hero (headline left, lede + CTAs right), full-width demo, full-bleed ruled sections, three-column ruled steps and features, two-column FAQ, inset closing CTA band. Probe: 0 contrast fails, 0 overflow at 375/768/1280/1920; build ok.
