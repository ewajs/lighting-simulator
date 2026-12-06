// Scene operations that work on every kind of item alike (luminaires,
// furniture, windows, walls, zones and stairs), by id (ADRs 0048, 0078,
// 0083, 0089, 0090). Ids are unique across the lists. Pure
// functions over plain data.

import { copyFurniture } from './furniture';
import { copyLuminaire } from './luminaires';
import { copyWall } from './walls';
import { copyWindow } from './windows';
import { copyZone } from './zones';
import { copyStair } from './stairs';
import type { Catalog, Room, Scene, SceneItem, Vec3 } from './types';

/** The item with this id, of whatever kind, or undefined if there is none. */
export function findItem(scene: Scene, id: string): SceneItem | undefined {
  const luminaire = scene.luminaires.find((l) => l.id === id);
  if (luminaire) return { kind: 'luminaire', item: luminaire };
  const piece = scene.furniture.find((f) => f.id === id);
  if (piece) return { kind: 'furniture', item: piece };
  const window = scene.windows.find((w) => w.id === id);
  if (window) return { kind: 'window', item: window };
  const wall = scene.walls.find((w) => w.id === id);
  if (wall) return { kind: 'wall', item: wall };
  const zone = scene.zones.find((z) => z.id === id);
  if (zone) return { kind: 'zone', item: zone };
  const stair = scene.stairs.find((s) => s.id === id);
  return stair && { kind: 'stair', item: stair };
}

/**
 * The middle of an item in `room`: a luminaire's or window's position; a
 * piece's centre, half its height above the floor (a wall piece's position
 * already is its centre); a wall's, half the room's height up; a zone's, on
 * the floor; a stair's, half its height up.
 */
export function itemCentre({ kind, item }: SceneItem, room: Room): Vec3 {
  if (kind === 'wall') return { ...item.position, y: room.height / 2 };
  if (kind === 'zone') return item.position;
  if (kind === 'stair') return { ...item.position, y: item.height / 2 };
  if (kind !== 'furniture' || item.position.y !== 0) return item.position;
  return { ...item.position, y: item.size.height / 2 };
}

/** Removes the given items, of whatever kind. Unknown ids are an error. */
export function removeItems(scene: Scene, ids: readonly string[]): Scene {
  ids.forEach((id) => mustFind(scene, id));
  const removed = new Set(ids);
  return {
    ...scene,
    luminaires: scene.luminaires.filter((l) => !removed.has(l.id)),
    furniture: scene.furniture.filter((f) => !removed.has(f.id)),
    windows: scene.windows.filter((w) => !removed.has(w.id)),
    walls: scene.walls.filter((w) => !removed.has(w.id)),
    zones: scene.zones.filter((z) => !removed.has(z.id)),
    stairs: scene.stairs.filter((s) => !removed.has(s.id)),
  };
}

/**
 * Copies the given items, each beside its source (see `copyLuminaire`,
 * `copyFurniture`, `copyWindow`, `copyWall`, `copyZone`, `copyStair`). `newIds[i]` is the id of the
 * copy of `ids[i]`.
 */
export function duplicateItems(
  scene: Scene,
  ids: readonly string[],
  newIds: readonly string[],
  catalog: Catalog,
): Scene {
  if (newIds.length !== ids.length) {
    throw new Error(`duplicateItems: got ${newIds.length} new ids for ${ids.length} items`);
  }
  let next = scene;
  ids.forEach((id, i) => {
    const found = mustFind(scene, id);
    const newId = newIds[i]!;
    if (found.kind === 'luminaire') {
      const copy = copyLuminaire(found.item, newId, scene.room, catalog);
      next = { ...next, luminaires: [...next.luminaires, copy] };
    } else if (found.kind === 'furniture') {
      next = {
        ...next,
        furniture: [...next.furniture, copyFurniture(found.item, newId, scene.room)],
      };
    } else if (found.kind === 'window') {
      next = { ...next, windows: [...next.windows, copyWindow(found.item, newId, scene.room)] };
    } else if (found.kind === 'wall') {
      next = { ...next, walls: [...next.walls, copyWall(found.item, newId, scene.room)] };
    } else if (found.kind === 'zone') {
      next = { ...next, zones: [...next.zones, copyZone(found.item, newId, scene.room)] };
    } else {
      next = { ...next, stairs: [...next.stairs, copyStair(found.item, newId, scene.room)] };
    }
  });
  return next;
}

function mustFind(scene: Scene, id: string): SceneItem {
  const found = findItem(scene, id);
  if (!found) throw new Error(`Unknown item "${id}"`);
  return found;
}
