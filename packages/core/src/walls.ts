// Interior walls (ADR 0083): straight partitions from the floor to the ceiling
// that divide the room into spaces. Plain data and pure functions, as the
// other scene items are: adding, changing and copying walls, keeping them
// inside the room, and the walls joined to one following it (ADR 0084).

import { assertDoor, assertWallWindow, constrainDoors, constrainWallWindows } from './openings';
import { assertSurface, WALL_FACES } from './finishes';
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
/** How close counts as touching, in m: rounding, not a gap anyone could see. */
const JOIN_EPSILON_M = 1e-6;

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
 * extent along it, on the floor, its whole footprint inside the room, and its
 * doors and windows inside it (`constrainDoors`, `constrainWallWindows`).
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
  return {
    ...wall,
    thickness,
    length,
    position,
    doors: constrainDoors(wall.doors, length, room),
    windows: constrainWallWindows(wall.windows, length, room),
  };
}

/** The wall fields a host may change. */
export type WallPatch = Partial<Omit<Wall, 'id'>>;

/**
 * A new wall's starting fields. `at` is a floor point it goes through;
 * without it, the room centre. The other fields apply as in an update, so a
 * `position` overrides `at`.
 */
export type AddWallOptions = WallPatch & { readonly at?: FloorPoint };

/**
 * Adds a wall running along `axis` across the whole room, through the floor
 * point `at` (the room centre without it): the room split in two. Other
 * fields given replace the defaults, e.g. a drawn wall's length and place.
 */
export function addWall(
  scene: Scene,
  id: string,
  axis: WallAxis = 'x',
  { at, ...fields }: AddWallOptions = {},
): Scene {
  const wall = constrainWall(
    {
      id,
      axis,
      position: { x: at?.x ?? 0, y: 0, z: at?.z ?? 0, [axis]: 0 },
      length: roomExtent(scene.room, axis),
      thickness: WALL_THICKNESS_M,
      doors: [],
      windows: [],
      ...fields,
    },
    scene.room,
  );
  assertWall(wall);
  return { ...scene, walls: [...scene.walls, wall] };
}

/**
 * Applies `patch` to one wall, then keeps it inside the room (see
 * constrainWall). When it moves across itself, the walls joined to it follow
 * (`followWall`), except those in `together`, which move with it in the same
 * gesture.
 */
export function updateWall(
  scene: Scene,
  id: string,
  patch: WallPatch,
  together: readonly string[] = [id],
): Scene {
  const current = scene.walls.find((w) => w.id === id);
  if (!current) throw new Error(`Unknown wall "${id}"`);
  const next = { ...current, ...patch };
  assertWall(next);
  const moved = constrainWall(next, scene.room);
  const across = acrossAxis(current.axis);
  const shift = moved.axis === current.axis ? moved.position[across] - current.position[across] : 0;
  const walls = scene.walls.map((w) => {
    if (w.id === id) return moved;
    if (shift === 0 || together.includes(w.id)) return w;
    return followWall(w, current, shift, scene.room);
  });
  return { ...scene, walls };
}

/**
 * Which ends of `wall` meet `other` (ADR 0084): a wall at right angles to it
 * whose end lies within its thickness, beside its length. A wall drawn to
 * another ends on its centre line or flush with its far face, so both count.
 */
export function joinedEnds(wall: Wall, other: Wall): ('start' | 'end')[] {
  if (wall.axis === other.axis) return [];
  const along = wall.axis;
  const across = other.axis;
  // Where the wall's line crosses the other's length, the other's ends included.
  const reach = other.length / 2 + wall.thickness / 2 + JOIN_EPSILON_M;
  if (Math.abs(wall.position[across] - other.position[across]) > reach) return [];
  const band = other.thickness / 2 + JOIN_EPSILON_M;
  const ends: ('start' | 'end')[] = [];
  const [start, end] = wallEnds(wall);
  if (Math.abs(start - other.position[along]) <= band) ends.push('start');
  if (Math.abs(end - other.position[along]) <= band) ends.push('end');
  return ends;
}

