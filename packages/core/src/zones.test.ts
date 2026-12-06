import { describe, expect, it } from 'vitest';
import { resizeRoom } from './room';
import { catalog, emptyScene, room } from './test-fixtures';
import type { Wall, Zone } from './types';
import {
  addZone,
  constrainZone,
  fitZone,
  fitZonesToRoom,
  updateZone,
  zoneOpenings,
  zoneRoomWalls,
  zoneSurfaceAt,
} from './zones';

// DEFAULT_ROOM is 5 × 4 × 2.7 m: x ∈ [−2.5, 2.5], z ∈ [−2, 2].
const zone = (patch: Partial<Zone> = {}): Zone => ({
  id: 'z',
  name: 'Patio',
  position: { x: 1.5, y: 0, z: 0 },
  width: 2,
  depth: 4,
  open: false,
  ...patch,
});
/** A wall back to front at x = 0.5, from the back wall to the front: the room in two. */
const divider: Wall = {
  id: 'w',
  axis: 'z',
  position: { x: 0.5, y: 0, z: 0 },
  length: 4,
  thickness: 0.1,
  doors: [],
  windows: [],
};
const UP = { x: 0, y: 1, z: 0 };
const dark = { color: '#333333', reflectance: 0.1 };

describe('fitZone', () => {
  it('fills the space between the walls around a point', () => {
    const scene = { ...emptyScene, walls: [divider] };
    // Right of the divider: from its face at 0.55 to the right wall.
    const right = fitZone({ x: 1.5, z: 1 }, scene);
    expect(right.position.x).toBeCloseTo(1.525, 12);
    expect(right.width).toBeCloseTo(1.95, 12);
    expect(right.depth).toBe(4);
    // A wall that doesn't reach the point's line doesn't bound it.
    const short = { ...divider, length: 1, position: { x: 0.5, y: 0, z: -1.5 } };
    expect(fitZone({ x: 1.5, z: 1 }, { ...emptyScene, walls: [short] }).width).toBe(5);
  });
});

describe('addZone and updateZone', () => {
  it('adds a zone fitted around a point, unnamed, with a ceiling and the room’s finishes', () => {
    const [added] = addZone({ ...emptyScene, walls: [divider] }, 'z', {
      at: { x: -1, z: 0 },
    }).zones;
    expect(added).toMatchObject({ name: '', open: false, depth: 4 });
    expect(added!.width).toBeCloseTo(2.95, 12);
    expect(added).not.toHaveProperty('floor');
  });

  it('keeps a zone inside the room, and sets a finish back with null', () => {
    const scene = { ...emptyScene, zones: [zone()] };
    const moved = updateZone(scene, 'z', { position: { x: 9, y: 3, z: 0 }, floor: dark });
    expect(moved.zones[0]!.position).toEqual({ x: 1.5, y: 0, z: 0 });
    expect(moved.zones[0]!.floor).toEqual(dark);
    expect(updateZone(moved, 'z', { floor: null }).zones[0]).not.toHaveProperty('floor');
    expect(() => updateZone(scene, 'z', { width: -1, name: 'x' })).not.toThrow();
    expect(() => updateZone(scene, 'nope', {})).toThrow(/Unknown zone/);
  });

  it('is at least the smallest side, and no bigger than the room', () => {
    const tiny = constrainZone(zone({ width: 0.01, depth: 9 }), room);
    expect(tiny.width).toBe(0.3);
    expect(tiny.depth).toBe(4);
  });
});

describe('the room and its zones', () => {
  it('knows which of the room’s walls a zone runs along', () => {
    // From x = 0.5 to 2.5, the whole depth: along the right wall, the back and the front.
    expect(zoneRoomWalls(zone(), room)).toEqual(['wall-x+', 'wall-z-', 'wall-z+']);
    expect(zoneRoomWalls(zone({ depth: 2 }), room)).toEqual(['wall-x+']);
  });

  it('keeps a side against the room’s wall against it as the room is resized', () => {
    const [resized] = fitZonesToRoom(
      [zone({ depth: 2, position: { x: 1.5, y: 0, z: -1 } })],
      room,
      {
        ...room,
        width: 7,
      },
    );
    // The right wall moved from 2.5 to 3.5; the left side stays at 0.5.
    expect(resized!.width).toBeCloseTo(3, 12);
    expect(resized!.position.x).toBeCloseTo(2, 12);
    const scene = resizeRoom({ ...emptyScene, zones: [zone()] }, { width: 7 }, catalog);
    expect(scene.zones[0]!.width).toBeCloseTo(3, 12);
  });

  it('opens the ceiling of a zone open to the sky', () => {
    expect(zoneOpenings({ room, zones: [zone()] })).toEqual([]);
    expect(zoneOpenings({ room, zones: [zone({ open: true })] })).toEqual([
      {
        id: 'zone:z',
        surface: 'ceiling',
        position: { x: 1.5, y: 2.7, z: 0 },
        width: 2,
        height: 4,
        glazing: 'none',
        covering: 'none',
      },
    ]);
  });

  it('finishes the floor in a zone and the room’s walls along it; the last zone wins', () => {
    const light = { color: '#eeeeee', reflectance: 0.8 };
    const zones = [zone({ floor: dark, walls: dark }), zone({ id: 'y', depth: 2, floor: light })];
    const scene = { room, zones };
    expect(zoneSurfaceAt({ x: 1, y: 0, z: 0.5 }, UP, scene)).toEqual(light);
    expect(zoneSurfaceAt({ x: 1, y: 0, z: 1.5 }, UP, scene)).toEqual(dark);
    expect(zoneSurfaceAt({ x: -1, y: 0, z: 0 }, UP, scene)).toBeUndefined();
    // The right wall, facing −x; the left wall isn't along the zone.
    expect(zoneSurfaceAt({ x: 2.5, y: 1, z: 0 }, { x: -1, y: 0, z: 0 }, scene)).toEqual(dark);
    expect(zoneSurfaceAt({ x: -2.5, y: 1, z: 0 }, { x: 1, y: 0, z: 0 }, scene)).toBeUndefined();
    // The ceiling is the room's.
    expect(zoneSurfaceAt({ x: 1, y: 2.7, z: 0 }, { x: 0, y: -1, z: 0 }, scene)).toBeUndefined();
  });
});
