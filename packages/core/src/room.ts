import { constrainFurniture } from './furniture';
import { assertSurface, ROOM_WALLS } from './finishes';
import { constrainPosition } from './placement';
import { fitWallsToRoom } from './walls';
import { constrainWindow } from './windows';
import { fitZonesToRoom } from './zones';
import { constrainStair } from './stairs';
import type { Catalog, Room, Scene, Surface, SurfaceName } from './types';
import { assertPositive } from './validate';

/** A 5 × 4 × 2.7 m room with typical interior finishes. */
export const DEFAULT_ROOM: Room = {
  width: 5,
  depth: 4,
  height: 2.7,
  surfaces: {
    floor: { color: '#8a6a4a', reflectance: 0.3 },
    walls: { color: '#f2f0ec', reflectance: 0.8 },
    ceiling: { color: '#f7f6f3', reflectance: 0.85 },
  },
};

/** Room dimensions that can be changed together. */
export type RoomSize = Pick<Room, 'width' | 'depth' | 'height'>;

/** Resizes the room, moving luminaires, furniture, windows and walls back inside where they can be. */
export function resizeRoom(scene: Scene, size: Partial<RoomSize>, catalog: Catalog): Scene {
  const room = { ...scene.room, ...size };
  assertRoomSize(room);
  return {
    ...scene,
    room,
    luminaires: scene.luminaires.map((luminaire) => ({
      ...luminaire,
      position: constrainPosition(luminaire.position, catalog.get(luminaire.productId), room),
    })),
    furniture: scene.furniture.map((piece) => constrainFurniture(piece, room)),
    // A window stays on its wall as the wall moves, and shrinks if it no longer fits.
    windows: scene.windows.map((window) => constrainWindow(window, room)),
    // A wall against the room's own walls stays against them (ADR 0084).
    walls: fitWallsToRoom(scene.walls, scene.room, room),
    // A zone's side against the room's walls stays against them (ADR 0089).
    zones: fitZonesToRoom(scene.zones, scene.room, room),
    // A stair stays inside the room, and no taller than it.
    stairs: scene.stairs.map((stair) => constrainStair(stair, room)),
  };
}

/** Changes the finish of one surface. */
export function setSurface(scene: Scene, name: SurfaceName, patch: Partial<Surface>): Scene {
  const surface = { ...scene.room.surfaces[name], ...patch };
  assertSurface(name, surface);
  return {
    ...scene,
    room: { ...scene.room, surfaces: { ...scene.room.surfaces, [name]: surface } },
  };
}

/** Throws a RangeError naming the field if a room isn't valid. */
export function assertRoom(room: Room): void {
  assertRoomSize(room);
  for (const name of ['floor', 'walls', 'ceiling'] as const)
    assertSurface(name, room.surfaces[name]);
  for (const [name, surface] of Object.entries(room.wallFinishes ?? {})) {
    if (!(ROOM_WALLS as readonly string[]).includes(name)) {
      throw new RangeError(`room.wallFinishes has an unknown wall "${name}"`);
    }
    assertSurface(name, surface);
  }
}

function assertRoomSize(size: RoomSize): void {
  assertPositive('room.width', size.width);
  assertPositive('room.depth', size.depth);
  assertPositive('room.height', size.height);
}