/**
 * `wall` after `moved` (as it was) shifted by `shift` m across itself: the
 * ends of `wall` that met it move as far, so the two stay joined, and the
 * wall's other end stays put. A wall not joined to it is returned as it is.
 */
export function followWall(wall: Wall, moved: Wall, shift: number, room: Room): Wall {
  const joined = joinedEnds(wall, moved);
  if (joined.length === 0) return wall;
  let [start, end] = wallEnds(wall);
  if (joined.includes('start')) start += shift;
  if (joined.includes('end')) end += shift;
  return withEnds(wall, start, end, room);
}

/**
 * The walls after the room is resized from `before` to `after`: an end
 * against one of the room's own walls stays against it as it moves, so a wall
 * from wall to wall still spans the room. Every wall is then kept inside.
 */
export function fitWallsToRoom(walls: readonly Wall[], before: Room, after: Room): Wall[] {
  return walls.map((wall) => {
    const half = roomExtent(before, wall.axis) / 2;
    const newHalf = roomExtent(after, wall.axis) / 2;
    let [start, end] = wallEnds(wall);
    if (Math.abs(start + half) <= JOIN_EPSILON_M) start = -newHalf;
    if (Math.abs(end - half) <= JOIN_EPSILON_M) end = newHalf;
    return withEnds(wall, start, end, after);
  });
}

/** Where a wall starts and ends along its axis, the lower first, in m. */
export function wallEnds(wall: Wall): [number, number] {
  const centre = wall.position[wall.axis];
  return [centre - wall.length / 2, centre + wall.length / 2];
}

/**
 * `wall` reaching from `start` to `end` along its axis, kept inside the room.
 * Its doors and windows stay where they are in the room, as its ends move around them.
 */
function withEnds(wall: Wall, start: number, end: number, room: Room): Wall {
  const [low, high] = start <= end ? [start, end] : [end, start];
  const centre = (low + high) / 2;
  const moved = centre - wall.position[wall.axis];
  const position = { ...wall.position, [wall.axis]: centre };
  const doors = wall.doors.map((door) => ({ ...door, offset: door.offset - moved }));
  const windows = wall.windows.map((window) => ({ ...window, offset: window.offset - moved }));
  return constrainWall({ ...wall, position, length: high - low, doors, windows }, room);
}

/** One side of a wall: where its face is, and where the space beyond it ends, across it, in m. */
export interface WallSide {
  readonly face: number;
  readonly stop: number;
}

/**
 * The spaces either side of a wall, at its middle (ADR 0084): from each face
 * to the nearest parallel wall beside its middle, or to the room's own wall.
 * `before` is towards −x or −z, `after` towards +x or +z.
 */
export function wallSides(
  wall: Wall,
  walls: readonly Wall[],
  room: Room,
): { before: WallSide; after: WallSide } {
  const { axis, position } = wall;
  const across = acrossAxis(axis);
  const side = (sign: 1 | -1): WallSide => {
    const face = position[across] + (sign * wall.thickness) / 2;
    let stop = (sign * roomExtent(room, across)) / 2;
    for (const other of walls) {
      if (other.id === wall.id || other.axis !== axis) continue;
      // Only a wall beside this one's middle bounds the space there.
      if (Math.abs(other.position[axis] - position[axis]) > other.length / 2) continue;
      const otherFace = other.position[across] - (sign * other.thickness) / 2;
      if (sign * (otherFace - face) >= 0 && sign * (stop - otherFace) > 0) stop = otherFace;
    }
    return { face, stop };
  };
  return { before: side(-1), after: side(1) };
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
  wall.doors.forEach((door, k) => assertDoor(door, `${name} doors[${k}]`));
  wall.windows.forEach((window, k) => assertWallWindow(window, `${name} windows[${k}]`));
  for (const [face, surface] of Object.entries(wall.finishes ?? {})) {
    if (!(WALL_FACES as readonly string[]).includes(face)) {
      throw new RangeError(`${name} has an unknown face "${face}"`);
    }
    assertSurface(`${name} ${face}`, surface);
  }
}
