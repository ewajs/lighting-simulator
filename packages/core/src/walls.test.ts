import { describe, expect, it } from 'vitest';
import { ItemDrag } from './drag';
import { itemRules } from './item-rules';
import { wallDimensions } from './measure';
import { resizeRoom } from './room';
import { Simulator } from './simulator';
import { catalog, emptyScene, room } from './test-fixtures';
import type { Wall } from './types';
import {
  addWall,
  constrainWall,
  copyWall,
  joinedEnds,
  MAX_WALL_THICKNESS_M,
  MIN_WALL_LENGTH_M,
  updateWall,
  WALL_THICKNESS_M,
  wallBounds,
  wallEnds,
  wallSides,
} from './walls';

// DEFAULT_ROOM is 5 × 4 × 2.7 m: x ∈ [−2.5, 2.5], z ∈ [−2, 2].
const wall = (patch: Partial<Wall> = {}): Wall => ({
  id: 'w',
  axis: 'z',
  position: { x: 0, y: 0, z: 0 },
  length: 4,
  thickness: 0.1,
  doors: [],
  windows: [],
  ...patch,
});

describe('addWall', () => {
  it('splits the room in two along the axis, through the centre', () => {
    const [added] = addWall(emptyScene, 'w', 'x').walls;
    expect(added).toEqual({
      id: 'w',
      axis: 'x',
      position: { x: 0, y: 0, z: 0 },
      length: 5,
      thickness: WALL_THICKNESS_M,
      doors: [],
      windows: [],
    });
  });

  it('goes through the point given, still from wall to wall', () => {
    const [added] = addWall(emptyScene, 'w', 'z', { at: { x: 1.2, z: 0.7 } }).walls;
    expect(added).toMatchObject({ axis: 'z', position: { x: 1.2, y: 0, z: 0 }, length: 4 });
  });
});

describe('constrainWall', () => {
  it('keeps the whole footprint inside the room', () => {
    const moved = constrainWall(wall({ position: { x: 3, y: 1, z: 0.5 } }), room);
    // Half the thickness in from the right wall, ends at the back and front walls.
    expect(moved.position).toEqual({ x: 2.45, y: 0, z: 0 });
  });

  it('keeps length and thickness in range', () => {
    expect(constrainWall(wall({ length: 9 }), room).length).toBe(4);
    expect(constrainWall(wall({ length: 0.01 }), room).length).toBe(MIN_WALL_LENGTH_M);
    expect(constrainWall(wall({ thickness: 2 }), room).thickness).toBe(MAX_WALL_THICKNESS_M);
  });

  it('lets a short wall stand anywhere along its line', () => {
    const stub = constrainWall(wall({ length: 1, position: { x: -1, y: 0, z: 1.2 } }), room);
    expect(stub.position).toEqual({ x: -1, y: 0, z: 1.2 });
    expect(constrainWall({ ...stub, position: { x: -1, y: 0, z: 1.8 } }, room).position.z).toBe(
      1.5,
    );
  });
});

describe('updateWall', () => {
  it('turns a wall to the other axis about its centre, as long as the room allows', () => {
    const scene = addWall(emptyScene, 'w', 'z');
    const turned = updateWall(scene, 'w', { axis: 'x' }).walls[0]!;
    // 4 m along z doesn't fit... it does along x (5 m): the length stays.
    expect(turned).toMatchObject({ axis: 'x', length: 4, position: { x: 0, y: 0, z: 0 } });
  });

  it('refuses a bad value and an unknown wall', () => {
    const scene = addWall(emptyScene, 'w');
    expect(() => updateWall(scene, 'w', { thickness: -1 })).toThrow(/thickness/);
    expect(() => updateWall(scene, 'nope', {})).toThrow(/Unknown wall/);
  });
});

describe('copyWall', () => {
  it('lands a metre across from its source', () => {
    expect(copyWall(wall(), 'c', room).position).toEqual({ x: 1, y: 0, z: 0 });
  });
});

describe('wallBounds', () => {
  it('is the footprint from the floor to the ceiling', () => {
    expect(wallBounds(wall({ position: { x: 1, y: 0, z: 0 } }), room)).toEqual({
      min: { x: 0.95, y: 0, z: -2 },
      max: { x: 1.05, y: 2.7, z: 2 },
    });
  });
});

describe('resizing the room', () => {
  it('shortens a wall the room no longer holds, and keeps it inside', () => {
    const scene = addWall(emptyScene, 'w', 'x', { at: { x: 0, z: 1.5 } });
    const smaller = resizeRoom(scene, { width: 3, depth: 2 }, catalog);
    expect(smaller.walls[0]).toMatchObject({ length: 3, position: { x: 0, y: 0, z: 0.95 } });
  });
});

describe('resizing the room, walls against its own walls', () => {
  it('keeps them against those walls as they move', () => {
    // Side to side, wall to wall; and a stub from the back wall to it.
    let scene = addWall(emptyScene, 'w', 'x', { at: { x: 0, z: 0.5 } });
    scene = addWall(scene, 's', 'z', { position: { x: 1, y: 0, z: -0.75 }, length: 2.5 });
    const bigger = resizeRoom(scene, { width: 7, depth: 6 }, catalog);
    expect(bigger.walls[0]).toMatchObject({ length: 7, position: { x: 0, y: 0, z: 0.5 } });
    // The stub's back end follows the back wall from z = −2 to −3; its front end stays at 0.5.
    expect(bigger.walls[1]!.length).toBeCloseTo(3.5, 12);
    expect(bigger.walls[1]!.position.z).toBeCloseTo(-1.25, 12);
  });
});

