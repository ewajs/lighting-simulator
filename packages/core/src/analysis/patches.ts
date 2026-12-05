// The surfaces that reflect light, split into patches for the bounced-light
// solve (ADR 0060). A patch is a general flat polygon with its own normal and
// reflectance, not a piece of a box, so furniture faces, openings and other
// room shapes can become patches later without changing the solve.

import { add, rotateY, scale } from '../math';
import { roomWallSurface } from '../finishes';
import type { Room, RoomWall, Vec3 } from '../types';
import type { Blocker } from './occlusion';

/** A flat piece of a reflecting surface. */
export interface Patch {
  /** Its corners, in order round its edge. */
  readonly vertices: readonly Vec3[];
  readonly centre: Vec3;
  /** The way it faces, into the room: a unit vector. */
  readonly normal: Vec3;
  /** In m². */
  readonly area: number;
  /** The share of the light reaching it that it reflects, diffusely: 0–1. */
  readonly reflectance: number;
  /** The longer of its sides, in m: how close counts as close (radiosity.ts). */
  readonly sizeM: number;
  /** Points spread over it, for averaging what it receives or sees. */
  readonly samples: readonly Vec3[];
}

/** Samples along each side of a patch: 2 × 2 points at the centres of equal cells. */
const SAMPLES_PER_SIDE = 2;

/**
 * Lines no patch may reach across, as x and z coordinates in the room
 * (ADR 0083): the faces and ends of interior walls. A patch that reached
 * across a wall would average the light on both sides of it and send it back
 * into both, so light would leak from a lit room into a dark one.
 */
export interface PatchCuts {
  readonly x: readonly number[];
  readonly z: readonly number[];
}

/** No cuts: a room without interior walls. */
export const NO_CUTS: PatchCuts = { x: [], z: [] };

/** A cut this close to an edge, or to another cut, adds nothing, in m. */
const CUT_EPSILON_M = 1e-9;

/**
 * How a side of `length` along the unit vector `axis`, starting at `start`,
 * is divided: at every cut that crosses it, and evenly between cuts into
 * pieces of at most `sizeM`. Each piece's start and size, in order.
 */
function divisions(
  start: Vec3,
  axis: Vec3,
  length: number,
  cuts: PatchCuts,
  sizeM: number,
): { start: number; size: number }[] {
  // Only a side running along x or z can meet a cut square on.
  const along = Math.abs(axis.x) === 1 ? 'x' : Math.abs(axis.z) === 1 ? 'z' : undefined;
  const inside = along
    ? cuts[along]
        .map((c) => (c - start[along]) / axis[along])
        .filter((t) => t > CUT_EPSILON_M && t < length - CUT_EPSILON_M)
        .sort((a, b) => a - b)
    : [];
  const stops = [0, ...inside, length];
  const result: { start: number; size: number }[] = [];
  for (let k = 1; k < stops.length; k++) {
    const [from, to] = [stops[k - 1]!, stops[k]!];
    if (to - from <= CUT_EPSILON_M && result.length > 0) continue;
    const pieces = Math.max(1, Math.ceil((to - from) / sizeM));
    const size = (to - from) / pieces;
    for (let i = 0; i < pieces; i++) result.push({ start: from + i * size, size });
  }
  return result;
}

/**
 * Patches covering a rectangle: `corner` plus up to `lengthU` along the unit
 * vector `u` and `lengthV` along `v`, at most `sizeM` on a side, and divided
 * at the `cuts` that cross it.
 */
export function rectanglePatches(
  corner: Vec3,
  u: Vec3,
  v: Vec3,
  lengthU: number,
  lengthV: number,
  normal: Vec3,
  reflectance: number,
  sizeM: number,
  cuts: PatchCuts = NO_CUTS,
): Patch[] {
  const alongU = divisions(corner, u, lengthU, cuts, sizeM);
  const alongV = divisions(corner, v, lengthV, cuts, sizeM);
  const at = (a: number, b: number) => add(corner, add(scale(u, a), scale(v, b)));
  const patches: Patch[] = [];
  for (const { start: b0, size: dv } of alongV) {
    for (const { start: a0, size: du } of alongU) {
      const samples: Vec3[] = [];
      for (let sj = 0; sj < SAMPLES_PER_SIDE; sj++) {
        for (let si = 0; si < SAMPLES_PER_SIDE; si++) {
          samples.push(
            at(
              a0 + ((si + 0.5) / SAMPLES_PER_SIDE) * du,
              b0 + ((sj + 0.5) / SAMPLES_PER_SIDE) * dv,
            ),
          );
        }
      }
      patches.push({
        vertices: [at(a0, b0), at(a0 + du, b0), at(a0 + du, b0 + dv), at(a0, b0 + dv)],
        centre: at(a0 + du / 2, b0 + dv / 2),
        normal,
        area: du * dv,
        reflectance,
        sizeM: Math.max(du, dv),
        samples,
      });
    }
  }
  return patches;
}

