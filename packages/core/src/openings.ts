// Openings in interior walls: doorways from the floor up (ADR 0085), and
// windows over a sill (ADR 0088), through a wall's thickness. Plain data and
// pure functions: keeping them inside their wall, and the boxes a wall with
// openings is made of, for the picture and the calculation alike.

import { clamp } from './math';
import type { Door, Room, Vec3, Wall, WallWindow } from './types';
import { assertFinite, assertPositive } from './validate';

/** A new door's width, in m: a usual interior door leaf with its frame. */
export const DOOR_WIDTH_M = 0.8;
/** A new door's height, in m: a usual interior door. */
export const DOOR_HEIGHT_M = 2;
/** The narrowest doorway, in m. */
export const MIN_DOOR_WIDTH_M = 0.3;
/** The lowest doorway, in m: a hatch. */
export const MIN_DOOR_HEIGHT_M = 0.5;
/** A new interior window's width, in m. */
export const WALL_WINDOW_WIDTH_M = 1.2;
/** A new interior window's height, in m. */
export const WALL_WINDOW_HEIGHT_M = 1;
/** A new interior window's sill, in m: above a kitchen worktop. */
export const WALL_WINDOW_SILL_M = 1;
/** The smallest side of an interior window, in m, as of a window in the room's walls. */
export const MIN_WALL_WINDOW_SIDE_M = 0.2;
/** A piece of wall thinner than this, above or below an opening, isn't worth drawing or blocking light with, in m. */
const MIN_PIECE_M = 1e-6;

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
 * Keeps windows inside a wall `length` long in `room`: each side at least
 * MIN_WALL_WINDOW_SIDE_M, no wider than the wall, the sill from the floor
 * up to where the smallest window still fits under the ceiling, the window
 * no taller than what's left above its sill, and wholly within the wall's length.
 */
export function constrainWallWindows(
  windows: readonly WallWindow[],
  length: number,
  room: Room,
): WallWindow[] {
  const smallest = Math.min(MIN_WALL_WINDOW_SIDE_M, length, room.height);
  return windows.map((window) => {
    const width = clamp(window.width, smallest, length);
    const sill = clamp(window.sill, 0, room.height - smallest);
    const height = clamp(window.height, smallest, room.height - sill);
    const reach = (length - width) / 2;
    return { ...window, offset: clamp(window.offset, -reach, reach), width, sill, height };
  });
}

/** An opening's span along its wall, from its centre (offset), and up it from the floor, in m. */
interface Span {
  readonly start: number;
  readonly end: number;
  readonly bottom: number;
  readonly top: number;
}

/** The wall's openings, doors and windows, as spans along it from its centre. */
function openingSpans(wall: Wall): Span[] {
  const span = (offset: number, width: number, bottom: number, top: number): Span => ({
    start: offset - width / 2,
    end: offset + width / 2,
    bottom,
    top,
  });
  return [
    ...wall.doors.map((door) => span(door.offset, door.width, 0, door.height)),
    ...wall.windows.map((w) => span(w.offset, w.width, w.sill, w.sill + w.height)),
  ];
}

/**
 * The boxes a wall is made of (ADR 0085, 0088): along it, between every
 * opening's sides, the heights no opening there takes, from the floor to the
 * ceiling, as boxes; neighbouring stretches with the same heights are one box.
 * So a wall without openings is one box, a doorway leaves a lintel over it,
 * and a window a piece below its sill and one above it.
 */
export function wallBoxes(wall: Wall, room: Room): Box[] {
  const { axis, position, length, thickness } = wall;
  const across = axis === 'x' ? 'z' : 'x';
  const centre = position[axis];
  const box = (start: number, end: number, bottom: number, top: number): Box => ({
    min: {
      x: 0,
      z: 0,
      [axis]: centre + start,
      [across]: position[across] - thickness / 2,
      y: bottom,
    },
    max: { x: 0, z: 0, [axis]: centre + end, [across]: position[across] + thickness / 2, y: top },
  });
  const spans = openingSpans(wall);
  const half = length / 2;
  const cuts = [...new Set([-half, half, ...spans.flatMap(({ start, end }) => [start, end])])]
    .filter((cut) => cut >= -half && cut <= half)
    .sort((a, b) => a - b);
  const boxes: Box[] = [];
  /** The pieces of the stretch being built: their heights, and where it started. */
  let open:
    { readonly start: number; readonly pieces: readonly (readonly [number, number])[] } | undefined;
  const close = (end: number) => {
    if (open)
      for (const [bottom, top] of open.pieces) boxes.push(box(open.start, end, bottom, top));
  };
  for (let k = 0; k + 1 < cuts.length; k++) {
    const [start, end] = [cuts[k]!, cuts[k + 1]!];
    const middle = (start + end) / 2;
    const here = spans.filter((span) => span.start < middle && span.end > middle);
    const pieces = solidPieces(here, room.height);
    if (!open || !samePieces(open.pieces, pieces)) {
      close(start);
      open = { start, pieces };
    }
  }
  close(half);
  return boxes;
}

/** The heights from the floor to `height` that none of `spans` takes, as [bottom, top] pairs. */
function solidPieces(spans: readonly Span[], height: number): [number, number][] {
  const pieces: [number, number][] = [];
  let from = 0;
  for (const { bottom, top } of [...spans].sort((a, b) => a.bottom - b.bottom)) {
    if (bottom - from >= MIN_PIECE_M) pieces.push([from, bottom]);
    from = Math.max(from, top);
  }
  if (height - from >= MIN_PIECE_M) pieces.push([from, height]);
  return pieces;
}

function samePieces(
  a: readonly (readonly [number, number])[],
  b: readonly (readonly [number, number])[],
): boolean {
  return (
    a.length === b.length && a.every(([bottom, top], k) => bottom === b[k]![0] && top === b[k]![1])
  );
}

/**
 * Where a new opening `width` wide goes along a wall, as its offset from the
 * wall's centre: the middle of the longest stretch no opening takes, so it
 * doesn't run into another.
 */
export function freeOffset(wall: Wall): number {
  const half = wall.length / 2;
  let [best, bestLength] = [0, -1];
  let from = -half;
  const spans = openingSpans(wall).sort((a, b) => a.start - b.start);
  for (const { start, end } of [...spans, { start: half, end: half }]) {
    if (start - from > bestLength) [best, bestLength] = [(from + start) / 2, start - from];
    from = Math.max(from, end);
  }
  return best;
}

/** Throws a RangeError naming the field if a door isn't valid. */
export function assertDoor(door: Door, name: string): void {
  assertFinite(`${name}.offset`, door.offset);
  assertPositive(`${name}.width`, door.width);
  assertPositive(`${name}.height`, door.height);
}

/** Throws a RangeError naming the field if an interior window isn't valid. */
export function assertWallWindow(window: WallWindow, name: string): void {
  assertFinite(`${name}.offset`, window.offset);
  assertPositive(`${name}.width`, window.width);
  assertFinite(`${name}.sill`, window.sill);
  assertPositive(`${name}.height`, window.height);
  if (!WALL_WINDOW_GLAZINGS.includes(window.glazing)) {
    throw new RangeError(`${name} has an unknown glazing "${String(window.glazing)}"`);
  }
}

/** The glazings an interior window can have: glass, or none. A solid one would just be wall. */
export const WALL_WINDOW_GLAZINGS: readonly WallWindow['glazing'][] = [
  'clear',
  'tinted',
  'frosted',
  'none',
];
