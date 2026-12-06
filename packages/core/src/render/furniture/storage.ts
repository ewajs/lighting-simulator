// Storage (ADR 0093): a sideboard on legs, a display cabinet with glass
// doors and shelves behind them, and a wardrobe. In the shared style
// (style.ts).

import * as THREE from 'three/webgpu';
import { FINISHES } from '../../furniture-kinds';
import type { PieceBuilder } from './pieces';
import { GAP, legCorners, material, panel, PANEL_THICKNESS, pull, taperedLeg } from './style';

/** A sideboard's legs, in m: it stands this high off the floor. */
const SIDEBOARD_LEG_HEIGHT = 0.18;
/** How wide each door of a sideboard or wardrobe is at most, in m. */
const DOOR_MAX_WIDTH = 0.5;
/** A pull's length on a cabinet door, in m. */
const PULL_LENGTH = 0.12;
/** A wardrobe's long pulls, in m, and how high they sit. */
const WARDROBE_PULL_LENGTH = 0.4;
const WARDROBE_PULL_HEIGHT = 1.05;
/** Glass in a display cabinet's doors: how much shows through. */
const GLASS_OPACITY = 0.25;
/** A display cabinet's frame round its glass, in m. */
const FRAME_WIDTH = 0.04;
/** Shelves in a display cabinet, one every this many m. */
const SHELF_PITCH = 0.38;

/** Doors side by side across a cabinet front; `fill` draws each door between its edges. */
function doorRow(width: number, count: number, fill: (x: number, doorWidth: number) => void): void {
  const pitch = width / count;
  for (let i = 0; i < count; i++) fill(-width / 2 + pitch * (i + 0.5), pitch - GAP);
}

/** A low cabinet on tapered legs: body and doors in `main`, legs in `accent`. */
export const sideboard: PieceBuilder = ({ width, depth, height }, { main, accent }) => {
  const group = new THREE.Group();
  const body = material(main);
  const legMat = material(accent);
  const boxHeight = height - SIDEBOARD_LEG_HEIGHT;
  const y = SIDEBOARD_LEG_HEIGHT + boxHeight / 2;
  group.add(panel(width, boxHeight, depth - PANEL_THICKNESS, body, [0, y, -PANEL_THICKNESS / 2]));
  for (const corner of legCorners(width, depth)) {
    group.add(taperedLeg(SIDEBOARD_LEG_HEIGHT, legMat, corner));
  }
  const pullMat = material(FINISHES.metal);
  const frontZ = depth / 2;
  doorRow(width, Math.max(2, Math.ceil(width / DOOR_MAX_WIDTH)), (x, doorWidth) => {
    group.add(
      panel(doorWidth, boxHeight - GAP * 2, PANEL_THICKNESS, body, [
        x,
        y,
        frontZ - PANEL_THICKNESS / 2,
      ]),
    );
    group.add(pull(PULL_LENGTH, pullMat, [x, y + boxHeight / 4, frontZ]));
  });
  return group;
};

/** A tall cabinet with glass doors over shelves: body in `main`, shelves and back in `accent`. */
export const displayCabinet: PieceBuilder = ({ width, depth, height }, { main, accent }) => {
  const group = new THREE.Group();
  const body = material(main);
  const inside = material(accent);
  const t = PANEL_THICKNESS;
  // Sides, top, bottom and back, open at the front.
  group.add(panel(t, height, depth, body, [-width / 2 + t / 2, height / 2, 0]));
  group.add(panel(t, height, depth, body, [width / 2 - t / 2, height / 2, 0]));
  group.add(panel(width, t, depth, body, [0, height - t / 2, 0]));
  group.add(panel(width, t * 4, depth, body, [0, t * 2, 0]));
  group.add(
    panel(width - 2 * t, height - 5 * t, t, inside, [0, height / 2 + t * 1.5, -depth / 2 + t / 2]),
  );
  for (let y = t * 4 + SHELF_PITCH; y < height - SHELF_PITCH / 2; y += SHELF_PITCH) {
    group.add(panel(width - 2 * t, t, depth - 2 * t, inside, [0, y, 0]));
  }
  // Glass doors in frames.
  const glass = new THREE.MeshStandardMaterial({
    color: '#dfe9ee',
    transparent: true,
    opacity: GLASS_OPACITY,
    roughness: 0.1,
    depthWrite: false,
  });
  const doorHeight = height - 5 * t - GAP;
  const doorY = t * 4 + doorHeight / 2;
  const frontZ = depth / 2 - t / 2;
  doorRow(width - 2 * t, 2, (x, doorWidth) => {
    const sides = [
      [doorWidth, FRAME_WIDTH, x, doorY + doorHeight / 2 - FRAME_WIDTH / 2],
      [doorWidth, FRAME_WIDTH, x, doorY - doorHeight / 2 + FRAME_WIDTH / 2],
      [FRAME_WIDTH, doorHeight, x - doorWidth / 2 + FRAME_WIDTH / 2, doorY],
      [FRAME_WIDTH, doorHeight, x + doorWidth / 2 - FRAME_WIDTH / 2, doorY],
    ] as const;
    for (const [w, h, px, py] of sides) group.add(panel(w, h, t, body, [px, py, frontZ]));
    const pane = new THREE.Mesh(
      new THREE.PlaneGeometry(doorWidth - 2 * FRAME_WIDTH, doorHeight - 2 * FRAME_WIDTH),
      glass,
    );
    pane.position.set(x, doorY, frontZ);
    group.add(pane);
  });
  return group;
};

/** A tall wardrobe: body and doors in `main`, long pulls in `accent`. */
export const wardrobe: PieceBuilder = ({ width, depth, height }, { main, accent }) => {
  const group = new THREE.Group();
  const body = material(main);
  const pullMat = material(accent);
  group.add(
    panel(width, height, depth - PANEL_THICKNESS, body, [0, height / 2, -PANEL_THICKNESS / 2]),
  );
  const frontZ = depth / 2;
  doorRow(width, Math.max(2, Math.ceil(width / DOOR_MAX_WIDTH)), (x, doorWidth) => {
    group.add(
      panel(doorWidth, height - GAP * 2, PANEL_THICKNESS, body, [
        x,
        height / 2,
        frontZ - PANEL_THICKNESS / 2,
      ]),
    );
    const pullX = x + (x < 0 ? doorWidth / 2 - 0.05 : -doorWidth / 2 + 0.05);
    group.add(
      panel(0.02, WARDROBE_PULL_LENGTH, 0.02, pullMat, [
        pullX,
        WARDROBE_PULL_HEIGHT,
        frontZ + 0.01,
      ]),
    );
  });
  return group;
};
