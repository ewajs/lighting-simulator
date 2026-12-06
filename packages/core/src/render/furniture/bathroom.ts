// Bathroom pieces (ADR 0093): a toilet, a vanity with its basin, and a
// bathtub. Ceramics are turned or softened shapes; the rest in the shared
// style (style.ts).

import * as THREE from 'three/webgpu';
import { FINISHES } from '../../furniture-kinds';
import type { PieceBuilder } from './pieces';
import { GAP, material, panel, PANEL_THICKNESS, pull, softSlab, solid, turned } from './style';

/** A toilet's bowl: its height and how far it reaches from the wall, as shares of the piece. */
const BOWL_HEIGHT_SHARE = 0.52;
const CISTERN_DEPTH_SHARE = 0.28;
/** A vanity's top thickness, in m. */
const VANITY_TOP = 0.03;
/** A basin's radius, as a share of the vanity's depth, and how deep it sits, in m. */
const BASIN_SHARE = 0.34;
const BASIN_DEPTH = 0.12;
/** A bathtub's rim, in m: how thick its sides are. */
const TUB_RIM = 0.07;

/** A toilet against the wall, ceramic in `main`, its seat in `accent`. */
export const toilet: PieceBuilder = ({ width, depth, height }, { main, accent }) => {
  const group = new THREE.Group();
  const ceramic = material(main);
  const bowlHeight = height * BOWL_HEIGHT_SHARE;
  const cisternDepth = depth * CISTERN_DEPTH_SHARE;
  // The cistern against the wall, the full height.
  group.add(
    panel(width * 0.9, height - bowlHeight, cisternDepth, ceramic, [
      0,
      bowlHeight + (height - bowlHeight) / 2,
      -depth / 2 + cisternDepth / 2,
    ]),
  );
  // The bowl: a turned vessel, squeezed to the piece's depth in front of the cistern.
  const bowlDepth = depth - cisternDepth * 0.6;
  const bowl = turned(
    [
      [0.55, 0],
      [0.62, 0.35],
      [0.95, 0.8],
      [1, 1],
      [0.8, 1],
    ],
    width / 2,
    bowlHeight,
    ceramic,
  );
  bowl.scale.z = bowlDepth / width;
  bowl.position.z = depth / 2 - bowlDepth / 2;
  group.add(bowl);
  const seat = solid(new THREE.CylinderGeometry(width / 2, width / 2, 0.02, 32), material(accent));
  seat.scale.z = bowlDepth / width;
  seat.position.set(0, bowlHeight + 0.01, depth / 2 - bowlDepth / 2);
  group.add(seat);
  return group;
};

/** A vanity: a cabinet in `main` under a top in `accent`, with a basin and a tap. */
export const vanity: PieceBuilder = ({ width, depth, height }, { main, accent }) => {
  const group = new THREE.Group();
  const body = material(main);
  const top = height - VANITY_TOP;
  group.add(panel(width, top, depth - PANEL_THICKNESS, body, [0, top / 2, -PANEL_THICKNESS / 2]));
  group.add(panel(width, VANITY_TOP, depth, material(accent), [0, top + VANITY_TOP / 2, 0]));
  const metal = material(FINISHES.metal);
  const frontZ = depth / 2;
  const doors = Math.max(1, Math.round(width / 0.45));
  const pitch = width / doors;
  for (let i = 0; i < doors; i++) {
    const x = -width / 2 + pitch * (i + 0.5);
    group.add(
      panel(pitch - GAP, top - GAP * 2, PANEL_THICKNESS, body, [
        x,
        top / 2,
        frontZ - PANEL_THICKNESS / 2,
      ]),
    );
    group.add(pull(0.1, metal, [x, top - 0.08, frontZ]));
  }
  // The basin sunk into the top, and a tap behind it.
  const radius = depth * BASIN_SHARE;
  const basin = turned(
    [
      [0, 0],
      [0.7, 0.1],
      [1, 1],
    ],
    radius,
    BASIN_DEPTH,
    material(FINISHES.white, THREE.DoubleSide),
  );
  basin.position.set(0, height - BASIN_DEPTH + 0.001, 0.02);
  group.add(basin);
  group.add(panel(0.03, 0.15, 0.03, metal, [0, height + 0.075, -depth / 2 + 0.06]));
  group.add(panel(0.03, 0.03, 0.12, metal, [0, height + 0.135, -depth / 2 + 0.11]));
  return group;
};

/** A built-in bathtub: its shell in `main`, the inside a softened hollow. */
export const bathtub: PieceBuilder = ({ width, depth, height }, { main }) => {
  const group = new THREE.Group();
  const shell = material(main);
  // The sides and ends round a sunken floor.
  group.add(panel(width, height, TUB_RIM, shell, [0, height / 2, -depth / 2 + TUB_RIM / 2]));
  group.add(panel(width, height, TUB_RIM, shell, [0, height / 2, depth / 2 - TUB_RIM / 2]));
  group.add(panel(TUB_RIM, height, depth, shell, [-width / 2 + TUB_RIM / 2, height / 2, 0]));
  group.add(panel(TUB_RIM, height, depth, shell, [width / 2 - TUB_RIM / 2, height / 2, 0]));
  const inner = softSlab(width - 2 * TUB_RIM, height * 0.25, depth - 2 * TUB_RIM, 0.05);
  const bottom = solid(inner, shell);
  bottom.position.y = height * 0.125;
  group.add(bottom);
  return group;
};
