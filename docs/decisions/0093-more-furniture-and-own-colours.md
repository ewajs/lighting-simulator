# 0093. More built-in furniture, and a colour of one's own

- **Status:** Accepted
- **Date:** 2026-12-06

## Context

The owner wants to furnish their house as it is: a kitchen run with wall
cabinets, a fridge and a cooker; a bathroom; a sideboard, a display
cabinet, a round table, a wardrobe, a rug, and a car in the garage. The
built-in pieces (ADR 0047) covered a living room, a dining room, an office
and a bedroom, in a fixed palette of finishes, and photos of the house show
colours the palette lacks (a red armchair, a terracotta tablecloth).

## Decision

**Thirteen more built-in pieces,** drawn in the shared style (style.ts):
kitchen counter, wall cabinet, fridge, cooker (kitchen.ts); sideboard,
display cabinet, wardrobe (storage.ts); toilet, vanity, bathtub
(bathroom.ts); round table, rug, car (extras.ts). Each has a usual size,
finishes that suit its parts, and how it blocks light: solid, a table's top
only, or not at all (a rug). The catalog groups them by room, with a
Bathroom and a Garage group. A wall piece may say how high its centre
starts (`centreHeight`): a wall cabinet hangs at 1.85 m, not a picture's
1.5 m. The drawer pull moved into style.ts, as more pieces use it.

**A colour of one's own for any part.** A part's finish is a palette name
or a hex colour (`FinishValue`, `HexColor`). `finishOf` gives a hex colour
a satin feel and the reflectance of its luminance (ADR 0092), for the
picture and the calculation alike. The inspector adds an **Own colour**
chip with a picker after each part's palette, checked while the part has
one. A **stainless steel** finish joins the palette.

## Options considered

- **Free colours as a separate field beside the finish name.** Keeps the
  palette name, but two fields to keep consistent; one value is simpler.
- **Only imported models for new pieces** (ADR 0094). They come from
  outside, sized and finished as they were made; built-in pieces follow the
  room's style and resize without stretching.

## Consequences

- Scenes with a hex finish fail validation in older versions of the app.
- The new pieces are simple shapes: recognisable, not detailed. The car is
  a toy-like silhouette.
