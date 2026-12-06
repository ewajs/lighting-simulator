// Zones of the floor plan (ADR 0089): named rectangles such as a kitchen or a
// patio, each with its own floor, the room's walls along it finished on their
// own, and, open to the sky, no ceiling. Plain data and pure functions:
// adding, changing and copying zones, fitting one between the walls, and what
// the picture and the calculation read from them.

import type { PatchCuts } from './analysis/patches';
import { assertSurface } from './finishes';
import { clamp } from './math';
import type {
  FloorPoint,
  Room,
  RoomWall,
  RoomWindow,
  Scene,
  Surface,
  Vec3,
  Wall,
  Zone,
} from './types';
import { assertFinite, assertPositive } from './validate';
import { roomExtent } from './walls';

/** The narrowest zone, in m: a passage. */
export const MIN_ZONE_SIDE_M = 0.3;
/** How far a copied zone lands from its source, along x beyond its own width, in m. */
const DUPLICATE_GAP_M = 0.2;
/**
 * A zone's side this close to one of the room's walls is along it, in m:
 * rounding, as when it's fitted between the walls.
 */
const ALONG_WALL_M = 1e-3;

/** The zone fields a host may change. */
export type ZonePatch = Partial<Omit<Zone, 'id'>>;

/** Keeps a zone where it can be: each side from MIN_ZONE_SIDE_M to the room's, on the floor, inside the room. */
export function constrainZone(zone: Zone, room: Room): Zone {
  const width = clamp(zone.width, Math.min(MIN_ZONE_SIDE_M, room.width), room.width);
  const depth = clamp(zone.depth, Math.min(MIN_ZONE_SIDE_M, room.depth), room.depth);
  const inside = (value: number, side: number, extent: number) =>
    clamp(value, -(extent - side) / 2, (extent - side) / 2);
  const position = {
    x: inside(zone.position.x, width, room.width),
    y: 0,
    z: inside(zone.position.z, depth, room.depth),
  };
  return { ...zone, width, depth, position };
}

/**
 * The rectangle between the walls around a floor point: from it, out to the
 * nearest wall each way, an interior wall's face or the room's own wall. In a
 * room the walls enclose, that's the room.
 */
export function fitZone(
  point: FloorPoint,
  scene: Pick<Scene, 'room' | 'walls'>,
): Pick<Zone, 'position' | 'width' | 'depth'> {
  const { room, walls } = scene;
  const reach = (axis: 'x' | 'z', sign: 1 | -1) => {
    const other = axis === 'x' ? 'z' : 'x';
    let stop = (sign * roomExtent(room, axis)) / 2;
    for (const wall of blocking(walls, axis, point[other])) {
      const face = wall.position[axis] - (sign * wall.thickness) / 2;
      if (sign * (face - point[axis]) >= 0 && sign * (stop - face) > 0) stop = face;
    }
    return stop;
  };
  const [x0, x1, z0, z1] = [reach('x', -1), reach('x', 1), reach('z', -1), reach('z', 1)];
  return {
    position: { x: (x0 + x1) / 2, y: 0, z: (z0 + z1) / 2 },
    width: x1 - x0,
    depth: z1 - z0,
  };
}

/** The walls across `axis` that reach `at` on the other axis: those a line along `axis` there meets. */
function blocking(walls: readonly Wall[], axis: 'x' | 'z', at: number): Wall[] {
  return walls.filter(
    (wall) => wall.axis !== axis && Math.abs(wall.position[wall.axis] - at) <= wall.length / 2,
  );
}

/**
 * Adds a zone with id `id` fitted between the walls around `at` (the room's
 * centre without it), with `fields` over the defaults: no name, a ceiling,
 * the room's finishes.
 */
export function addZone(
  scene: Scene,
  id: string,
  { at, ...fields }: ZonePatch & { readonly at?: FloorPoint } = {},
): Scene {
  const zone = constrainZone(
    { id, name: '', open: false, ...fitZone(at ?? { x: 0, z: 0 }, scene), ...fields },
    scene.room,
  );
  assertZone(zone);
  return { ...scene, zones: [...scene.zones, zone] };
}

