# 0092. Finishes: a material, and a colour for it

- **Status:** Accepted
- **Date:** 2026-12-06

## Context

A surface was a colour, or a texture in its photo's own colours (ADR 0050),
with a reflectance set apart. To match the owner's house, a photo of tiles
or brick has to take the house's colour: terracotta floor tiles, a darker
brick. And choosing a colour preset took the texture off, so colour and
material were one choice when they're two.

## Decision

**A surface is a material and a colour.** `Surface.tint`, optional: with a
texture, the colour it's recoloured to. Without one, as before.

- **Picture.** A tinted texture is multiplied per channel so its average is
  the tint's colour at the surface's reflectance (`tintScale`): its pattern
  and grain stay, its overall colour is the tint's. That needs the photo's
  average colour, worked out when it's decoded beside its average
  luminance (`PreparedTexture.meanColor`). The three places that finish a
  surface (the room, its walls, its stairs) now share one function,
  `finishMaterial`.
- **Reflectance follows the colour.** Picking a colour, plain or as a tint,
  sets the reflectance to the colour's luminance, Y (`colorReflectance`):
  how paint makers give a colour's light reflectance value (LRV). The
  slider stays beside it, for a measured value. The calculation reads only
  the reflectance, as before.
- **Editing.** The surface editor shows the colour picker always (a
  plain surface's colour, or a textured one's tint), the materials as
  chips starting with **Paint** (no texture), and the colour presets, which
  now colour whichever material is chosen. A tinted surface offers
  **Original colours**. A host's `SurfaceMaterial` may give its photo's
  average `color`, where the picker starts.
- **Six more sample textures,** CC0 from ambientCG, chosen for the owner's
  house: ceramic floor tiles, large paving tiles, small wall tiles,
  marble, dark wood, and wood panelling (the same wood turned upright).

## Options considered

- **Textures as grey patterns, always coloured.** One rule, but a photo's
  own colours (brick and its mortar) would be lost unless a colour is set.
- **Recolouring in the shader** (hue shift, or the luminance of the photo
  times the colour). Finer, but a custom material per surface; a per-channel
  multiply is the material's colour, which three already has.
- **Reflectance only from the colour, no slider.** Simpler, but a measured
  reflectance couldn't be entered. The owner kept the slider.

## Consequences

- A tint far from the photo's colours brings out its channels unevenly: a
  red brick tinted blue shows its mortar bluer than its bricks.
- Old scenes read unchanged: no tint, the photo's colours.
- No scene file version change: `tint` is optional, and older versions
  drop it, showing the photo's own colours.
