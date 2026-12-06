# 0091. The picture: ambient occlusion, and fill light from above

- **Status:** Accepted
- **Date:** 2026-12-06

## Context

The realistic view lit everything but the luminaires' and the sun's direct
light with one uniform fill, a hemisphere light the same colour from above
and below, at the integrating-sphere estimate of bounced light (SPEC §6).
A surface's shade then depends only on its own colour: a stair's treads and
risers, a wall and the floor where they meet, look the same, and only the
selection outline shows the steps. The owner's house has two stairs and
lit only by daylight through a patio most of the view is that fill.

## Decision

**Fill light from above.** The hemisphere is `1 + FILL_SPLIT` from above and
`1 − FILL_SPLIT` from below (0.4), so a face turned up gets 1.4 times the
level, one turned sideways the level, as before, and one turned down 0.6.
In a lit room the floor and the tops of things face the bright ceiling and
walls; the undersides face the floor. Walls, the most of what's seen, keep
their brightness, so the calibrated exposure (ADR 0082) holds.

**Ground-truth ambient occlusion** (GTAO, three's `ao` node,
`AmbientOcclusion`). Each frame is drawn through a `RenderPipeline`: a
pre-pass takes depth and normals, the occlusion is worked out from them at
half resolution over 35 cm, and the scene pass is darkened by 70 % of it
before tone mapping. Corners, step edges and where furniture meets the
floor read as in a real room. Screenshots go through the same pipeline.

- **On the finished image, not inside each material.** three's
  `builtinAOContext` would darken only the ambient light, which is more
  exact, but it adds a texture to every lit material's shader, and a
  shader may sample 16: the demo's IES lights with their shadows already
  take most of them, and both WebGPU and WebGL 2 failed to build the
  shaders. On the image, the occlusion also dims direct light a little in
  corners. The calculation and the illuminance view are unaffected.
- **Two passes.** GTAO reads its depth, which a multisampled texture can't
  give; the pre-pass isn't multisampled, and the scene pass is, for smooth
  edges as the canvas had. FXAA on one pass instead lost the canvas's
  transparency.
- The illuminance view is drawn without it: its false colours are readings.

## Options considered

- **Screen-space global illumination (SSGI).** Colour bleeding, more
  realistic, but heavier on WebGL 2 and phones. The owner chose occlusion
  and the directional fill.
- **Baking the calculation's bounced light into the picture.** Exact, but
  the picture would wait for the calculation, which is slow on a whole
  house for now.
- **Ambient occlusion on ambient light only** (`builtinAOContext`). More
  exact, but over the shader texture limit with IES lights (above).

## Consequences

- Every frame is drawn twice (pre-pass and scene). Slow GPUs pay more; not
  measured on phones.
- Every 3D screenshot baseline changes.
- A surface turned up is brighter than before, a surface turned down darker.
