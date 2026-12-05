// Interior walls (ADR 0083): straight partitions from the floor to the ceiling
// that divide the room into spaces. Plain data and pure functions, as the
// other scene items are: adding, changing and copying walls, and keeping them
// inside the room.

import { clamp } from './math';
import type { FloorPoint, Room, Scene, Vec3, Wall, WallAxis } from './types';
import { assertFinite, assertPositive } from './validate';

/** A new wall's thickness, in m: a typical plastered brick or plasterboard partition. */
export const WALL_THICKNESS_M = 0.1;
/** The thinnest wall, in m: a single sheet of board on studs. */
export const MIN_WALL_THICKNESS_M = 0.05;
/** The thickest wall, in m: a load-bearing masonry wall. */
export const MAX_WALL_THICKNESS_M = 0.5;
/** The shortest wall, in m: a stub beside a doorway. */
export const MIN_WALL_LENGTH_M = 0.1;
/** How far a copied wall lands from its source, across it, in m: room for a corridor. */
const DUPLICATE_OFFSET_M = 1;

/** The other axis on the floor plan: the one a wall runs across. */
export function acrossAxis(axis: WallAxis): WallAxis {
  return axis === 'x' ? 'z' : 'x';
}

/** The room's extent along an axis of the floor plan, in m. */
export function roomExtent(room: Room, axis: WallAxis): number {
  return axis === 'x' ? room.width : room.depth;
}

/** The box a wall fills: its footprint, from the floor to the ceiling. */
export function wallBounds(wall: Wall, room: Room): { min: Vec3; max: Vec3 } {
  const halfX = (wall.axis === 'x' ? wall.length : wall.thickness) / 2;
  const halfZ = (wall.axis === 'z' ? wall.length : wall.thickness) / 2;
  const { x, z } = wall.position;
  return {
    min: { x: x - halfX, y: 0, z: z - halfZ },
    max: { x: x + halfX, y: room.height, z: z + halfZ },
  };
}

/**
 * Keeps a wall where it can be: its thickness within MIN_WALL_THICKNESS_M–
 * MAX_WALL_THICKNESS_M, its length from MIN_WALL_LENGTH_M up to the room's
 * extent along it, on the floor, and its whole footprint inside the room.
 */
export function constrainWall(wall: Wall, room: Room): Wall {
  const across = acrossAxis(wall.axis);
  const thickness = Math.min(
    clamp(wall.thickness, MIN_WALL_THICKNESS_M, MAX_WALL_THICKNESS_M),
    roomExtent(room, across),
  );
  const length = clamp(wall.length, MIN_WALL_LENGTH_M, roomExtent(room, wall.axis));
  const inside = (value: number, half: number, axis: WallAxis) => {
    const limit = roomExtent(room, axis) / 2 - half;
    return clamp(value, -limit, limit);
  };
  const position = {
    ...wall.position,
    y: 0,
    [wall.axis]: inside(wall.position[wall.axis], length / 2, wall.axis),
    [across]: inside(wall.position[across], thickness / 2, across),
  };
  return { ...wall, thickness, length, position };
}

/**
 * Adds a wall running along `axis` across the whole room, through the floor
 * point `at` (the room centre without it): the room split in two.
 */
export function addWall(scene: Scene, id: string, axis: WallAxis = 'x', at?: FloorPoint): Scene {
  const wall = constrainWall(
    {
      id,
      axis,
      position: { x: at?.x ?? 0, y: 0, z: at?.z ?? 0, [axis]: 0 },
      length: roomExtent(scene.room, axis),
      thickness: WALL_THICKNESS_M,
    },
    scene.room,
  );
  assertWall(wall);
  return { ...scene, walls: [...scene.walls, wall] };
}

/** The wall fields a host may change. */
export type WallPatch = Partial<Omit<Wall, 'id'>>;

/** Applies `patch` to one wall, then keeps it inside the room (see constrainWall). */
export function updateWall(scene: Scene, id: string, patch: WallPatch): Scene {
  const current = scene.walls.find((w) => w.id === id);
  if (!current) throw new Error(`Unknown wall "${id}"`);
  const next = { ...current, ...patch };
  assertWall(next);
  const constrained = constrainWall(next, scene.room);
  return { ...scene, walls: scene.walls.map((w) => (w.id === id ? constrained : w)) };
}

/** A copy of `source` with id `id`, DUPLICATE_OFFSET_M across from it, kept inside the room. */
export function copyWall(source: Wall, id: string, room: Room): Wall {
  const across = acrossAxis(source.axis);
  const position = { ...source.position, [across]: source.position[across] + DUPLICATE_OFFSET_M };
  return constrainWall({ ...source, id, position }, room);
}

/** Throws a RangeError naming the field if a wall isn't valid. */
export function assertWall(wall: Wall): void {
  const name = `wall "${wall.id}"`;
  if (wall.axis !== 'x' && wall.axis !== 'z') {
    throw new RangeError(`${name} has an unknown axis "${String(wall.axis)}"`);
  }
  for (const axis of ['x', 'y', 'z'] as const) {
    assertFinite(`${name} position.${axis}`, wall.position[axis]);
  }
  assertPositive(`${name} length`, wall.length);
  assertPositive(`${name} thickness`, wall.thickness);
}
