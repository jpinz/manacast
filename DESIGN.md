---
name: ManaCast
description: Kobalte-style structure — quiet near-black neutrals, thin rules, underline tabs — carrying ManaCast's yellow, Allo and the Card & Cast mark.
colors:
  inset: "#111214"
  canvas: "#18191b"
  raised: "#212326"
  hover: "#2a2d30"
  line: "#2e3134"
  control: "#6b7177"
  subtle: "#8f9498"
  muted: "#a9aeb0"
  fg: "#f4f5f0"
  accent: "#ffd45c"
  accent-hover: "#ffe18a"
  on-accent: "#1a1405"
  focus: "#8ae6da"
  danger: "#ffb4ad"
  success: "#76cfa6"
typography:
  family: '"Allo", system-ui, sans-serif'
  headings: "font-medium, tight tracking; landing h1 up to 3.5rem, app h2 ~1.75rem"
  body: "0.875–1.0625rem, leading 1.6, muted for secondary text"
rounded:
  chip: "0.25rem"
  control: "0.4rem"
  box: "0.5rem"
components:
  btn: "min-h-9, rounded-control, text-sm semibold; variants btn-primary (accent), btn-secondary (raised + line), btn-ghost, btn-sm"
  field: "inset bg, control border, rounded-control"
  check: "Kobalte Checkbox.Control; data-checked → accent fill"
  tab: "underline tab; aria-selected → accent 2px underline"
  chip: "raised bg, xs medium muted text (set codes, version, counts)"
---

# Design System: ManaCast

<!-- impeccable:design-map -->
Name: ManaCast
Styling: Tailwind v4 via src/styles/theme.css (@theme tokens, base layer, @utility primitives btn/field/check/tab/chip). Kobalte states use native data-*: variants; no plugin.
Colors: neutrals inset/canvas/raised/hover/line/control/subtle/muted/fg; accent #ffd45c; focus #8ae6da; danger #ffb4ad; success #76cfa6
Fonts: Allo (display, headline, title, app-title, body, app-section, label, check-label)
Spacing: Tailwind default scale
Radius: chip 0.25rem, control 0.4rem, box 0.5rem
North Star: "The Tabletop", in Kobalte's docs structure
Brand: The "Card & Cast" mark places a tilted yellow card carrying a `((•))` signal over an ivory outlined card on an ink tile, showing the physical card becoming its on-stream copy. It appears beside the wordmark and as the browser favicon. Construction, usage, design principles and the core flow are in brand/BRAND.md.
Rules:
- The Yellow Has Work Rule. Yellow marks actions, selected controls and live editing or result information; it is not restricted to buttons.
- The Docs Structure Rule. Sticky 56px header with a thin rule, medium-weight headings, thin dividers instead of filled cards, inset "example boxes" for the camera stage and demo, tinted callouts for notes, underline tabs. The landing borrows this visual language but stays a product page: 72rem container, full-width ruled sections, ruled three-column steps/features, no docs sidebars or table of contents.
- The Mat Before Lift Rule. Use tonal zones and rules for interface depth; reserve the physical-card shadow for the illustrative object.
- The Continuous Preview Rule. Switching panels changes the settings view without unmounting either the camera stage or preview iframe.
Don't:
- Don't turn the illustrative card's soft shadow into app panel elevation.
- Don't replace the app's labelled native controls with decorative display treatments.
- Don't hide the landing launch action with secondary mobile navigation.
- Don't turn illustration microtype into a reusable body-text size.
Do:
- Do retain near-black tonal zones, thin `line` boundaries and stronger `control` input edges.
- Do compose shared primitives from src/styles/theme.css before adding one-off utilities.
- Do keep camera and iframe mounted while settings panels switch.
- Do keep detail-size overrides inline with their checkbox and retain accessible labels.
- Do preserve visible keyboard focus, SVG controls and reduced-motion fallbacks.
Map: src/styles/theme.css
Map: src/landing/landing.css
Map: src/app/app.css
Map: src/overlay/overlay.css
Map: src/landing/Landing.tsx
Map: src/app/App.tsx
Map: src/landing/main.tsx
Map: index.html
Map: app.html
Map: src/fonts.css
Map: assets/fonts/allo-variable.woff2
Map: brand/BRAND.md
Full: .impeccable/design-full.md (predates the Tailwind/Kobalte restyle; tokens there are superseded by this file)
