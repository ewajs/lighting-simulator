// More pieces for a house (ADR 0093): a round dining table on a pedestal,
// a rug, and a car for the garage. In the shared style (style.ts).

import * as THREE from 'three/webgpu';
import { FINISHES } from '../../furniture-kinds';
import type { PieceBuilder } from './pieces';
import { material, softSlab, solid, TOP_THICKNESS, turned } from './style';

/** Segments round a round top, smooth at the sizes it's seen. */
const ROUND_SEGMENTS = 64;
/** A pedestal's foot and column, as shares of the top's radius. */
const FOOT_SHARE = 0.45;
const COLUMN_SHARE = 0.12;
/** A rug's border, in m, in the accent colour. */
const RUG_BORDER = 0.08;
/** A car's proportions: its body's height, and its cabin's length and height, as shares of the piece. */
const CAR_BODY_SHARE = 0.48;
const CABIN_LENGTH_SHARE = 0.5;
/** A wheel's radius and width, in m, and how far it stands out of the body at each side. */
const WHEEL_RADIUS = 0.32;
const WHEEL_WIDTH = 0.22;
const WHEEL_INSET = 0.08;
/** The body's underside, as a share of a wheel's radius off the floor, and its rounding, in m. */
const BODY_LIFT_SHARE = 0.6;
const BODY_RADIUS = 0.12;
/** The cabin: how far its windscreen and rear window slope in over its height, in m; its width as a share of the body's; how far behind the middle it sits, as a share of the length. */
const WINDSCREEN_RAKE = 0.55;
const REAR_RAKE = 0.3;
const CABIN_DEPTH_SHARE = 0.86;
const CABIN_SETBACK_SHARE = 0.05;
/** How far in from the car's ends its axles are, as a share of its length. */
const AXLE_SHARE = 0.18;

/** A round table on a turned pedestal: top in `main`, pedestal in `accent`. Its width is its diameter. */
export const roundTable: PieceBuilder = ({ width, depth, height }, { main, accent }) => {
  const group = new THREE.Group();
  const radius = Math.min(width, depth) / 2;
  const top = solid(
    new THREE.CylinderGeometry(radius, radius, TOP_THICKNESS, ROUND_SEGMENTS),
    material(main),
  );
  top.position.y = height - TOP_THICKNESS / 2;
  group.add(top);
  const pedestal = turned(
    [
      [0, 0],
      [FOOT_SHARE, 0],
      [FOOT_SHARE, 0.03],
      [COLUMN_SHARE * 1.4, 0.12],
      [COLUMN_SHARE, 0.25],
      [COLUMN_SHARE, 0.85],
      [COLUMN_SHARE * 1.6, 0.97],
      [0, 0.97],
    ],
    radius,
    height - TOP_THICKNESS,
    material(accent),
  );
  group.add(pedestal);
  return group;
};

/** A flat rug on the floor: its field in `main`, a border in `accent`. */
export const rug: PieceBuilder = ({ width, depth, height }, { main, accent }) => {
  const group = new THREE.Group();
  const border = solid(new THREE.BoxGeometry(width, height, depth), material(accent));
  border.position.y = height / 2;
  border.receiveShadow = true;
  group.add(border);
  const field = solid(
    new THREE.BoxGeometry(width - 2 * RUG_BORDER, height * 1.1, depth - 2 * RUG_BORDER),
    material(main),
  );
  field.position.y = (height * 1.1) / 2;
  group.add(field);
  return group;
};

/** A car, its length along x, its front towards +x: body in `main`, windows and tyres dark. */
export const car: PieceBuilder = ({ width, depth, height }, { main }) => {
  const group = new THREE.Group();
  const paint = material(main);
  const dark = material(FINISHES.charcoal);
  const glass = material(FINISHES.charcoal);
  // The body sits between the wheels, which stand proud of it at the sides.
  const bodyDepth = depth - 2 * WHEEL_INSET;
  const bodyHeight = height * CAR_BODY_SHARE;
  const bodyBottom = WHEEL_RADIUS * BODY_LIFT_SHARE;
  const body = solid(softSlab(width, bodyHeight, bodyDepth, BODY_RADIUS), paint);
  body.position.y = bodyBottom + bodyHeight / 2;
  group.add(body);
  // The cabin: a side profile with sloped windscreen and rear window, across the body.
  const cabinLength = width * CABIN_LENGTH_SHARE;
  const cabinHeight = height - bodyBottom - bodyHeight;
  const profile = new THREE.Shape([
    new THREE.Vector2(-cabinLength / 2, 0),
    new THREE.Vector2(cabinLength / 2, 0),
    new THREE.Vector2(cabinLength / 2 - WINDSCREEN_RAKE, cabinHeight),
    new THREE.Vector2(-cabinLength / 2 + REAR_RAKE, cabinHeight),
  ]);
  const cabinDepth = bodyDepth * CABIN_DEPTH_SHARE;
  const shape = new THREE.ExtrudeGeometry(profile, {
    depth: cabinDepth,
    bevelEnabled: true,
    bevelSize: 0.03,
    bevelThickness: 0.03,
    bevelSegments: 3,
  });
  const cabin = solid(shape, glass);
  cabin.position.set(-width * CABIN_SETBACK_SHARE, bodyBottom + bodyHeight - 0.01, -cabinDepth / 2);
  group.add(cabin);
  for (const ax of [-1, 1]) {
    for (const side of [-1, 1]) {
      const wheel = solid(
        new THREE.CylinderGeometry(WHEEL_RADIUS, WHEEL_RADIUS, WHEEL_WIDTH, 32),
        dark,
      );
      wheel.rotation.x = Math.PI / 2;
      wheel.position.set(
        ax * width * (0.5 - AXLE_SHARE),
        WHEEL_RADIUS,
        side * (depth / 2 - WHEEL_WIDTH / 2),
      );
      group.add(wheel);
    }
  }
  return group;
};

/**
 * A model piece's stand-in (ADR 0094): a plain box of its size, while its
 * model loads, or if it can't be used.
 */
export const modelPlaceholder: PieceBuilder = ({ width, depth, height }, { main }) => {
  const group = new THREE.Group();
  const box = solid(softSlab(width, height, depth, 0.02), material(main));
  box.position.y = height / 2;
  group.add(box);
  return group;
};
