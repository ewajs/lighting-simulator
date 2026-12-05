# 0086. A finish per wall, and per face of an interior wall

- **Status:** Accepted
- **Date:** 2026-12-05

## Context

The room had one finish for all its walls. A house isn't painted like that:
an accent wall in the living room, the kitchen side of a partition tiled,
the bedroom side painted. The owner wants to try paints and materials on
their floor plan, and the light depends on them: a dark wall reflects less.

## Decision

**Walls finished unlike the rest are named; the others take the room's
walls' finish.**

- **The room's own walls**: `Room.wallFinishes`, an optional map from
  `'wall-x-'`, `'wall-x+'`, `'wall-z-'` or `'wall-z+'` (as windows and the
  calculation name them) to a `Surface`.
- **An interior wall's two long faces**: `Wall.finishes`, an optional map from
  `'before'` (facing −x or −z) and `'after'` (facing +x or +z) to a
  `Surface`. Its ends and top take the room's walls' finish: they're narrow,
  and belong to no room in particular.

A surface finished on its own is a whole `Surface`: colour, reflectance and
texture. Changing one starts from how it looks now (`setRoomWallFinish`,
`setWallFaceFinish`); `null` sets it back to the rest. So changing the
room's walls changes every wall not finished on its own, and an accent wall
stays. `roomWallSurface` and `wallFaceSurface` say how a wall or face is
finished, for everything that reads it.

**In the calculation**, each of the room's walls has its own reflectance in
the bounced-light patches. An interior wall's box carries its two faces'
(`Blocker.sides`), so each face's patches reflect as that face is finished.

**In the picture**, each of the room's walls has its own material, and each
interior wall has one per face and one for the rest, with its own texture.
The viewport keeps each surface's texture while a new one loads, as before,
keyed by surface rather than by floor, walls and ceiling. A scene is still
loading until every texture it shows is ready.

**Editing.**
- The room inspector's Walls section has chips to pick All or one of the
  four walls. A wall finished on its own is marked with a dot, and can be
  set back with "Like the other walls".
- The wall inspector gains a Finish section with a chip per face (behind and
  in front, or left and right) and "Like the room's walls" to set it back.
- Both use one editor, `lxs-surface-editor`, extracted from the room
  inspector: colour, reflectance, presets and the host's materials. This is
  its third use, after the floor and ceiling.

**Scene files, version 5.** Nothing to upgrade: a version 4 scene has every
wall finished alike, which is what no finishes of their own say. The version
goes up so an older Lux Studio says it's newer rather than drop the finishes
silently.

## Options considered

- **A finish per room, for every wall facing into it.** Closer to how one
  thinks ("paint the kitchen"), but the scene has no rooms, only walls; a
  room would have to be found from the walls around it. Per face is the
  building block a per-room tool could use later.
- **Splitting the room's own walls where interior walls meet them**, so the
  back wall can be one colour in the kitchen and another in the living
  room. Needed for a house, but a change to how the room's shell is made;
  for now, a room's own wall is one finish end to end.

## Consequences

- A room's own wall spans every room along it: it can't yet change colour
  where an interior wall meets it.
- The room inspector and the wall inspector share the surface editor.
- `SurfaceTextureLookup` now takes the face and its surface; `RoomFace`
  names the shell's six faces.
