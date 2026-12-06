# 0088. Windows in interior walls

- **Status:** Accepted
- **Date:** 2026-12-05

## Context

On the owner's ground floor, the kitchen and the offices have windows onto
the patio. With the patio modelled inside the floor's room (ADR 0089), those
are windows in interior walls, which so far had only doorways (ADR 0085).

## Decision

**A wall's windows** (`Wall.windows`, `WallWindow`): an opening through the
wall's thickness over a sill, with wall below and above it. Each has its
offset along the wall from its centre, as a door has, its width, its sill
and height, and its glazing: clear, tinted, frosted or none. A solid one
would just be wall, so `opaque` isn't offered (`WALL_WINDOW_GLAZINGS`).

- `constrainWallWindows` keeps each inside its wall and under the ceiling,
  as `constrainDoors` does for doors. Windows stay put in the room as joined
  walls move their wall's ends, as doors do.
- **One cut for every opening.** `wallBoxes` now splits the wall along its
  length at every opening's sides; along each stretch, the heights no
  opening takes are boxes, and neighbouring stretches with the same heights
  are one box. A door leaves a lintel, a window a piece below and one above,
  and openings that overlap make the opening they make together. A wall
  without openings is still one box, and a doorway still three. The picture,
  the calculation's blockers and its patches all use these boxes, as
  before. `doors.ts` became `openings.ts`.
- **The glass is the picture's only.** The calculation takes an interior
  window as open: light and daylight pass through it whole. Applying the
  glass's transmittance would mean blockers that let part of the light
  through, in the occlusion test every ray makes. Clear glass lets 0.8
  through, so light through an interior window is overestimated by up to a
  quarter. A frosted window doesn't scatter in the calculation either.
- **In the picture,** each glazed window has a pane in the middle of the
  wall's thickness, in the room's windows' look (`GLASS_LOOK`, `pane`). An
  open one has none.
- **Editing,** in the wall inspector, beside the doors, in a new
  `lxs-wall-openings` element that holds both: placed from the wall's start,
  sized, with a sill, the glass chosen by chips. A new opening goes in the
  middle of the longest stretch no opening takes (`freeOffset`), which
  replaces the doors' own rule.
- **Scene files, version 7.** Version 6 walls open with no windows.

## Options considered

- **One list of openings per wall, doors being windows with no sill.** Fewer
  types, but doors and windows are added, named and listed apart, as the
  owner thinks of them. Both become spans for the cut, the only place where
  they're alike.
- **Glass transmittance in the calculation.** More exact, at the cost of
  partial blockers in the hottest loop. Worth it if interior glass turns
  out to matter.

## Consequences

- `wallBoxes` returns its boxes in a different order (along the wall), and
  overlapping doors now leave a lintel only where neither reaches the
  ceiling. Tests that listed boxes changed.
- Seen from straight above, the piece over a window hides it, as with doors.
- Older versions of the app refuse version 7 files.
