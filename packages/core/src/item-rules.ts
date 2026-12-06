// How luminaires, furniture, windows, walls, zones and stairs move, one set
// of rules per kind (ADRs 0048, 0078, 0083, 0089, 0090):
// where each item can be, which axes it slides along, and how a move is
// applied. Dragging an item and the move arrows both go through these.

import { constrainFurniture } from './furniture';
import { FURNITURE_TYPES } from './furniture-kinds';
import type { MoveAxis } from './move-handle';
import { constrainPosition, wallNormalAxis } from './placement';
import type { EditOptions, Simulator } from './simulator';
import type { Furniture, ItemKind, Product, Room, Vec3, WindowSurface } from './types';
import { constrainWall } from './walls';
import { constrainWindow } from './windows';
import { constrainZone } from './zones';
import { constrainStair } from './stairs';

/** How the items of one kind move. Unknown ids are ignored. */
export interface ItemRules {
  /** Every item of this kind, with its id and position. */
  items(): readonly { readonly id: string; readonly position: Vec3 }[];
  /** The nearest position to `position` that item `id` can take. */
  constrain(id: string, position: Vec3): Vec3;
  /** The axes item `id` can slide along at `position`; none if it's unknown. */
  axes(id: string, position: Vec3): MoveAxis[];
  /**
   * Moves item `id` to `position`, as an edit with `options`. `together` are
   * the items moving with it in the same gesture, itself included.
   */
  move(id: string, position: Vec3, options: EditOptions, together?: readonly string[]): void;
}

/** The rules for one kind of item in `simulator`'s scene, read as it changes. */
export function itemRules(simulator: Simulator, kind: ItemKind): ItemRules {
  const room = () => simulator.scene.room;
  if (kind === 'luminaire') {
    const product = (id: string) => {
      const luminaire = simulator.scene.luminaires.find((l) => l.id === id);
      return luminaire && simulator.catalog.get(luminaire.productId);
    };
    return {
      items: () => simulator.scene.luminaires,
      constrain: (id, position) => constrainPosition(position, product(id), room()),
      axes: (id, position) => {
        const found = product(id);
        return found ? luminaireAxes(found, position, room()) : [];
      },
      move: (id, position, options) => simulator.updateLuminaire(id, { position }, options),
    };
  }
  if (kind === 'window') {
    const window = (id: string) => simulator.scene.windows.find((w) => w.id === id);
    return {
      items: () => simulator.scene.windows,
      constrain: (id, position) => {
        const found = window(id);
        return found ? constrainWindow({ ...found, position }, room()).position : position;
      },
      axes: (id) => {
        const found = window(id);
        return found ? windowAxes(found.surface) : [];
      },
      move: (id, position, options) => simulator.updateWindow(id, { position }, options),
    };
  }
  if (kind === 'wall') {
    const wall = (id: string) => simulator.scene.walls.find((w) => w.id === id);
    return {
      items: () => simulator.scene.walls,
      constrain: (id, position) => {
        const found = wall(id);
        return found ? constrainWall({ ...found, position }, room()).position : position;
      },
      // A wall slides over the floor, both ways.
      axes: (id) => (wall(id) ? ['x', 'z'] : []),
      // Walls joined to it follow, unless they're moving with it (ADR 0084).
      move: (id, position, options, together) =>
        simulator.updateWall(id, { position }, { ...options, together }),
    };
  }
  if (kind === 'zone') {
    const zone = (id: string) => simulator.scene.zones.find((z) => z.id === id);
    return {
      items: () => simulator.scene.zones,
      constrain: (id, position) => {
        const found = zone(id);
        return found ? constrainZone({ ...found, position }, room()).position : position;
      },
      // A zone slides over the floor, both ways.
      axes: (id) => (zone(id) ? ['x', 'z'] : []),
      move: (id, position, options) => simulator.updateZone(id, { position }, options),
    };
  }
  if (kind === 'stair') {
    const stair = (id: string) => simulator.scene.stairs.find((s) => s.id === id);
    return {
      items: () => simulator.scene.stairs,
      constrain: (id, position) => {
        const found = stair(id);
        return found ? constrainStair({ ...found, position }, room()).position : position;
      },
      // A stair slides over the floor, both ways.
      axes: (id) => (stair(id) ? ['x', 'z'] : []),
      move: (id, position, options) => simulator.updateStair(id, { position }, options),
    };
  }
  const piece = (id: string) => simulator.scene.furniture.find((f) => f.id === id);
  return {
    items: () => simulator.scene.furniture,
    constrain: (id, position) => {
      const found = piece(id);
      return found ? constrainFurniture({ ...found, position }, room()).position : position;
    },
    axes: (id, position) => {
      const found = piece(id);
      return found ? furnitureAxes(found, position, room()) : [];
    },
    move: (id, position, options) => simulator.updateFurniture(id, { position }, options),
  };
}

/**
 * The axes a luminaire can slide along: across the ceiling or floor, plus
 * height for pendants; along its wall and up for wall fixtures.
 */
export function luminaireAxes(product: Product, position: Vec3, room: Room): MoveAxis[] {
  switch (product.mount) {
    case 'recessed':
    case 'track':
    case 'floor':
    case 'table':
      return ['x', 'z'];
    case 'pendant':
      return ['x', 'y', 'z'];
    case 'wall':
      return alongWallAndUp(position, room);
  }
}

/** The axes a piece can slide along: across the floor; along its wall and up for wall pieces. */
function furnitureAxes(piece: Furniture, position: Vec3, room: Room): MoveAxis[] {
  return FURNITURE_TYPES[piece.kind].onWall ? alongWallAndUp(position, room) : ['x', 'z'];
}

/** The axes a window slides along: its own surface's. */
function windowAxes(surface: WindowSurface): MoveAxis[] {
  switch (surface) {
    case 'wall-x-':
    case 'wall-x+':
      return ['z', 'y'];
    case 'wall-z-':
    case 'wall-z+':
      return ['x', 'y'];
    case 'ceiling':
      return ['x', 'z'];
  }
}

function alongWallAndUp(position: Vec3, room: Room): MoveAxis[] {
  return [wallNormalAxis(position, room) === 'x' ? 'z' : 'x', 'y'];
}
