# 0090. Stairs: straight flights, solid underneath

- **Status:** Accepted
- **Date:** 2026-12-05

## Context

The owner's ground floor has two stairs: one inside, from the entrance hall
up to the next floor, and one in the patio, outside, up to the roof. They
take room, cast shadows and are part of how the floor looks. Furniture
can't stand in for them: a piece is one box to the calculation, and a
stair is a slope of steps. The owner chose straight flights only; an L is
two flights with a landing.

## Decision

**A stair** (`Stair`, `Scene.stairs`, `ItemKind` `'stair'`): a straight
flight of equal steps, solid underneath, rising from the floor.

- `position`, the centre of its footprint on the floor.
- `direction`, the way it rises: `x+`, `x-`, `z+` or `z-`. Its run is along
  that axis, its `width` across it.
- `length`, its run, and `height`, its rise to the top tread. A new stair
  goes up to the ceiling, with a run of comfortable treads.
- `finish`, optional: a light concrete or stone by default (`STAIR_FINISH`).

**Steps are computed, not stored.** `stairSteps` takes as many as keep each
riser near 17.5 cm (two at least), and the run is shared equally among
them. Changing the height or run changes the steps; the inspector shows how
many and their size.

**One box per step, from the floor** (`stairBoxes`): together they're the
solid stepped shape. The picture draws them, and the calculation blocks
light with them.

**In the calculation, a stair is built, as a wall is:** its steps cast
shadows whatever the furniture options say (`DirectLight.stairs`), and the
floor under it isn't measured. But its steps don't cut the bounced light's
patches, as walls do: each step's faces would cut lines across the whole
room. In bounced light it's a solid as furniture is, with the furniture
option, and otherwise hides nothing.

**Editing:** a *Straight stair* card in the Building section, clicked or
dropped on the floor; picked in the view and dragged over the floor; an
inspector for width, run, height, the way it rises, place and finish; a
Stairs group in the Scene panel.

**Scene files, version 9.** Version 8 scenes open with no stairs.

## Options considered

- **A stair as furniture from the catalog.** No new item kind, but the
  calculation would see one box, and the steps couldn't follow the room's
  height.
- **Open stairs (treads only).** Lighter-looking, and more boxes to the
  calculation. Solid is how both of the owner's stairs are built.
- **L and U shapes as one item.** More shapes to get right in the picture
  and the calculation; two flights do the same for now.

## Consequences

- A stair through the ceiling to the next floor stops at the ceiling: there
  is no stairwell. A zone can't open the ceiling to a dark floor above yet.
- Each step is a box: a 2.7 m stair adds 15 blockers to every shadow test.
- Older versions of the app refuse version 9 files.
