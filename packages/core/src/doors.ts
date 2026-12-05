// Doorways in interior walls (ADR 0085): openings from the floor up, through
// a wall's thickness. Plain data and pure functions: keeping doors inside
// their wall, and the boxes a wall with doorways is made of, for the picture
// and the calculation alike.

import { clamp } from './math';
import type { Door, Room, Vec3, Wall } from './types';
import { assertFinite, assertPositive } from './validate';

/** A new door's width, in m: a usual interior door leaf with its frame. */
export const DOOR_WIDTH_M = 0.8;
/** A new door's height, in m: a usual interior door. */
export const DOOR_HEIGHT_M = 2;
/** The narrowest doorway, in m. */
export const MIN_DOOR_WIDTH_M = 0.3;
/** The lowest doorway, in m: a hatch. */
export const MIN_DOOR_HEIGHT_M = 0.5;
/** A lintel thinner than this isn't worth drawing or blocking light with, in m. */
const MIN_LINTEL_M = 1e-6;

/** An axis-aligned box in the room, in m. */
export interface Box {
  readonly min: Vec3;
  readonly max: Vec3;
}

/**
 * Keeps doors inside a wall `length` long in `room`: each at least
 * MIN_DOOR_WIDTH_M wide and no wider than the wall, from MIN_DOOR_HEIGHT_M up
 * to the room's height, and wholly within the wall's length. Doors may
 * overlap: together they make one wider opening.
 */
export function constrainDoors(doors: readonly Door[], length: number, room: Room): Door[] {
  return doors.map((door) => {
    const width = clamp(door.width, Math.min(MIN_DOOR_WIDTH_M, length), length);
    const height = clamp(door.height, Math.min(MIN_DOOR_HEIGHT_M, room.height), room.height);
    const reach = (length - width) / 2;
    return { offset: clamp(door.offset, -reach, reach), width, height };
  });
}

/**
 * The boxes a wall is made of (ADR 0085): its stretches between doorways,
 * from the floor to the ceiling, and a lintel over each doorway lower than
 * the ceiling. A wall without doors is one box.
 */
export function wallBoxes(wall: Wall, room: Room): Box[] {
  const { axis, position, length, thickness } = wall;
  const across = axis === 'x' ? 'z' : 'x';
  const box = (start: number, end: number, bottom: number): Box => ({
    min: { x: 0, z: 0, [axis]: start, [across]: position[across] - thickness / 2, y: bottom },
    max: { x: 0, z: 0, [axis]: end, [across]: position[across] + thickness / 2, y: room.height },
  });
  const centre = position[axis];
  // The doorways along the wall, merged where they overlap.
  const openings = wall.doors
    .map((door) => [centre + door.offset - door.width / 2, centre + door.offset + door.width / 2])
    .sort((a, b) => a[0]! - b[0]!);
  const boxes: Box[] = [];
  let from = centre - length / 2;
  for (const [start, end] of openings) {
    if (start! > from) boxes.push(box(from, start!, 0));
    from = Math.max(from, end!);
  }
  if (centre + length / 2 > from) boxes.push(box(from, centre + length / 2, 0));
  for (const door of wall.doors) {
    if (room.height - door.height < MIN_LINTEL_M) continue;
    const middle = centre + door.offset;
    boxes.push(box(middle - door.width / 2, middle + door.width / 2, door.height));
  }
  return boxes;
}

/** Throws a RangeError naming the field if a door isn't valid. */
export function assertDoor(door: Door, name: string): void {
  assertFinite(`${name}.offset`, door.offset);
  assertPositive(`${name}.width`, door.width);
  assertPositive(`${name}.height`, door.height);
}
