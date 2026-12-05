# Walls and floor plans

With interior walls you can lay out a whole floor, not just one room: the
room is the floor's outline, and the walls divide it into rooms. Then you
furnish, light and paint them as usual.

## How to work

1. In **The room**, set the **width** and **depth** of the floor's outline,
   and the **height** of its ceilings.
2. Switch to the **Plan** view (7) and pick the **Draw walls** tool (D).
3. Draw the walls by dragging over the floor, from one end to the other.
4. Correct the sizes as you get them: type how big each room is and the wall
   moves; the walls that meet it follow.
5. Add the doors and paint each side.

The sizes don't have to be exact at first: everything adjusts later without
taking anything apart.

## Adding walls

**From the catalog:** at the top of the **Catalog**, choose **Building**.
There are two walls, **side to side** and **back to front**. Click one and
it crosses the whole room through the middle; drag it into the 3D view and
it goes through where you drop it.

![Walls in the building catalog](/screenshots/en/walls-catalog.png)

**By drawing:** with the **Draw walls** tool (D), drag over the floor from
where the wall starts to where it ends. It runs the way you dragged further.
Its ends snap to the room's walls, to other walls' lines and ends, or else
to a 10 cm grid (hold **Alt** to draw freely). While you draw, its length
and the space on each side show. A wall that ends on another reaches its far
face, so the corner is filled.

![Walls drawn in the plan](/screenshots/en/walls-plan.png)

With **Draw walls** picked, a click picks nothing: to pick and move, go back
to **Move** (W).

## Moving and measuring

Click a wall to pick it and **drag** it over the floor. While you move it,
lines show the space on each side, to the nearest parallel wall or the
room's.

**Joined walls go along.** If a wall ends on another, moving the second
lengthens or shortens the first so they stay joined. And if you resize the
room, the walls that reach its edges follow them.

## Properties

![A wall's properties](/screenshots/en/wall-inspector.png)

- **Size:** length and thickness (10 cm to start, from 5 to 50 cm).
- **Position:** its **direction** (side to side or back to front) and where
  it is.
- **Space either side:** how big the room on each side is, at the middle of
  the wall. **Type the size** and the wall moves; the walls joined to it
  follow. That's how a room is sized.
- **Doors:** **Add door** puts a 0.8 × 2 m one in the longest stretch. Each
  is placed by the distance **from the start** of the wall (its left or back
  end) to the door's side, with its width and height. A door as tall as the
  room is an open gap.
- **Finish:** each face of the wall can have its own colour or material;
  otherwise it's like the room's walls.

**⌘D** copies the wall a metre further on, and **Delete** removes it.

## Painting the walls

In **The room**, the **Walls** section has **All** and each of the room's
four walls. **All** changes those without a finish of their own; one of them
changes only that wall, e.g. an accent wall. Walls with their own finish
have a dot, and **Like the other walls** sets them back.

The faces of interior walls are painted in their **Finish**, the same way.

## The light

Walls stop light: what's on the other side is in shadow, and bounced light
doesn't cross from one room to the next. Through a door, it does. Each
wall's finish changes how much light it reflects, in the calculation and
the picture.

In the picture, only the eight brightest lights cast shadows: on a floor
with many, some may show through walls. The **Analysis** has no such limit.

With walls, the calculation takes longer: a few seconds on an 80 m² floor.