/** A rectangular room's floor, ceiling and four walls as patches, facing in, divided at `cuts`. */
export function roomPatches(room: Room, sizeM: number, cuts: PatchCuts = NO_CUTS): Patch[] {
  const { width, depth, height, surfaces } = room;
  const [x0, z0] = [-width / 2, -depth / 2];
  const X = { x: 1, y: 0, z: 0 };
  const Y = { x: 0, y: 1, z: 0 };
  const Z = { x: 0, y: 0, z: 1 };
  const flip = (n: Vec3) => scale(n, -1);
  const floor = surfaces.floor.reflectance;
  const ceiling = surfaces.ceiling.reflectance;
  // Each wall as it's finished (ADR 0086).
  const wall = (name: RoomWall) => roomWallSurface(room, name).reflectance;
  const face = (
    corner: Vec3,
    u: Vec3,
    v: Vec3,
    lu: number,
    lv: number,
    normal: Vec3,
    reflectance: number,
  ) => rectanglePatches(corner, u, v, lu, lv, normal, reflectance, sizeM, cuts);
  return [
    ...face({ x: x0, y: 0, z: z0 }, X, Z, width, depth, Y, floor),
    ...face({ x: x0, y: height, z: z0 }, X, Z, width, depth, flip(Y), ceiling),
    ...face({ x: x0, y: 0, z: z0 }, Z, Y, depth, height, X, wall('wall-x-')),
    ...face({ x: -x0, y: 0, z: z0 }, Z, Y, depth, height, flip(X), wall('wall-x+')),
    ...face({ x: x0, y: 0, z: z0 }, X, Y, width, height, Z, wall('wall-z-')),
    ...face({ x: x0, y: 0, z: -z0 }, X, Y, width, height, flip(Z), wall('wall-z+')),
  ];
}

/** A box face this close to the floor rests on it: it neither receives nor sends light, in m. */
const ON_FLOOR_M = 1e-6;

/**
 * A furniture box's or interior wall's faces as patches, facing out, with its
 * reflectance (ADR 0063): the top, the four sides, and the bottom when it's
 * off the floor (a table top's underside). Faces square with the room are
 * divided at `cuts` (ADR 0083).
 */
export function boxPatches(blocker: Blocker, sizeM: number, cuts: PatchCuts = NO_CUTS): Patch[] {
  const { centre, half, yawRad, reflectance, sides } = blocker;
  // The box's own axes in the room: x across, y up, z front to back.
  const ax = rotateY({ x: 1, y: 0, z: 0 }, yawRad);
  const ay = { x: 0, y: 1, z: 0 };
  const az = rotateY({ x: 0, y: 0, z: 1 }, yawRad);
  const point = (x: number, y: number, z: number) =>
    add(centre, add(scale(ax, x), add(scale(ay, y), scale(az, z))));
  const neg = (v: Vec3) => scale(v, -1);
  const [hx, hy, hz] = [half.x, half.y, half.z];
  // A face across `sides.axis` reflects as that side is finished.
  const reflectanceOf = (normal: Vec3) => {
    if (!sides || Math.abs(normal[sides.axis]) < 0.5) return reflectance;
    return normal[sides.axis] < 0 ? sides.minus : sides.plus;
  };
  const face = (corner: Vec3, u: Vec3, v: Vec3, lu: number, lv: number, normal: Vec3) =>
    rectanglePatches(corner, u, v, lu, lv, normal, reflectanceOf(normal), sizeM, cuts);
  const faces = [
    face(point(-hx, hy, -hz), ax, az, 2 * hx, 2 * hz, ay),
    face(point(hx, -hy, -hz), az, ay, 2 * hz, 2 * hy, ax),
    face(point(-hx, -hy, -hz), az, ay, 2 * hz, 2 * hy, neg(ax)),
    face(point(-hx, -hy, hz), ax, ay, 2 * hx, 2 * hy, az),
    face(point(-hx, -hy, -hz), ax, ay, 2 * hx, 2 * hy, neg(az)),
  ];
  if (centre.y - hy > ON_FLOOR_M)
    faces.push(face(point(-hx, -hy, -hz), ax, az, 2 * hx, 2 * hz, neg(ay)));
  return faces.flat();
}