describe('joined walls', () => {
  // A wall side to side at z = 0, and one back to front from the back wall to it.
  const across = wall({ id: 'a', axis: 'x', length: 5 });
  const stub = wall({ id: 's', position: { x: 1, y: 0, z: -1 }, length: 2 });
  const free = wall({ id: 'f', position: { x: -1, y: 0, z: -1.2 }, length: 1.5 });
  const scene = { ...emptyScene, walls: [across, stub, free] };

  it("are found at a wall's centre line or flush with its far face", () => {
    expect(joinedEnds(stub, across)).toEqual(['end']);
    expect(
      joinedEnds({ ...stub, length: 2.05, position: { ...stub.position, z: -0.975 } }, across),
    ).toEqual(['end']);
    expect(joinedEnds(free, across)).toEqual([]);
    expect(joinedEnds(across, across)).toEqual([]);
  });

  it('follow a wall moved across itself, their other end staying put', () => {
    const moved = updateWall(scene, 'a', { position: { x: 0, y: 0, z: 0.6 } });
    const followed = moved.walls.find((w) => w.id === 's')!;
    expect(wallEnds(followed)[0]).toBeCloseTo(-2, 12);
    expect(wallEnds(followed)[1]).toBeCloseTo(0.6, 12);
    expect(moved.walls.find((w) => w.id === 'f')).toBe(free);
  });

  it("don't follow when they move with it, nor when it moves along itself", () => {
    const together = updateWall(scene, 'a', { position: { x: 0, y: 0, z: 0.6 } }, ['a', 's']);
    expect(together.walls.find((w) => w.id === 's')).toBe(stub);
    const along = updateWall(scene, 'a', { length: 3 });
    expect(along.walls.find((w) => w.id === 's')).toBe(stub);
  });

  it('follow a wall dragged across the floor, in one undo step', () => {
    const sim = new Simulator({ catalog, scene });
    const down = (z: number) => ({ origin: { x: 0, y: 5, z }, direction: { x: 0, y: -1, z: 0 } });
    const drag = new ItemDrag(sim, { kind: 'wall', id: 'a' }, ['a'], down(0));
    drag.moveTo(down(0.4));
    drag.moveTo(down(0.8));
    expect(wallEnds(sim.scene.walls[1]!)[1]).toBeCloseTo(0.8, 9);
    sim.undo();
    expect(sim.scene.walls[1]).toEqual(stub);
  });
});

describe('wallSides', () => {
  it('are the spaces from each face to the next wall across', () => {
    const middle = wall({ position: { x: 0.5, y: 0, z: 0 } });
    const beside = wall({ id: 'b', position: { x: 1.5, y: 0, z: 0 }, thickness: 0.2 });
    const { before, after } = wallSides(middle, [middle, beside], room);
    expect(before).toEqual({ face: 0.45, stop: -2.5 });
    expect(after.face).toBeCloseTo(0.55, 12);
    expect(after.stop).toBeCloseTo(1.4, 12);
  });
});

describe('walls as scene items', () => {
  it('are added, changed, copied and removed through the simulator, each one undo step', () => {
    const sim = new Simulator({ catalog });
    const id = sim.addWall('z', { at: { x: -1, z: 0 } });
    sim.updateWall(id, { thickness: 0.2 });
    expect(sim.scene.walls[0]).toMatchObject({ thickness: 0.2, position: { x: -1 } });
    const [copy] = sim.duplicate([id]);
    expect(sim.scene.walls.map((w) => w.id)).toEqual([id, copy]);
    sim.remove([id]);
    expect(sim.scene.walls.map((w) => w.id)).toEqual([copy]);
    sim.undo();
    sim.undo();
    sim.undo();
    expect(sim.scene.walls[0]!.thickness).toBe(WALL_THICKNESS_M);
  });

  it('slide over the floor when dragged, kept inside the room', () => {
    const sim = new Simulator({ catalog });
    const id = sim.addWall('z');
    expect(itemRules(sim, 'wall').axes(id, { x: 0, y: 0, z: 0 })).toEqual(['x', 'z']);
    // Looking straight down from above x = 0, then moving the pointer to x = 1.
    const down = (x: number) => ({ origin: { x, y: 5, z: 0 }, direction: { x: 0, y: -1, z: 0 } });
    const drag = new ItemDrag(sim, { kind: 'wall', id }, [id], down(0));
    drag.moveTo(down(1));
    expect(sim.scene.walls[0]!.position).toEqual({ x: 1, y: 0, z: 0 });
    drag.moveTo(down(9));
    expect(sim.scene.walls[0]!.position.x).toBeCloseTo(2.45, 9);
  });
});

describe('wallDimensions', () => {
  it('measures the space on each side, to the room walls', () => {
    const middle = wall({ position: { x: 0.5, y: 0, z: 0 } });
    const lengths = wallDimensions(middle, [middle], room).map((d) => d.lengthM);
    // From x = 0.45 to −2.5, and from 0.55 to 2.5.
    expect(lengths[0]).toBeCloseTo(2.95, 9);
    expect(lengths[1]).toBeCloseTo(1.95, 9);
  });

  it('stops at the nearest parallel wall beside its middle', () => {
    const middle = wall({ position: { x: 0.5, y: 0, z: 0 } });
    const beside = wall({ id: 'b', position: { x: 1.5, y: 0, z: 0 }, thickness: 0.2 });
    const elsewhere = wall({ id: 'e', position: { x: -1, y: 0, z: 1.5 }, length: 1 });
    const lengths = wallDimensions(middle, [middle, beside, elsewhere], room).map((d) => d.lengthM);
    // The wall at x = −1 is beside z 1–2, not the middle: the room wall bounds that side.
    expect(lengths[0]).toBeCloseTo(2.95, 9);
    expect(lengths[1]).toBeCloseTo(1.4 - 0.55, 9);
  });
});
