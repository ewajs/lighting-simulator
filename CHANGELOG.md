# Changelog

Every package in the repo shares one version (ADR 0077): the minor number
follows the milestone ([ROADMAP](docs/ROADMAP.md)), the patch number goes up
with each PR. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).
Versions before 0.5.0 were never tagged: they're reconstructed from the
milestones and their PRs, to give the history a shape.

## [Unreleased]

### Added
- Interior walls (B1, on the `house` branch): straight partitions from the
  floor to the ceiling, side to side or back to front, added from the
  catalog's new Building section (walls and windows) by click or drop,
  picked and dragged over the floor with the space either side measured,
  edited in their own inspector (direction, length, thickness, place) and
  listed in the Scene panel. They're finished as the room's walls, cast
  shadows, and in the calculation block direct light and daylight and keep
  bounced light on their side. Scene files are now version 3; version 2
  files open without walls (ADR 0083).
- Drawing walls (B2): a third edit tool, Draw walls (D), draws a wall by
  dragging over the floor, snapped to the room's walls, other walls' lines
  and ends, or the grid, its length and the spaces either side shown as it
  goes. Walls joined to a wall follow it as it moves, and walls against the
  room's walls follow them as the room is resized. The wall inspector shows
  the space either side, and typing one moves the wall (ADR 0084).
- Doorways (B3): openings in interior walls, from the floor up with a lintel
  above, added, placed, sized and removed in the wall inspector's Doors
  section. Light passes through them, and only there; they stay put in the
  room as joined walls move around them. Scene files are now version 4;
  version 3 walls open without doors (ADR 0085).
- A finish per wall (B4): each of the room's walls, and each face of an
  interior wall, can be painted or textured on its own, e.g. an accent wall,
  and set back to match the rest; in the picture and in bounced light. The
  room inspector picks All or one wall; the wall inspector has a Finish
  section per face. Scene files are now version 5 (ADR 0086).
- The manual's Walls and floor plans page, in Spanish and English: how to lay
  out a floor, draw and size walls, add doors and paint each side. The
  windows page and the shortcuts follow the catalog's new Building section
  and the Draw walls tool (B5).
- Doors in the room's own walls (B6): any wall opening can reach the floor,
  and is then a door. The catalog adds a door, a glass door and a garage
  door. Besides glass, an opening can be left open (nothing in it), or
  filled with a solid leaf, which the calculation takes as wall. Scene
  files are now version 6 (ADR 0087).
