# Product

<!-- impeccable:product-schema 1 -->

> Interview substitution: the owner asked for a one-pass build with no questions, so every
> fact below is taken from their written brief (2026-11-04) rather than a live interview.

## Platform

web

## Stack

Delegated: static, no-build ES modules served from the portfolio's Apache host
(`/projects/orbitarium`), matching the sibling Earth project. WebGL2 for the sky, Aladin Lite
v3 (CDN, pinned) for progressive survey imagery, Astronomy Engine (vendored, MIT) for
ephemerides. No backend, no keys, no accounts.

## Users

Portfolio visitors and curious skywatchers (starting with the Austin / Leander area) who want
to step outside into a dark-sky observatory: look up, find a target, keep looking closer, and
travel in time to see an event.

## Product Purpose

An interactive observatory. Success is the loop "look up, find something, zoom in, change the
date, discover an event" working with authentic catalogs and imagery, with its limits shown
honestly. Not a space-weather dashboard, not an encyclopedia.

## Positioning

Planetarium fundamentals (location, time, constellations, telescope view) joined to real
multi-wavelength sky surveys, with every image labelled by source, wavelength, and epoch, and
a zoom that stops at the true resolution instead of inventing detail.

## Capabilities and Constraints

- Sky from a selectable location and time; drag/pinch/scroll navigation; search; target lock.
- Telescope mode: FOV, magnification, reticle, simulated seeing (labelled as simulation).
- Time travel recalculates the sky; curated event catalog with source links; local visibility
  computed per location, never inferred from a global date.
- Must degrade: catalog-only sky when survey servers are unreachable; offline states.
- No sound by default (optional only if meaningful), no fake telemetry, no invented detail.

## Evidence on Hand

Real data only: XHIP star catalog (via d3-celestial), IAU constellation lines, Messier/SAC deep
sky, NASA SVS LRO Moon map, NASA GSFC eclipse tables, IMO meteor calendar, HiPS surveys from
CDS / ESA ESASky. No testimonials or usage claims exist; none may be invented.

## Product Principles

1. The sky is the interface; controls are instruments that recede.
2. Never imply resolution or certainty the data does not have.
3. Every pixel of imagery says where it came from.
4. Time is a first-class control: changing it must change the sky.
5. Works on a phone at the telescope as well as on a desktop.

## Accessibility & Inclusion

Keyboard navigation for every control, visible focus, readable contrast over the sky,
`prefers-reduced-motion` respected, touch gestures with button equivalents.
