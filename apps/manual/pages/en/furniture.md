# Furniture

Furniture gives the room scale and shows how light falls on things: a table
under a pendant, a picture under a spot. It gives no light.

## Adding furniture

At the top of the **Catalog**, switch from **Luminaires** to **Furniture**.
The pieces are grouped by room: living room, dining, office, bedroom,
kitchen (counter, wall cabinet, fridge, cooker), bathroom (toilet, vanity,
bathtub), display and decor (with a rug), and garage (a car).

![The furniture catalog](/screenshots/en/furniture-catalog.png)

As with luminaires:
- **click** a piece, and it appears in the middle of the room or, if
  another is already there, at the nearest free spot;
- or **drag** it into the 3D view, and it lands where you drop it.

Pieces stand on the floor. The **artwork** goes on the nearest wall, at eye
height, facing the room.

## Picking and moving

Click a piece to pick it, and **drag** it to move it over the floor; the
artwork slides along the walls. The magnet lines it up with the 10 cm grid
and with other pieces. Each drag undoes in one go.

With the **Move** tool (W), the picked piece shows:

- **arrows** to move it in one direction only, like a luminaire's. With
  several pieces picked, they move together;
- a **ring on the floor** around the piece: drag it to turn the piece. With
  the magnet it turns in 15° steps; with **Alt**, freely. The artwork has no
  ring, since it always faces the room from its wall.

While you move or turn a piece, lines show the gap between its edges and
the nearest walls. For the artwork, the distance to the nearest corner and
the height of its bottom edge.

**⌘A** (or **Ctrl+A**) with a piece picked picks all the furniture.

When a luminaire is right over a piece (a pendant over a table), a click
picks the luminaire. To pick the piece, click another part of it, or pick it
in the **Scene** list, where furniture has its own section.

A selection holds luminaires, furniture or windows, never two kinds: **Shift**-clicking a
piece while luminaires are picked starts a new selection.

## Properties

![A table's properties: size, position and finish](/screenshots/en/furniture-inspector.png)

- **Size:** width, depth and height, from half to twice the usual size.
  Parts keep their thickness: a longer table doesn't get thicker legs.
- **Position** and **rotation** (in 15° steps with the arrow keys).
- **Finish:** each piece has one or two parts you can change, such as a
  sofa's upholstery and legs, in colours that go together, or **Own
  colour**, any you like, such as a red armchair.

## 3D models

At the end of **Furniture** are the **3D models**: more detailed pieces,
from .glb files. They're added as the others are and start at their real
size; the light calculation counts them as their box.

**Load a model…** adds a .glb file of your own, e.g. from
[Poly Haven](https://polyhaven.com/models) or made in Blender, in metres.
It's kept in this browser, so it's there next time. In another browser,
that piece shows as a box.

**⌘D** duplicates the piece beside it, and **Delete** removes it.
