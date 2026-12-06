// Stairs (ADR 0090): straight flights of steps, solid underneath, rising
// from the floor towards one of the four sides. Plain data and pure
// functions, as the other scene items are: adding, changing and copying
// stairs, keeping them inside the room, and the boxes a flight is made of,
// for the picture and the calculation alike.

import { assertSurface } from './finishes';
import { clamp } from './math';
import type { Box } from './openings';
import type { FloorPoint, Room, Scene, Stair, StairDirection, Surface } from './types';
import { assertFinite, assertPositive } from './validate';

/** A comfortable riser, in m: what the number of steps aims for (about 17–18 cm in building codes). */
export const RISER_M = 0.175;
/** A comfortable tread, in m, for a new stair's run (Blondel: 2 risers + 1 tread ≈ 63 cm). */
export const TREAD_M = 0.28;
/** A new stair's width, in m. */
export const STAIR_WIDTH_M = 0.9;
/** The narrowest stair, in m. */
export const MIN_STAIR_WIDTH_M = 0.5;
/** The shortest run, in m. */
export const MIN_STAIR_LENGTH_M = 0.5;
/** The lowest stair, in m: two small steps. */
export const MIN_STAIR_HEIGHT_M = 0.3;
/** The four ways a stair can rise, in the order the inspector offers them. */
export const STAIR_DIRECTIONS: readonly StairDirection[] = ['x+', 'x-', 'z-', 'z+'];
/** How far beside its source a copied stair lands, across its run beyond its width, in m. */
const DUPLICATE_GAP_M = 0.2;
/** A stair's finish when it has none of its own: a light concrete or stone. */
export const STAIR_FINISH: Surface = { color: '#c9c4bb', reflectance: 0.45 };

/** The axis a stair's run goes along, and +1 or −1 for which way it rises. */
function runOf(direction: StairDirection): { axis: 'x' | 'z'; sign: 1 | -1 } {
  return { axis: direction[0] as 'x' | 'z', sign: direction[1] === '+' ? 1 : -1 };
}

/** A stair's footprint on the floor plan: its size along x and along z, in m. */
export function stairFootprint(stair: Pick<Stair, 'direction' | 'width' | 'length'>): {
  x: number;
  z: number;
} {
  return runOf(stair.direction).axis === 'x'
    ? { x: stair.length, z: stair.width }
    : { x: stair.width, z: stair.length };
}

/** How many steps a stair has: as many as keep each riser near RISER_M, two at least. */
export function stairSteps(stair: Pick<Stair, 'height'>): number {
  return Math.max(2, Math.round(stair.height / RISER_M));
}

/**
 * The boxes a stair is made of: one per step, from the floor up to its
 * tread, so together they're solid underneath. The first step is at the low
 * end; each rises by the height over the steps and runs the length over them.
 */
export function stairBoxes(stair: Stair): Box[] {
  const steps = stairSteps(stair);
  const { axis, sign } = runOf(stair.direction);
  const across = axis === 'x' ? 'z' : 'x';
  const [riser, tread] = [stair.height / steps, stair.length / steps];
  const start = stair.position[axis] - (sign * stair.length) / 2;
  const [low, high] = [
    stair.position[across] - stair.width / 2,
    stair.position[across] + stair.width / 2,
  ];
  return Array.from({ length: steps }, (_, k) => {
    const [a, b] = [start + sign * k * tread, start + sign * (k + 1) * tread];
    return {
      min: { x: 0, z: 0, [axis]: Math.min(a, b), [across]: low, y: 0 },
      max: { x: 0, z: 0, [axis]: Math.max(a, b), [across]: high, y: (k + 1) * riser },
    };
  });
}

/**
 * Keeps a stair where it can be: its width, length and height in range and
 * no bigger than the room, on the floor, its footprint inside the room.
 */
