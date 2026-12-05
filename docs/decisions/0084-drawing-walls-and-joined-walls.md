# 0084. Drawing walls, and walls that stay joined

- **Status:** Accepted
- **Date:** 2026-12-05

## Context

Interior walls (ADR 0083) can be added across the room and then moved and
sized one at a time. Laying out a floor that way is slow, and it breaks as
soon as a measurement changes: move one wall and every wall that ended on it
is left short or poking through. The owner's measurements are rough for now
and will be corrected as they come, so the layout has to stay together as
walls move, and a room's size has to be something you type.

## Decision

**A third edit tool, Draw walls** (`HandleMode` `'draw'`, key `D`, beside
Move `W` and Aim `E`). With it, a drag over the floor draws a wall from
where it's pressed to where it's released (`WallDraw`):

- It runs along whichever axis the two points are further apart on, on the
  first point's line.
- Each end snaps, coordinate by coordinate, to the room's walls and to other
  walls' centre lines and ends within the usual 8 px; otherwise to the 10 cm
  grid. Alt draws freely, as it moves freely.
- An end on another wall's centre line reaches on to that wall's far face,
  so a corner has no notch.
- The wall appears once it's 10 cm long and follows the pointer; the whole
  drag is one undo step (the add and its updates share a merge key). It's
  reported as moved, so the host selects it.
- A press up to 50 cm outside the room still starts a wall. Seen from
  above, the tops of the walls hide the floor's edge.
- In this tool, a press draws and a tap does nothing. Picking stays with
  Move.

**Joined walls follow** (`joinedEnds`, `followWall`). A wall is joined to
another when it's at right angles to it and one of its ends lies within the
other's thickness, beside its length: on its centre line or flush with its
far face, as drawing leaves them. When a wall moves across itself, the ends
joined to it move with it and their other ends stay put, so the walls
lengthen or shorten and stay joined. There's no stored topology: joints are
found from the geometry each time, so the scene stays plain data.

- A wall moving along itself takes nobody with it.
- Walls that move together in the same gesture (a group drag, the move
  arrows) don't follow each other (`together`, through
  `Simulator.updateWall` and `ItemRules.move`).
- When the room is resized, an end against one of the room's own walls
  stays against it (`fitWallsToRoom`), so a wall from wall to wall still
  spans the room.

**Spaces either side, typed** (`wallSides`). The wall inspector shows the
space from each face to the next parallel wall beside the wall's middle, or
to the room's wall: behind and in front for a wall side to side, left and
right for one back to front. Typing one moves the wall, and the walls joined
to it follow. The same numbers are the dimension lines while a wall is
dragged or drawn, with the drawn wall's length.

## Options considered

- **Walls joined through a stored graph of corners.** Exact, and how CAD
  tools do it, but the scene would carry topology to keep consistent
  through every edit, undo and file. Finding joints from the geometry works
  for walls at right angles and keeps the data plain.
- **Rooms as rectangles, walls derived from them.** Natural for sizing a
  room, but walls shared between rooms, and corridors, make the rules
  harder than joints between walls.
- **Typing on the dimension labels in the view.** The inspector's fields do
  the same with the existing number field. Labels you can type on can come
  later.

## Consequences

- `Simulator.addWall` takes options (`at`, any wall field) and a merge key;
  `updateWall` takes `together`. `ItemRules.move` gets the group moving.
- A wall moved past the far end of one joined to it flips that wall over,
  shortened to the minimum. Rare, and undo puts it back.
- Joints are checked against every other wall on each move: fine for the
  tens of walls in a house.
- Plain D no longer does nothing: it's the draw tool. ⌘D still duplicates.
