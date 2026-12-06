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
- **Windows:** **Add window** puts a 1.2 × 1 m one over a 1 m sill, e.g.
  from the kitchen onto the patio. It's placed as a door is, with its sill,
  height and glass (clear, tinted, frosted or none). In the calculation the
  light passes whole: the glass is the picture's only.
- **Finish:** each face of the wall can have its own colour or material;
  otherwise it's like the room's walls.

**⌘D** copies the wall a metre further on, and **Delete** removes it.

## Doors in the room's walls

The room's four walls are the floor's outside walls. In **Building**, besides
the windows, there are **Door**, **Glass door** and **Garage door**: openings
that reach the floor. Any window brought down to the floor becomes a door.
In **Glass**, **Solid leaf** is a closed door (to the light, it's wall) and
**None (open)** leaves it open: daylight comes in and the room's light
leaves.

## Zones and patios

A **zone** is a named part of the floor plan: the kitchen, the living room,
the patio. In **Building**, drag **Zone** or **Patio** onto the floor: it
fills the space between the walls around that point. In its properties:

- **Name**, **Size** and **Position**. If walls move, **Fit between the
  walls** fits it again around its centre.
- **Ceiling:** **Under the ceiling**, or **Open to the sky**, as a patio: it
  has no roof, the sky and the sun come in, and the lamps' light leaves.
- **Finish:** its **Floor** (e.g. tiles in the kitchen) and its **Outer
  walls**, the room's walls along it (e.g. brick round the patio).

Zones are selected in **Scene**: a click on the floor still clears the
selection.

## Stairs

**Straight stair**, in **Building**, adds a solid stair up to the ceiling.
In its properties you choose which way it rises, its width, run and height;
the steps work themselves out, about 17 cm each, and it shows how many and
their size. Drag it over the floor to move it; it casts shadows in the
picture and the calculation.

## Painting the walls

In **The room**, the **Walls** section has **All** and each of the room's
four walls. **All** changes those without a finish of their own; one of them
changes only that wall, e.g. an accent wall. Walls with their own finish
have a dot, and **Like the other walls** sets them back.

The faces of interior walls are painted in their **Finish**, the same way.

## The light

In the picture, corners, steps and where furniture meets the floor darken a
little, as they do in real life (ambient occlusion), and what faces up gets
more bounced light than what faces down: that's what makes steps read.

Walls stop light: what's on the other side is in shadow, and bounced light
doesn't cross from one room to the next. Through a door, it does. Each
wall's finish changes how much light it reflects, in the calculation and
the picture.

In the picture, only the eight brightest lights cast shadows: on a floor
with many, some may show through walls. The **Analysis** has no such limit.

With walls, the calculation takes longer: a few seconds on an 80 m² floor.
On a whole house, bounced light can take minutes; with **Bounced light** off
in **Analysis**, the calculation is almost instant.