export function constrainStair(stair: Stair, room: Room): Stair {
  const { axis } = runOf(stair.direction);
  const along = axis === 'x' ? room.width : room.depth;
  const across = axis === 'x' ? room.depth : room.width;
  const width = clamp(stair.width, Math.min(MIN_STAIR_WIDTH_M, across), across);
  const length = clamp(stair.length, Math.min(MIN_STAIR_LENGTH_M, along), along);
  const height = clamp(stair.height, Math.min(MIN_STAIR_HEIGHT_M, room.height), room.height);
  const footprint = stairFootprint({ direction: stair.direction, width, length });
  const inside = (value: number, side: number, extent: number) =>
    clamp(value, -(extent - side) / 2, (extent - side) / 2);
  const position = {
    x: inside(stair.position.x, footprint.x, room.width),
    y: 0,
    z: inside(stair.position.z, footprint.z, room.depth),
  };
  return { ...stair, width, length, height, position };
}

/** The stair fields a host may change. */
export type StairPatch = Partial<Omit<Stair, 'id'>>;

/**
 * Adds a stair with id `id`, centred on the floor point `at` (the room's
 * centre without it): rising towards +x up to the ceiling, with as many
 * comfortable steps as that takes. `fields` replace the defaults.
 */
export function addStair(
  scene: Scene,
  id: string,
  { at, ...fields }: StairPatch & { readonly at?: FloorPoint } = {},
): Scene {
  const height = fields.height ?? scene.room.height;
  const stair = constrainStair(
    {
      id,
      position: { x: at?.x ?? 0, y: 0, z: at?.z ?? 0 },
      direction: 'x+',
      width: STAIR_WIDTH_M,
      length: stairSteps({ height }) * TREAD_M,
      height,
      ...fields,
    },
    scene.room,
  );
  assertStair(stair);
  return { ...scene, stairs: [...scene.stairs, stair] };
}

/**
 * A change to a stair: any field; `finish` changes some of the finish's
 * fields, or null goes back to the default.
 */
export type StairUpdate = Omit<StairPatch, 'finish'> & {
  readonly finish?: Partial<Surface> | null;
};

/** Applies `patch` to one stair, then keeps it inside the room. */
export function updateStair(scene: Scene, id: string, patch: StairUpdate): Scene {
  const current = scene.stairs.find((s) => s.id === id);
  if (!current) throw new Error(`Unknown stair "${id}"`);
  const { finish, ...rest } = patch;
  const next: Stair = { ...current, ...rest };
  const finished =
    finish === undefined
      ? next
      : finish === null
        ? withoutFinish(next)
        : { ...next, finish: { ...stairFinish(next), ...finish } };
  const stair = constrainStair(finished, scene.room);
  assertStair(stair);
  return { ...scene, stairs: scene.stairs.map((s) => (s.id === id ? stair : s)) };
}

function withoutFinish(stair: Stair): Stair {
  const copy: { -readonly [K in keyof Stair]?: Stair[K] } = { ...stair };
  delete copy.finish;
  return copy as Stair;
}

/** How a stair is finished: its own finish, or STAIR_FINISH. */
export function stairFinish(stair: Stair): Surface {
  return stair.finish ?? STAIR_FINISH;
}

/** A copy of `source` with id `id`, beside it across its run, kept inside the room. */
export function copyStair(source: Stair, id: string, room: Room): Stair {
  const across = runOf(source.direction).axis === 'x' ? 'z' : 'x';
  const step = source.width + DUPLICATE_GAP_M;
  const position = { ...source.position, [across]: source.position[across] + step };
  return constrainStair({ ...source, id, position }, room);
}

/** Throws a RangeError naming the field if a stair isn't valid. */
export function assertStair(stair: Stair): void {
  const name = `stair "${stair.id}"`;
  if (!STAIR_DIRECTIONS.includes(stair.direction)) {
    throw new RangeError(`${name} has an unknown direction "${String(stair.direction)}"`);
  }
  for (const axis of ['x', 'y', 'z'] as const) {
    assertFinite(`${name} position.${axis}`, stair.position[axis]);
  }
  assertPositive(`${name} width`, stair.width);
  assertPositive(`${name} length`, stair.length);
  assertPositive(`${name} height`, stair.height);
  if (stair.finish) assertSurface(`${name} finish`, stair.finish);
}
