---
name: ManaCast
description: The Tabletop — matte teal fields, ink workspaces and yellow actions.
colors:
  landing-teal: "#087f83"
  landing-ink: "#082c38"
  bg: "#08232c"
  surface: "#10333c"
  surface-input: "#082630"
  border: "#365d65"
  border-control: "#76969b"
  fg: "#f4f8ec"
  muted: "#b3ccca"
  accent: "#ffd45c"
  focus: "#8ae6da"
typography:
  display:
    fontFamily: '"Bricolage Grotesque", sans-serif'
    fontSize: "clamp(3.25rem, 6.8vw, 6rem)"
    fontWeight: 700
    lineHeight: 0.99
    letterSpacing: "-0.04em"
  headline:
    fontFamily: '"Bricolage Grotesque", sans-serif'
    fontSize: "clamp(2.25rem, 4vw, 3.75rem)"
    fontWeight: 700
    lineHeight: 1.08
    letterSpacing: "-0.035em"
  title:
    fontFamily: '"Bricolage Grotesque", sans-serif'
    fontSize: "1.4rem"
    fontWeight: 700
    lineHeight: 1.25
  app-title:
    fontFamily: '"Segoe UI", system-ui, -apple-system, sans-serif'
    fontSize: "1.5rem"
    fontWeight: 650
    lineHeight: 1.35
    letterSpacing: "-0.025em"
  body:
    fontFamily: '"Segoe UI", system-ui, -apple-system, sans-serif'
    fontSize: "1rem"
    lineHeight: 1.6
  app-section:
    fontFamily: '"Segoe UI", system-ui, -apple-system, sans-serif'
    fontSize: "1rem"
    fontWeight: 700
    lineHeight: 1.35
  label:
    fontFamily: '"Segoe UI", system-ui, -apple-system, sans-serif'
    fontSize: "0.8rem"
    lineHeight: 1.35
  check-label:
    fontFamily: '"Segoe UI", system-ui, -apple-system, sans-serif'
    fontSize: "0.85rem"
    lineHeight: 1.35
rounded:
  check: "0.25rem"
  compact: "0.35rem"
  landing-control: "0.4rem"
  field: "0.45rem"
  preview: "0.6rem"
  panel: "0.75rem"
spacing:
  tight: "0.4rem"
  small: "0.5rem"
  related: "0.75rem"
  standard: "1rem"
  panel: "1.25rem"
  section: "1.5rem"
  wide: "2rem"
  generous: "3rem"
components:
  button-primary:
    backgroundColor: "{colors.accent}"
    textColor: "#171109"
    rounded: "{rounded.field}"
    padding: "0.55rem 0.95rem"
  button-primary-hover:
    backgroundColor: "#ffe18a"
  button-secondary:
    backgroundColor: "#1a414a"
    textColor: "{colors.fg}"
    rounded: "{rounded.field}"
    padding: "0.55rem 0.95rem"
  button-secondary-hover:
    backgroundColor: "#23535b"
  landing-launch:
    backgroundColor: "{colors.accent}"
    textColor: "{colors.landing-ink}"
    rounded: "{rounded.landing-control}"
    padding: "0.8rem 1.25rem"
  field:
    backgroundColor: "{colors.surface-input}"
    textColor: "{colors.fg}"
    rounded: "{rounded.field}"
    padding: "0.55rem 0.7rem"
  tab-selected:
    backgroundColor: "#1b4951"
    textColor: "{colors.fg}"
    rounded: "{rounded.landing-control}"
    padding: "0.65rem 0.3rem"
  resolution-tag:
    textColor: "{colors.muted}"
    rounded: "{rounded.compact}"
    padding: "0.3rem 0.55rem"
  controls-panel:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.fg}"
    rounded: "{rounded.panel}"
  checkbox-checked:
    backgroundColor: "{colors.accent}"
    textColor: "#16120a"
    rounded: "{rounded.check}"
    size: "1.1rem"
---

# Design System: ManaCast

<!-- impeccable:design-map -->
Name: ManaCast
Colors: primary: landing-teal #087f83; secondary: focus #8ae6da; neutral: landing-ink #082c38; primary: accent #ffd45c; neutral: bg #08232c; neutral: surface #10333c; neutral: surface-input #082630 (+4 more in the sidecar)
Fonts: Bricolage Grotesque (display, headline, title); Segoe UI (app-title, body, app-section, label, check-label)
Spacing: tight 0.4rem, small 0.5rem, related 0.75rem, standard 1rem, panel 1.25rem, section 1.5rem, wide 2rem, generous 3rem
Radius: check 0.25rem, compact 0.35rem, landing-control 0.4rem, field 0.45rem, preview 0.6rem, panel 0.75rem
North Star: "The Tabletop"
Brand: The "Card & Cast" mark places a tilted yellow card carrying a `((•))` signal over an ivory outlined card on an ink tile, showing the physical card becoming its on-stream copy. It appears beside the wordmark and as the browser favicon. Construction, usage, design principles and the core flow are in brand/BRAND.md.
Rules:
- The Yellow Has Work Rule. Yellow marks actions, selected controls and live editing or result information; it is not restricted to buttons.
- The Two Registers Rule. Keep Bricolage's expressive landing headings distinct from the app's compact system UI hierarchy.
- The Mat Before Lift Rule. Use tonal zones and rules for interface depth; reserve the physical-card shadow for the illustrative object.
- The Continuous Preview Rule. Switching panels changes the settings view without unmounting either the camera stage or preview iframe.
Don't:
- Don't turn the illustrative card's soft shadow into app panel elevation.
- Don't replace the app's labelled native controls with decorative display treatments.
- Don't hide the landing launch action with secondary mobile navigation.
- Don't turn illustration microtype into a reusable body-text size.
Do:
- Do retain matte tonal zones, thin boundaries and stronger input edges.
- Do use the expressive landing and restrained app type registers for their established roles.
- Do keep camera and iframe mounted while settings panels switch.
- Do keep detail-size overrides inline with their checkbox and retain accessible labels.
- Do preserve visible keyboard focus, SVG controls and reduced-motion fallbacks.
Map: src/landing/landing.css
Map: src/app/app.css
Map: src/landing/Landing.tsx
Map: src/app/App.tsx
Map: src/landing/main.tsx
Map: index.html
Map: app.html
Map: assets/fonts/bricolage-grotesque-latin.woff2
Map: brand/BRAND.md
Full: .impeccable/design-full.md (read a section when you need its detail)
