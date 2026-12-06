// How the walls are finished (ADR 0086): each of the room's own walls and each
// face of an interior wall may have its own colour, reflectance or texture,
// and otherwise takes the room's walls'. Plain data and pure functions, read
// by the calculation and the picture alike.

import type { Room, RoomWall, Scene, Surface, Wall, WallFace } from './types';
import { assertHexColor, assertInRange } from './validate';

/** The room's own walls, in the order the calculation lists them. */
export const ROOM_WALLS: readonly RoomWall[] = ['wall-x-', 'wall-x+', 'wall-z-', 'wall-z+'];

/** An interior wall's two long faces. */
export const WALL_FACES: readonly WallFace[] = ['before', 'after'];

/** How one of the room's own walls is finished: its own finish, or the room's walls'. */
export function roomWallSurface(room: Room, wall: RoomWall): Surface {
  return room.wallFinishes?.[wall] ?? room.surfaces.walls;
}

/** How a face of an interior wall is finished: its own finish, or the room's walls'. */
export function wallFaceSurface(room: Room, wall: Wall, face: WallFace): Surface {
  return wall.finishes?.[face] ?? room.surfaces.walls;
}

/**
 * Changes how one of the room's own walls is finished, starting from how it
 * looks now. `null` takes its own finish off: it's finished as the rest again.
 */
export function setRoomWallFinish(
  scene: Scene,
  wall: RoomWall,
  patch: Partial<Surface> | null,
): Scene {
  const others = { ...scene.room.wallFinishes };
  delete others[wall];
  const surface = patch && { ...roomWallSurface(scene.room, wall), ...patch };
  if (surface) assertSurface(wall, surface);
  const wallFinishes = surface ? { ...others, [wall]: surface } : others;
  return { ...scene, room: { ...scene.room, wallFinishes } };
}

/**
 * Changes how a face of an interior wall is finished, starting from how it
 * looks now. `null` takes its own finish off.
 */
export function setWallFaceFinish(
  scene: Scene,
  id: string,
  face: WallFace,
  patch: Partial<Surface> | null,
): Scene {
  const wall = scene.walls.find((w) => w.id === id);
  if (!wall) throw new Error(`Unknown wall "${id}"`);
  const others = { ...wall.finishes };
  delete others[face];
  const surface = patch && { ...wallFaceSurface(scene.room, wall, face), ...patch };
  if (surface) assertSurface(`wall "${id}" ${face}`, surface);
  const finishes = surface ? { ...others, [face]: surface } : others;
  return { ...scene, walls: scene.walls.map((w) => (w.id === id ? { ...w, finishes } : w)) };
}

/** Throws a RangeError naming the field if a surface's finish isn't valid. */
export function assertSurface(name: string, surface: Surface): void {
  assertHexColor(`${name}.color`, surface.color);
  // ρ = 1 would make the inter-reflection estimate diverge (SPEC §6).
  assertInRange(`${name}.reflectance`, surface.reflectance, 0, 0.99);
  if (surface.texture !== undefined && (typeof surface.texture !== 'string' || !surface.texture)) {
    throw new RangeError(`${name}.texture must be a texture id, got ${String(surface.texture)}`);
  }
  if (surface.tint !== undefined) assertHexColor(`${name}.tint`, surface.tint);
}
