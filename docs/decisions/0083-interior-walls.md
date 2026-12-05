# 0083. Interior walls: straight partitions that divide the room

- **Status:** Accepted
- **Date:** 2026-12-05

## Context

The owner wants to lay out a floor of a house, not one room: rooms side by
side, adjusted as better measurements come in, then furnished and lit. The
scene is one rectangular box (`Room`), and about thirty files assume that
shape: the calculation, dragging, snapping, measuring and windows.

This is the first step of the floor-plan builder (B1–B4 in the roadmap),
built on the `house` branch so the owner can decide later whether it joins
Lux Studio.

## Decision

**The room stays one box: the floor's outer outline. Interior walls divide
it.** An interior wall is a scene item beside luminaires, furniture and
windows (`Scene.walls`, `ItemKind` `'wall'`). So selecting, removing,
duplicating, undo and saving come through the same paths (ADR 0048).

**A wall is a straight box at right angles to the room**, from the floor to
the ceiling:

- **`axis`**: `x` (it runs side to side, along the room's width) or `z`
  (back to front).
- **`position`**: the centre of its footprint, on the floor.
- **`length`**: end to end, along its axis.
- **`thickness`**: across it. New walls are 10 cm, a typical partition.

Only right angles: most houses have no others, and it keeps every rule
simple, here and in the plan editor that follows (B2), where walls joined to
a moved wall follow it. Angled walls can come later as their own decision.

**Where it can be.** `constrainWall` keeps a wall's thickness from 5 to
50 cm, its length from 10 cm up to the room's extent along it, and its
whole footprint inside the room. It runs on every edit and when the room
resizes. Walls may overlap each other and furniture, as furniture already
may.

**Adding.** From the catalog's building section (renamed from Windows: it
holds walls and windows now), as "a wall side to side" or "back to front".
A new wall spans the whole room, through the centre or the point it's
dropped at: the room split in two, which is how a floor plan starts.

**Moving.** A wall slides over the floor both ways, dragged or with the move
arrows, on the plane at the height it was grabbed. The inspector sets which
way it runs, its length, thickness and place. While it's dragged, dimension
lines show the space either side: from each face to the nearest parallel
wall beside its middle, or to the room's wall.

**In the calculation**, a wall is always there, whatever the options: it's
part of the room, not furniture.

- Its box blocks direct light and daylight (`wallBlockers`, among
  `DirectLight.blockers`), and hides and reflects bounced light, with the
  room walls' reflectance.
- **No patch reaches across a wall.** A patch that did would average the
  light on both sides and send it back into both, so a lit room would leak
  light into a dark one. Every rectangle split into patches (floor, ceiling,
  walls, and the faces of boxes square with the room) is cut at each wall's
  faces and ends (`PatchCuts`), then divided evenly between cuts as before.
  Without walls the patches are exactly what they were.
- Patches left inside a wall, the floor under it or the room wall it abuts,
  are dropped, and grid points inside a wall are covered (ADR 0074).

A test checks that a room split by a wall keeps every lux, direct and
bounced, on the lit side; it fails without the cuts.

**In the picture**, a wall is a box finished as the room's walls are, their
colour or texture, solid from every side: it casts shadows and hides what's
behind it. It shows in clay in the illuminance view, without false colour.

**Scene files, version 3.** Scenes gained `walls`. A version 2 file, share
link or autosave opens as a scene without walls.

## Options considered

- **Polygon rooms, several rooms per scene.** The proper model for a house,
  but it rewrites the room's geometry everywhere, the calculation and its
  Radiance references included: a milestone larger than M6. Walls inside
  one box give most of the value for a fraction of the work, and don't
  close that door.
- **A wall as a kind of furniture.** Furniture already drags, measures and
  blocks light. But a wall spans floor to ceiling, takes the room walls'
  finish, never turns freely, and is always in the calculation; it would
  have special cases throughout. A kind of its own keeps both simple.
- **Walls at any angle.** Rarely needed, and it would make cutting patches
  and joining walls much harder.

## Consequences

- Every place that builds a `Scene` literal needs `walls: []`.
- `itemCentre` takes the room, to know a wall's height.
- The figures (average, minimum, uniformity) are for the whole floor, not
  per room.
- Windows and wall-mounted luminaires and pictures go only in the room's
  four outer walls.
- In the picture, only the brightest eight lights cast shadows
  (`SHADOW_BUDGET`): in a house with more, the rest light through walls. The
  picture's bounced light is still the room-wide estimate. The calculation
  has neither problem.
- **The calculation is slower with walls.** Their faces are patches too, and
  every pair of patches is checked against them. On a 10 × 8 m floor with
  five luminaires (`npm run bench -w packages/core`, M-series Mac): from
  scratch 10.0 s with four walls against 2.6 s without; a change to the
  light alone, with the room cached, 0.80 s against 0.32 s. It runs in the
  worker, so the page stays responsive, but moving a wall with automatic
  calculation on recomputes the room each time. Worth optimising if it gets
  in the way; not before measuring where the time goes.
- No Radiance reference has interior walls yet.