- Windows in interior walls (B7): over a sill, with clear, tinted, frosted
  or no glass, added, placed, sized and removed in the wall inspector beside
  the doors. Light passes through them (the glass is the picture's only).
  Scene files are now version 7; version 6 walls open without windows
  (ADR 0088).
- Zones (B8): named rectangles of the floor plan, such as a kitchen or a
  patio, dropped from the Building section into the space between the walls.
  Each can have its own floor, its own finish for the room's walls along it,
  and no ceiling: open to the sky, daylight and the sun come in. Edited in
  their own inspector (name, size, place, fit between the walls) and listed
  in the Scene panel. The room's faces are now drawn as rectangles, so
  openings can reach their edges. Scene files are now version 8 (ADR 0089).
- Stairs (B9): straight flights, solid underneath, from the Building
  section, picked and dragged over the floor, turned to rise each way, and
  sized in their own inspector, which shows the steps the height and run
  make. Their steps cast shadows in the picture and in the calculation, and
  can be finished like a floor. Scene files are now version 9 (ADR 0090).
- The manual's Walls and floor plans page covers doors in the room's walls,
  interior windows, zones and patios, and stairs, and says how long a whole
  house takes to calculate (B10). `local/` is gitignored, for your own scenes.
- A more realistic picture (C1): ambient occlusion darkens corners, step
  edges and where things meet the floor, and the fill light comes more from
  above than below, so a stair's treads and risers read apart (ADR 0091).
- A material and a colour (C2): any texture can be recoloured, keeping its
  pattern; colour presets colour whichever material is chosen, Paint takes
  the texture off, and picking a colour sets the reflectance to its LRV.
  Six more sample textures: ceramic and paving tiles, small wall tiles,
  marble, dark wood and wood panelling (ADR 0092).
- More furniture (C3): kitchen counter, wall cabinet, fridge, cooker,
  sideboard, display cabinet, wardrobe, round table, toilet, vanity,
  bathtub, rug and a car, in Bathroom and Garage groups; any part can take a
  colour of its own beside the palette, and stainless steel joins it
  (ADR 0093).
- Furniture from 3D models (C4): a 3D models group in the furniture catalog,
  with three CC0 models from Poly Haven in the demo, and Load a model… for
  one's own .glb file, measured on loading and kept in the browser. A model
  piece is fitted to its size and blocks light as its box (ADR 0094).
- The manual covers recolouring materials, the new pieces, own colours, 3D
  models, and the picture's ambient occlusion (C5).

## [0.6.0] — M6 Windows and daylight, 2026-10-18

### Added
- Windows in the scene model: in a wall or the ceiling (a skylight), with
  glazing and a covering, kept on their surface, moved along it, copied,
  removed and undone like other items. Scene files are now version 2;
  version 1 files open without windows (ADR 0078).
- Windows in the 3D view: a hole in the wall or ceiling, a frame, the glass
  and its covering, with a pale sky behind. The camera can now orbit below
  the horizon, to look up at the ceiling and its skylights.
- Editing windows: a third catalog section, Windows (a window, a tall window
  and a skylight), added by click or dropped near a wall; picked and dragged
  along their wall, with dimension lines to the corner and the floor; an
  inspector for the surface, size, position, glass and covering; and a
  Windows group in the Scene list.
- Daylight settings, saved with the scene: an overcast or clear sky, the
  solar time (morning, noon, afternoon and night presets), the month, the latitude
  and which way north is, in the Room panel; the sun's position from them,
  checked against Duffie & Beckman. The demo's rooms are in Buenos Aires
  (ADR 0079).
- Daylight in the illuminance calculation: the CIE overcast or clear sky,
  the ground and the sun through the windows, clear glass showing the sky
  and frosted glass or coverings glowing evenly; it bounces round the room
  with the luminaires' light, and light leaves through the windows. A
  Daylight switch in the Analysis panel, daylight in the probe, and a
  false-colour scale to 10 000 lx by day (ADR 0080).
- Daylight against Radiance: four reference rooms by day (side window and
  skylight under the overcast sky, the sun through a window, daylight with
  lamps), gensky's skies checked in the open; every surface's average within
  1 % of Radiance's (ADR 0081).
- Daylight in the 3D view: the sun's beam through the windows, with shadows,
  each window glowing with the sky behind it, the exposure adapting to a
  bright room by day, and the sky outside grey, blue or dark (ADR 0082).
- The manual: Windows and daylight, in both languages, and a Daylight page in
  its Analysis section; REPORT.md and summary.json carry the rooms by day.
- Versions and this changelog; `npm run bump -- <version>` sets one version on
  every package and the dependencies between them (ADR 0077).

### Changed
- Tests in tiers: `npm test` runs core, ui and demo in seconds; the comparison
  with Radiance is `npm run test:accuracy`, and the report's freshness check
  `npm run test:accuracy-report`. CI runs the fast checks in about a minute,
  and the accuracy workflow only when the calculation changes. Generated
  results and the full e2e suite run once per milestone (ADR 0076, #74).

### Fixed
- The app's "Read the full manual" link opened the app itself under `npm run dev`;
  the dev server now serves the manual as last built, or says how to build it.

## [0.5.0] — M5 Analysis, 2026-10-16 to 2026-10-18

### Added
- Direct illuminance on EN 12464-1 grids, one frame for the picture and the numbers (#47).
- Accuracy checks against Radiance 6.0P2, with references, a report and Python tooling (#48).
- The manual's Concepts section, its diagrams computed by core (#49), later interactive (#54).
- Bounced light: a room radiosity solve, checked against Radiance (#50).
- The calculation's features as switches, each measured for accuracy and time (#52).
- The manual's Analysis section: every comparison with Radiance charted (#53), with a picture of each room (#56).
- Furniture in bounced light: it hides it and reflects it (#55).
- The Analysis panel, calculated in a Web Worker (#57); the room's work kept between calculations (#58).
- The illuminance view in false colour (#59) and the lux probe (#60).
- A busy reference room (#61), and five more kinds of room (#70).
- The manual's how-to for analysing light (#62), and a help card for it (#65).
- Shadow detail: the source cell size as a choice, with an exact check (#66).
- Bounced light reported on its own, and where its excess came from (#67).
- A real integrating sphere, and orientation checks worked out by hand (#68).
- Emin, U₀, and what the bright-point cutoff leaves out (#69).
- Luminaire bodies hide bounced light (#73).

### Changed
- Grid points covered by furniture are left out of the figures (#72).
- The accuracy pages say exactly what agreement with Radiance shows (#64).
- The reference rooms' seats face the room; chairs at the busy room's table (#71).
- Diagrams with a data palette, stronger grids and a colour key (#51).

## [0.4.0] — M4 Persistence, 2026-10-15 to 2026-10-16

### Added
- Scene files: save and open `.luxstudio.json` (#39).
- Autosave, and New from room templates (#40).
- Share links (#41).

### Changed
- Loading without stand-ins, and no page zoom on phones (#42).
- A redesigned help, and panels that slide in and out at 250 ms (#43, #46).
- Leaner test runs: tests where they matter, screenshots of their subject (#44).
- Manual, guides, spec and README brought up to date after M3 and M4 (#45).

## [0.3.0] — M3 Visual quality, 2026-10-12 to 2026-10-14

### Added
- Fixture models (#27).
- Loud failures: a logger, `?debug` diagnostics, and an e2e console guard (#29).
- The docs site: API reference and guides at /docs (#30).
- The user manual in Spanish and English, with generated screenshots (#31).
- In-app help: a getting-started carousel (#32).
- Furniture: 14 procedural pieces to add, pick, edit and drag (#34), with move
  arrows and a rotation ring (#36), and placement at a free spot (#37).
- Surface textures, brightness matched to reflectance (#38).

### Changed
- One set of edits for luminaires and furniture (#35).

### Fixed
- Dimming to zero broke rendering; dimension lines dropped (#28).
- Undo took the starter scene apart; e2e context timeouts (#33).

## [0.2.0] — M2 Manipulation, 2026-10-12

### Added
- Drag to move (#22), a move handle (#23) and an aim handle (#24).
- Snapping (#25), and distances to the walls while moving (#26).

## [0.1.0] — M1 Photometry, 2026-10-12

### Added
- The IES parser and candela lookup (#18).
- A photometry provider, and real IES files in the demo (#19).
- Full-sphere IES lights, and a starter scene with IES products (#20).
- Trying your own IES file (#21).

## [0.0.1] — Phase 0 and polish, 2026-10-11

### Added
- Guardrails, roadmap, spec, design and the first decision records (#1, #2, #11).
- npm workspaces and tooling (#3); the core scene model with undo and redo (#4).
- The core Viewport (#5); the demo with Playwright smoke tests (#6).
- The UI: Lit shell, viewport element, tokens and i18n (#7); catalog and scene
  panels (#8); the inspector (#9); the top bar, viewport controls and
  shortcuts (#10).
- Screenshots to PNG and catalog filters (#13); touch and tablets (#14); phone
  layouts in portrait and landscape (#15, #16); e2e on WebKit and WebGL 2 (#17).

### Changed
- Renamed to Lux Studio (#12).
