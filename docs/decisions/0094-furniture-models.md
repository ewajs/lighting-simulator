# 0094. Furniture from 3D models: the host's, and one's own

- **Status:** Accepted
- **Date:** 2026-12-06

## Context

The built-in pieces (ADR 0047, 0093) are drawn in one simple style. To
decorate a real house the owner wants richer pieces too: a few models
shipped with the demo, with appropriate licences, and the option to load
their own binary glTF (.glb) files.

## Decision

**A model piece** is a piece of the kind `model` with a `modelId`: the id
of a model in the host's **furniture `ModelProvider`** (`SimulatorOptions.
furnitureModels`), loaded and cached as luminaires' models are (ADR 0043).

- **Drawn fitted to its size.** The parsed model is copied, scaled along
  each axis to the piece's width, depth and height, centred on its
  footprint and stood on the floor (`FurnitureMeshes`). A new piece starts
  at the model's natural size, so nothing is stretched until the size is
  changed. Copies share the parsed model's geometry and materials, which
  stay the parser's to free. While the model loads, or if it can't be used,
  the piece is a plain box (`modelPlaceholder`), and the viewport counts it
  as loading meanwhile.
- **Its size is its own:** from 5 cm to 6 m a side, not a share of a usual
  size as built-in pieces are. Models must be in metres; one larger than
  6 m is refused, as luminaires' are.
- **In the calculation, its box.** A model's real shape is unknown to the
  calculation; it blocks light as a solid box, as a cabinet does.
- **Measured on loading.** `measureModel` parses a file to give its natural
  size, or refuses it with the reason (not a model, empty, not in metres).
- **In the catalog,** a **3D models** group after the built-in pieces, from
  the host's `DisplayCatalog.furnitureModels`, each card adding a piece by
  click or drop, and **Load a model…**, which measures the chosen file and
  fires `lxs-import-model` for the host to keep and list.
- **The demo** ships three CC0 models from Poly Haven (an armchair, an
  upholstered chair, a coffee table), packed into .glb with their 1k
  textures, about 0.9 MB each, and keeps the visitor's own in IndexedDB, so
  saved and autosaved scenes find them after a reload. A private window
  keeps them for the visit.

## Options considered

- **A model as a finish of a built-in kind** (an armchair drawn from a
  file). Keeps one item per kind, but a model rarely matches a kind's
  parts, and its size isn't the kind's.
- **Uniform scaling only.** Keeps a model's proportions, but then width,
  depth and height can't be typed independently, as for every other piece.
  Starting at the natural size keeps proportions unless they're changed.
- **Embedding the user's model in the scene file.** Self-contained, but a
  scene would grow by megabytes per model, and share links carry the scene
  in the URL. Kept by the host instead, by id, as products and textures are.

## Consequences

- A scene with a user's model opens elsewhere with a box in its place, as a
  scene with an unknown product does: the model is in that browser.
- Older versions of the app refuse scenes with model pieces (unknown kind).
- The demo's bundle is unchanged; the models are fetched only when used.