/** A change to a zone: any field, and `floor` or `walls` null to go back to the room's. */
export type ZoneUpdate = Omit<ZonePatch, 'floor' | 'walls'> & {
  readonly floor?: Surface | null;
  readonly walls?: Surface | null;
};

/** Applies `patch` to one zone, then keeps it inside the room. */
export function updateZone(scene: Scene, id: string, patch: ZoneUpdate): Scene {
  const current = scene.zones.find((z) => z.id === id);
  if (!current) throw new Error(`Unknown zone "${id}"`);
  const { floor, walls, ...rest } = patch;
  const next: Record<string, unknown> = { ...current, ...rest };
  if (floor !== undefined) next.floor = floor ?? undefined;
  if (walls !== undefined) next.walls = walls ?? undefined;
  for (const key of ['floor', 'walls']) if (next[key] === undefined) delete next[key];
  const zone = constrainZone(next as unknown as Zone, scene.room);
  assertZone(zone);
  return { ...scene, zones: scene.zones.map((z) => (z.id === id ? zone : z)) };
}

/** A copy of `source` with id `id`, beside it along x, kept inside the room. */
export function copyZone(source: Zone, id: string, room: Room): Zone {
  const x = source.position.x + source.width + DUPLICATE_GAP_M;
  return constrainZone({ ...source, id, position: { ...source.position, x } }, room);
}

/**
 * The zones of a room resized from `before` to `after`: a side against one
 * of the room's walls stays against it, so a zone along the room's edge
 * grows or shrinks with it; the others stay where they are, inside the room.
 */
export function fitZonesToRoom(zones: readonly Zone[], before: Room, after: Room): Zone[] {
  return zones.map((zone) => {
    const { x0, x1, z0, z1 } = zoneBounds(zone);
    const keep = (side: number, wall: number, moved: number) =>
      Math.abs(side - wall) <= ALONG_WALL_M ? moved : side;
    const [w, d, w2, d2] = [before.width / 2, before.depth / 2, after.width / 2, after.depth / 2];
    const [a0, a1] = [keep(x0, -w, -w2), keep(x1, w, w2)];
    const [b0, b1] = [keep(z0, -d, -d2), keep(z1, d, d2)];
    const position = { x: (a0 + a1) / 2, y: 0, z: (b0 + b1) / 2 };
    return constrainZone({ ...zone, position, width: a1 - a0, depth: b1 - b0 }, after);
  });
}

/** Throws a RangeError naming the field if a zone isn't valid. */
export function assertZone(zone: Zone): void {
  const name = `zone "${zone.id}"`;
  if (typeof zone.name !== 'string') throw new RangeError(`${name} name must be text`);
  for (const axis of ['x', 'y', 'z'] as const) {
    assertFinite(`${name} position.${axis}`, zone.position[axis]);
  }
  assertPositive(`${name} width`, zone.width);
  assertPositive(`${name} depth`, zone.depth);
  if (typeof zone.open !== 'boolean') throw new RangeError(`${name} open must be true or false`);
  if (zone.floor) assertSurface(`${name} floor`, zone.floor);
  if (zone.walls) assertSurface(`${name} walls`, zone.walls);
}

/** A zone's extent on the floor plan, in m. */
export function zoneBounds(zone: Zone): { x0: number; x1: number; z0: number; z1: number } {
  const { position, width, depth } = zone;
  return {
    x0: position.x - width / 2,
    x1: position.x + width / 2,
    z0: position.z - depth / 2,
    z1: position.z + depth / 2,
  };
}

/** Whether a floor point is in a zone, edges included. */
export function inZone(point: FloorPoint, zone: Zone): boolean {
  const { x0, x1, z0, z1 } = zoneBounds(zone);
  return point.x >= x0 && point.x <= x1 && point.z >= z0 && point.z <= z1;
}

