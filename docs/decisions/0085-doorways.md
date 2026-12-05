# 0085. Doorways: openings in interior walls

- **Status:** Accepted
- **Date:** 2026-12-05

## Context

With interior walls (ADRs 0083, 0084) a floor divides into rooms, but they're
closed boxes: no way between them, and no light either. A house needs
doorways, placed where the plan has them and moved as measurements change.

## Decision

**A door belongs to its wall** (`Wall.doors`), not a scene item of its own:
moving or copying a wall takes its doors along, and a door can't end up
outside a wall. Each door is:

- **`offset`**: its centre along the wall, from the wall's centre.
- **`width`** and **`height`**: from the floor up. A usual one is 0.8 × 2 m.

**A doorway, not a door leaf.** It's an opening through the wall's
thickness, with the wall above it as a lintel. A door as tall as the room
has no lintel: it's a gap. No leaf is drawn or blocks light: for laying out
a floor and lighting it, doors stand open. A leaf, open or shut, can come
later.

**Where it can be.** `constrainDoors` keeps each door within its wall's
length, from 30 cm wide to the whole wall, and from 50 cm high to the room's
height, on every edit. Doors may overlap; together they make one wider
opening.

**When the wall changes**:
- Moved, or lengthened by typing, the wall keeps its doors where they are on
  it (the offset from its centre doesn't change).
- When a joined end follows another wall, or the room's walls as the room is
  resized (ADR 0084), the doors stay where they are in the room. The wall
  grows or shrinks around them, as building work would.

**One shape for the picture and the calculation.** `wallBoxes` turns a wall
into the boxes it's made of: the stretches between doorways from the floor
to the ceiling, and a lintel over each doorway. The picture draws each box.
The calculation blocks light with each, and cuts patches at each one's
faces, so light passes through a doorway and only there. A plan thumbnail
draws the stretches, so doorways show as gaps.

**Editing**: in the wall inspector, a Doors section lists each door. It's
placed by the distance from the wall's start (its left or back end) to the
door's near side, as a plan measures it, with its width and height; each
can be removed. Add door puts a usual door in the middle of the wall's
longest solid stretch.

**Scene files, version 4.** Walls gained `doors`. A version 3 wall opens
without doors.

## Options considered

- **Doors as scene items attached to a wall**, as windows are to the room's
  surfaces. Selectable and draggable in the view, but they'd need to find
  their wall again after every wall edit, and the scene would carry
  references between items. Doors inside their wall need neither.
- **Doors in the room's outer walls.** A front door leads outside, which
  the room doesn't model. A window to the floor covers the light it lets
  in.

## Consequences

- Each doorway adds boxes and cut lines to the calculation, so a little more
  work.
- Doors are edited in the inspector only, not dragged in the view.
- No door leaves: a closed door's effect on light isn't shown.
