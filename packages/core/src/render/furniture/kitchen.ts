// Kitchen pieces (ADR 0093): a counter run against a wall, wall cabinets,
// a fridge and a cooker. Built in the shared style (style.ts): panels with
// softened edges, fronts with gaps between them, slim pulls.

import * as THREE from 'three/webgpu';
import { FINISHES } from '../../furniture-kinds';
import type { PieceBuilder } from './pieces';
import { GAP, material, panel, PANEL_THICKNESS, pull, turned } from './style';

/** Worktop thickness, in m: a stone or laminate top. */
const WORKTOP_THICKNESS = 0.03;
/** How far the worktop stands proud of the doors, in m. */
const WORKTOP_OVERHANG = 0.02;
/** The recessed plinth under the cabinets: its height and how far it's set back, in m. */
const PLINTH_HEIGHT = 0.1;
const PLINTH_SETBACK = 0.06;
/** One cabinet module's usual width, in m: the doors are as many as fit. */
const MODULE_WIDTH = 0.6;
/** A pull's length, as a share of its front's width, and at most, in m. */
const PULL_SHARE = 0.5;
const PULL_MAX_LENGTH = 0.18;
/** How far below a door's top edge its pull sits, in m. */
const PULL_DROP = 0.08;

/** Doors across a cabinet front, `width` wide from `bottom` to `top`, its face at z = `frontZ`. */
function doors(
  width: number,
  bottom: number,
  top: number,
  frontZ: number,
  mat: THREE.Material,
  pullAt: 'top' | 'bottom',
): THREE.Group {
  const group = new THREE.Group();
  const pullMat = material(FINISHES.metal);
  const modules = Math.max(1, Math.round(width / MODULE_WIDTH));
  const pitch = width / modules;
  const doorWidth = pitch - GAP;
  const height = top - bottom - GAP;
  const y = bottom + (top - bottom) / 2;
  for (let i = 0; i < modules; i++) {
    const x = -width / 2 + pitch * (i + 0.5);
    group.add(panel(doorWidth, height, PANEL_THICKNESS, mat, [x, y, frontZ - PANEL_THICKNESS / 2]));
    const pullY = pullAt === 'top' ? top - PULL_DROP : bottom + PULL_DROP;
    group.add(pull(Math.min(PULL_MAX_LENGTH, doorWidth * PULL_SHARE), pullMat, [x, pullY, frontZ]));
  }
  return group;
}

/** A run of base cabinets against a wall: doors in `main`, a worktop in `accent`. */
export const kitchenCounter: PieceBuilder = ({ width, depth, height }, { main, accent }) => {
  const group = new THREE.Group();
  const body = material(main);
  const top = height - WORKTOP_THICKNESS;
  const bodyDepth = depth - WORKTOP_OVERHANG;
  const bodyZ = -WORKTOP_OVERHANG / 2;
  group.add(
    panel(width, WORKTOP_THICKNESS, depth, material(accent), [0, top + WORKTOP_THICKNESS / 2, 0]),
  );
  group.add(
    panel(
      width - 2 * PLINTH_SETBACK,
      PLINTH_HEIGHT,
      bodyDepth - 2 * PLINTH_SETBACK,
      material(FINISHES.charcoal),
      [0, PLINTH_HEIGHT / 2, bodyZ],
    ),
  );
  const carcassHeight = top - PLINTH_HEIGHT;
  group.add(
    panel(width, carcassHeight, bodyDepth - PANEL_THICKNESS, body, [
      0,
      PLINTH_HEIGHT + carcassHeight / 2,
      bodyZ - PANEL_THICKNESS / 2,
    ]),
  );
  group.add(doors(width, PLINTH_HEIGHT, top, bodyZ + bodyDepth / 2, body, 'top'));
  return group;
};

/** Cabinets hung on a wall, origin at their centre: doors in `main`, pulls at the bottom. */
export const wallCabinet: PieceBuilder = ({ width, depth, height }, { main }) => {
  const group = new THREE.Group();
  const body = material(main);
  group.add(panel(width, height, depth - PANEL_THICKNESS, body, [0, 0, -PANEL_THICKNESS / 2]));
  group.add(doors(width, -height / 2, height / 2, depth / 2, body, 'bottom'));
  return group;
};

/** A fridge: its body in `main`, a freezer door over a taller one, long handles in `accent`. */
export const fridge: PieceBuilder = ({ width, depth, height }, { main, accent }) => {
  const group = new THREE.Group();
  const body = material(main);
  const handleMat = material(accent);
  const frontZ = depth / 2;
  group.add(
    panel(width, height, depth - PANEL_THICKNESS * 2, body, [0, height / 2, -PANEL_THICKNESS]),
  );
  // The freezer is the top third, its door over the fridge's.
  const split = height * (2 / 3);
  const doorDepth = PANEL_THICKNESS * 2;
  const z = frontZ - doorDepth / 2;
  group.add(panel(width - GAP, split - GAP, doorDepth, body, [0, split / 2, z]));
  group.add(
    panel(width - GAP, height - split - GAP, doorDepth, body, [0, (split + height) / 2, z]),
  );
  const handle = (bottom: number, top: number) =>
    panel(0.02, top - bottom, 0.03, handleMat, [
      width / 2 - 0.06,
      (bottom + top) / 2,
      frontZ + 0.015,
    ]);
  group.add(handle(split - 0.45, split - 0.1));
  group.add(handle(split + 0.06, split + 0.3));
  return group;
};

/** A freestanding cooker: body in `main`, an oven door with a dark window, a hob with burners. */
export const cooker: PieceBuilder = ({ width, depth, height }, { main }) => {
  const group = new THREE.Group();
  const body = material(main);
  const dark = material(FINISHES.charcoal);
  const metal = material(FINISHES.metal);
  const frontZ = depth / 2;
  const hobY = height - 0.01;
  group.add(
    panel(width, height - 0.02, depth - PANEL_THICKNESS, body, [
      0,
      (height - 0.02) / 2,
      -PANEL_THICKNESS / 2,
    ]),
  );
  group.add(panel(width, 0.02, depth, dark, [0, hobY, 0]));
  // Four burners, two by two.
  for (const [bx, bz] of [
    [-1, -1],
    [1, -1],
    [-1, 1],
    [1, 1],
  ] as const) {
    const burner = turned(
      [
        [0, 0],
        [1, 0],
        [1, 1],
        [0, 1],
      ],
      Math.min(width, depth) * 0.11,
      0.015,
      metal,
    );
    burner.position.set((bx * width) / 4, height, (bz * depth) / 4);
    group.add(burner);
  }
  // The oven door: a frame with a dark window, and a bar handle.
  const doorTop = height - 0.16;
  const doorBottom = 0.12;
  const doorY = (doorTop + doorBottom) / 2;
  group.add(
    panel(width - GAP, doorTop - doorBottom, PANEL_THICKNESS, body, [
      0,
      doorY,
      frontZ - PANEL_THICKNESS / 2,
    ]),
  );
  group.add(
    panel(width * 0.7, (doorTop - doorBottom) * 0.55, 0.004, dark, [
      0,
      doorY - 0.02,
      frontZ + 0.002,
    ]),
  );
  group.add(pull(width * 0.7, metal, [0, doorTop - 0.04, frontZ]));
  return group;
};
