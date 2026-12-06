# 0089. Zones: named parts of the floor plan, with their own floor, and patios open to the sky

- **Status:** Accepted
- **Date:** 2026-12-05

## Context

The owner's ground floor has a patio: a space with walls round it and no
roof, which other rooms look onto. The floor is one room (ADR 0083), with
one floor finish and one ceiling, so the patio can't be told apart from the
kitchen next to it: it has a ceiling, a wood floor, and no daylight but
through windows. A room's own walls are also one finish end to end (ADR
0086), so the patio's brick can't be shown either. The owner approved a new
kind of scene item for this.

## Decision

**A zone** (`Zone`, `Scene.zones`, `ItemKind` `'zone'`): a named rectangle
of the floor plan, such as a kitchen or a patio.

- `name`, empty for a numbered default ("Zone 2").
- `position` (its centre on the floor), `width` along x and `depth` along
  z, kept inside the room (`constrainZone`).
- `open`: no ceiling over it, open to the sky.
- `floor`: its own floor finish. Not set, the room's.
- `walls`: the finish of the room's own walls along it, where its sides are
  against them (`zoneRoomWalls`). Not set, as they are. Interior walls'
  faces keep their own finishes (ADR 0086).

Later zones lie over earlier ones where they overlap.

**Fitted between the walls.** `fitZone` gives the rectangle round a floor
point out to the nearest wall each way: an interior wall's face, or the
room's own wall. A zone is added fitted round where its card is dropped,
or round the room's centre; the inspector's *Fit between the walls* fits it
again round its centre after walls move. When the room is resized, a side
against one of its walls stays against it (`fitZonesToRoom`), as walls do
(ADR 0084).

**Open to the sky is an opening in the ceiling.** `zoneOpenings` gives each
open zone as a ceiling window with no glass (ADR 0087). The calculation's
daylight sources and the picture's daylight lights take them with the
windows: the sky and the sun come in, the room's light leaves, and ceiling
points over it aren't measured, as on a skylight's glass (ADR 0080).

**Zones in the bounced light.** Patches are cut at zones' edges, as at
walls' faces (ADR 0083). A floor patch in a zone with its own floor, or a
wall patch along a zone with its own walls, takes that finish's reflectance
(`zoneSurfaceAt`). The cache's geometry key includes the zones' edges.

**In the picture,** RoomMeshes now builds each face from rectangles: it
splits the face at every hole's and zone's edge, leaves out those in a hole,
and draws the rest with one material per part (the face's own, or a
zone's). This replaces cutting holes in a shape, so a hole may reach the
face's edge, as a door or a patio in a corner does (replacing ADR 0087's
notches). Zones aren't picked in the 3D view, so a click on the floor still
clears the selection; they're selected from the Scene panel, and a selected
zone has a flat outline and the move arrows.

**Editing,** in a zone inspector: name, size, place, *Fit between the
walls*, a ceiling or open to the sky, and the finish of its floor or its
outer walls. The catalog's Building section has a Zone and a Patio card.

**Scene files, version 8.** Version 7 scenes open with no zones.

## Options considered

- **Rooms detected from the walls.** No rectangles to keep up to date, but
  finding closed rooms from walls with gaps and doors is guesswork, and a
  patio's sky would depend on it. Fitting a rectangle once, on request, is
  predictable.
- **Zones in the room inspector, not scene items.** Less wiring, but zones
  couldn't be selected, dropped where they go, duplicated or deleted as
  everything else is.
- **A separate patio item, a hole in the ceiling.** It would cover the
  patio but not the floor finishes the other rooms need.
- **Zones on the walls' faces too.** Painting "the kitchen's walls" would
  reach the interior walls' faces facing into it. A face often spans two
  zones, so it'd have to be cut; faces keep their own finishes for now.

## Consequences

- `RoomMeshes.update` takes the openings (windows and zone openings) and
  the zones; its texture lookup takes a key string.
- `indirectLight` takes the zones; `bounceGeometryKey` takes their cuts.
- Every place that builds a `Scene` needs `zones: []`.
- Zones are rectangles: an L-shaped room is two zones.
- The stats are still for the whole floor, not per zone.
- Older versions of the app refuse version 8 files.
