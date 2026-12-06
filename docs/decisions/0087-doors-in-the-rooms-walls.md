# 0087. Doors in the room's own walls: openings from the floor, open or solid

- **Status:** Accepted
- **Date:** 2026-12-05

## Context

Doorways go only in interior walls (ADR 0085). The room's own four walls,
which on a floor plan are the house's outside walls, take windows only
(ADR 0078). So a front door, a balcony door or a garage door can't be
placed. The owner hit this laying out their ground floor, which has an
entrance and a garage on the street.

A door in an outside wall differs from a doorway between rooms: what's
beyond it isn't modelled. Light reaching an open door leaves, and daylight
comes in through it, as through a window. A closed solid door lets nothing
through and reflects like the wall around it.

## Decision

**A door is a window from the floor up.** The room's walls already have
openings that are placed, slid, sized, picked, saved and lit (ADR 0078–0082).
A door reuses all of it; there's no new kind of item.

- `constrainWindow` keeps the 5 cm margin on every edge but a wall's bottom
  one, so an opening can reach the floor. `isDoor` says whether one does,
  and the UI then calls it a door: its name ("Door 1"), its icon and the
  inspector's heading.
- **Two more glazings.** `none` is an open opening: it lets everything
  through (transmittance 1). `opaque` is a solid leaf: it lets nothing
  through. `letsLightThrough` tells them apart.
- **Three more presets**, from the floor: a door (0.9 × 2.05 m, solid), a
  glass door (1.6 × 2.1 m, clear) and a garage door (2.5 × 2.2 m, solid).
- **In the calculation, a solid leaf is wall.** `daylightSources` leaves it
  out, so it's no source of daylight, doesn't let light out, and the wall
  patches over it keep the wall's reflectance. Its own colour is the
  picture's only.
- **In the picture,** a solid leaf is a box in the frame, in a wood colour.
  A door has no bar across the floor. The wall's hole for it reaches the
  wall's bottom edge, so it's a notch cut into the wall's outline (a hole
  touching the edge doesn't triangulate). Overlapping doors make one notch.
  A leaf has nothing to cover, so the inspector hides the covering.
- **Scene files, version 6.** Nothing changes in a version 5 file; the
  version tells older readers they can't read the new glazings.

## Options considered

- **A separate door item on the room's walls.** Clearer in the model, but it
  would repeat the window's placement, editing, picking, saving, daylight
  and picture, for something that only differs in where its bottom edge is.
- **Doorways as in interior walls, cut through the room's walls.** The
  room's walls have no thickness and nothing beyond them, so there's no
  through-the-wall box to cut. A window is already the hole in them.
- **A colour for the solid leaf in the calculation.** More exact, but a
  closed door is a small share of a wall, and a light-coloured one reflects
  much as the wall does.

## Consequences

- An opening dragged down to the floor becomes a door, and dragged up, a
  window again. That's the intended reading: it's the same thing.
- Older versions of the app refuse version 6 files, as designed (ADR 0051).
- An opaque skylight is possible, and is wall. Harmless.
- The leaf's colour is fixed for now.