/** The room's own walls a zone runs along: those its sides are against. */
export function zoneRoomWalls(zone: Zone, room: Room): RoomWall[] {
  const { x0, x1, z0, z1 } = zoneBounds(zone);
  const [w, d] = [room.width / 2, room.depth / 2];
  const against = (side: number, wall: number) => Math.abs(side - wall) <= ALONG_WALL_M;
  return [
    ...(against(x0, -w) ? ['wall-x-' as const] : []),
    ...(against(x1, w) ? ['wall-x+' as const] : []),
    ...(against(z0, -d) ? ['wall-z-' as const] : []),
    ...(against(z1, d) ? ['wall-z+' as const] : []),
  ];
}

/**
 * The zones open to the sky as openings in the ceiling (ADR 0089): windows
 * with no glass, so daylight comes in through them and the room's light
 * leaves, and the ceiling has a hole there, as with a skylight (ADR 0078).
 * Their ids start with `zone:`.
 */
export function zoneOpenings(scene: Pick<Scene, 'room' | 'zones'>): RoomWindow[] {
  return scene.zones
    .filter((zone) => zone.open)
    .map((zone) => ({
      id: `zone:${zone.id}`,
      surface: 'ceiling',
      position: { x: zone.position.x, y: scene.room.height, z: zone.position.z },
      width: zone.width,
      height: zone.depth,
      glazing: 'none',
      covering: 'none',
    }));
}

/** Where patches are cut so none reaches across a zone's edge, which may change its reflectance. */
export function zoneCuts(zones: readonly Zone[]): PatchCuts {
  return {
    x: zones.flatMap((zone) => [
      zone.position.x - zone.width / 2,
      zone.position.x + zone.width / 2,
    ]),
    z: zones.flatMap((zone) => [
      zone.position.z - zone.depth / 2,
      zone.position.z + zone.depth / 2,
    ]),
  };
}

/** Closer than this to the floor or a wall, in m, a point is on it. */
const ON_SURFACE_M = 1e-6;

/**
 * How a point of the room's shell facing `normal` is finished, if a zone
 * finishes it unlike the room (ADR 0089): on the floor, the last zone over
 * it with a floor of its own; on one of the room's walls, the last zone
 * along that wall, beside the point, with walls of its own.
 */
export function zoneSurfaceAt(
  point: Vec3,
  normal: Vec3,
  scene: Pick<Scene, 'room' | 'zones'>,
): Surface | undefined {
  const { room, zones } = scene;
  const at = { x: point.x, z: point.z };
  if (normal.y > 0.5 && Math.abs(point.y) <= ON_SURFACE_M) {
    return lastOf(zones, (zone) => !!zone.floor && inZone(at, zone))?.floor;
  }
  const wall = roomWallFacing(point, normal, room);
  if (!wall) return undefined;
  return lastOf(
    zones,
    (zone) => !!zone.walls && inZone(at, zone) && zoneRoomWalls(zone, room).includes(wall),
  )?.walls;
}

/** The last zone that `test` accepts: later zones lie over earlier ones. */
function lastOf(zones: readonly Zone[], test: (zone: Zone) => boolean): Zone | undefined {
  for (let k = zones.length - 1; k >= 0; k--) if (test(zones[k]!)) return zones[k];
  return undefined;
}

/** Which of the room's walls a point facing `normal` is on, if any. */
function roomWallFacing(point: Vec3, normal: Vec3, room: Room): RoomWall | undefined {
  const [w, d] = [room.width / 2, room.depth / 2];
  const on = (value: number, wall: number) => Math.abs(value - wall) <= ON_SURFACE_M;
  if (normal.x > 0.5 && on(point.x, -w)) return 'wall-x-';
  if (normal.x < -0.5 && on(point.x, w)) return 'wall-x+';
  if (normal.z > 0.5 && on(point.z, -d)) return 'wall-z-';
  if (normal.z < -0.5 && on(point.z, d)) return 'wall-z+';
  return undefined;
}
