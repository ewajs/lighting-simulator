import { describe, expect, it } from 'vitest';
import {
  constrainDoors,
  constrainWallWindows,
  freeOffset,
  MIN_DOOR_WIDTH_M,
  wallBoxes,
} from './openings';
import { emptyScene, room } from './test-fixtures';
import type { Wall } from './types';
import { updateWall } from './walls';

// DEFAULT_ROOM is 5 × 4 × 2.7 m: x ∈ [−2.5, 2.5], z ∈ [−2, 2].
const sideToSide: Wall = {
  id: 'w',
  axis: 'x',
  position: { x: 0, y: 0, z: 0 },
  length: 5,
  thickness: 0.1,
  doors: [],
  windows: [],
};
const door = { offset: 1, width: 0.8, height: 2 };

describe('constrainDoors', () => {
  it('keeps each door within its wall, and its size in range', () => {
    expect(constrainDoors([{ ...door, offset: 3 }], 5, room)).toEqual([{ ...door, offset: 2.1 }]);
    expect(constrainDoors([{ ...door, width: 0.1, height: 9 }], 5, room)).toEqual([
      { offset: 1, width: MIN_DOOR_WIDTH_M, height: 2.7 },
    ]);
  });
});

describe('wallBoxes', () => {
  it('is the whole wall without doors', () => {
    expect(wallBoxes(sideToSide, room)).toEqual([
      { min: { x: -2.5, y: 0, z: -0.05 }, max: { x: 2.5, y: 2.7, z: 0.05 } },
    ]);
  });

  it('leaves a doorway, with a lintel over it', () => {
    const boxes = wallBoxes({ ...sideToSide, doors: [door] }, room);
    const spans = boxes.map(({ min, max }) => [min.x, max.x, min.y]);
    expect(spans).toEqual([
      [-2.5, 0.6, 0],
      [0.6, 1.4, 2],
      [1.4, 2.5, 0],
    ]);
  });

  it('merges doors that overlap, with no lintel where one is as tall as the room', () => {
    // From 0.6 to 1.4 m, 2 m high; from 1.1 to 1.9 m, to the ceiling.
    const doors = [door, { offset: 1.5, width: 0.8, height: 2.7 }];
    const boxes = wallBoxes({ ...sideToSide, doors }, room);
    expect(boxes.map(({ min, max }) => [min.x, max.x, min.y])).toEqual([
      [-2.5, 0.6, 0],
      [0.6, 1.1, 2],
      [1.9, 2.5, 0],
    ]);
  });

  it('leaves a window, with wall below its sill and above it (ADR 0088)', () => {
    const window = { offset: -1, width: 1.2, sill: 1, height: 1, glazing: 'clear' as const };
    const boxes = wallBoxes({ ...sideToSide, windows: [window] }, room);
    expect(boxes.map(({ min, max }) => [min.x, max.x, min.y, max.y])).toEqual([
      [-2.5, -1.6, 0, 2.7],
      [-1.6, -0.4, 0, 1],
      [-1.6, -0.4, 2, 2.7],
      [-0.4, 2.5, 0, 2.7],
    ]);
  });

  it('cuts a window beside a door, and one overlapping it, as the openings they make', () => {
    // The door from 0.6 to 1.4 m; a window from 1.2 to 2.2 m over a 1 m sill, up to 2.2 m.
    const window = { offset: 1.7, width: 1, sill: 1, height: 1.2, glazing: 'none' as const };
    const boxes = wallBoxes({ ...sideToSide, doors: [door], windows: [window] }, room);
    expect(boxes.map(({ min, max }) => [min.x, max.x, min.y, max.y])).toEqual([
      [-2.5, 0.6, 0, 2.7],
      // Over the door alone, its lintel; where both are, wall above the window's top.
      [0.6, 1.2, 2, 2.7],
      [1.2, 1.4, 2.2, 2.7],
      [1.4, 2.2, 0, 1],
      [1.4, 2.2, 2.2, 2.7],
      [2.2, 2.5, 0, 2.7],
    ]);
  });
});

describe('constrainWallWindows', () => {
  it('keeps each window within its wall, its sill on the floor or above, and under the ceiling', () => {
    const window = { offset: 9, width: 1, sill: 2.6, height: 1, glazing: 'clear' as const };
    expect(constrainWallWindows([window], 5, room)).toEqual([
      // The sill stays where the smallest window still fits; the window, as tall as fits.
      { ...window, offset: 2, sill: 2.5, height: expect.closeTo(0.2, 12) as number },
    ]);
    expect(constrainWallWindows([{ ...window, offset: 0, sill: -1, height: 9 }], 5, room)).toEqual([
      { ...window, offset: 0, sill: 0, height: 2.7 },
    ]);
  });
});

describe('freeOffset', () => {
  it('is the middle of the longest stretch no opening takes', () => {
    expect(freeOffset(sideToSide)).toBe(0);
    // A door from 0.6 to 1.4 m: the stretch from −2.5 to 0.6 m is the longest.
    expect(freeOffset({ ...sideToSide, doors: [door] })).toBeCloseTo(-0.95, 12);
    // And a window from −2.5 to −1.5 m: then from −1.5 to 0.6 m.
    const window = { offset: -2, width: 1, sill: 1, height: 1, glazing: 'clear' as const };
    expect(freeOffset({ ...sideToSide, doors: [door], windows: [window] })).toBeCloseTo(-0.45, 12);
  });
});

describe('doors and windows as their wall changes', () => {
  it('stay where they are in the room while a joined end moves', () => {
    // A wall back to front from the back wall to the side-to-side wall, a door near its back end.
    const stub: Wall = {
      ...sideToSide,
      id: 's',
      axis: 'z',
      position: { x: 1, y: 0, z: -1 },
      length: 2,
      doors: [{ ...door, offset: -0.5 }],
    };
    const scene = { ...emptyScene, walls: [sideToSide, stub] };
    const moved = updateWall(scene, 'w', { position: { x: 0, y: 0, z: 0.6 } });
    const followed = moved.walls[1]!;
    // The door's centre stays at z = −1.5.
    expect(followed.position.z + followed.doors[0]!.offset).toBeCloseTo(-1.5, 12);
  });

  it('move with their wall when it moves along itself', () => {
    const scene = { ...emptyScene, walls: [{ ...sideToSide, length: 3, doors: [door] }] };
    const moved = updateWall(scene, 'w', { position: { x: -1, y: 0, z: 0 } });
    expect(moved.walls[0]!.doors).toEqual([door]);
  });
});
