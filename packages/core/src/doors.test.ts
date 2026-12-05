import { describe, expect, it } from 'vitest';
import { constrainDoors, MIN_DOOR_WIDTH_M, wallBoxes } from './doors';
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
      [1.4, 2.5, 0],
      [0.6, 1.4, 2],
    ]);
  });

  it('merges doors that overlap, and leaves out a lintel as tall as the room', () => {
    const doors = [door, { offset: 1.5, width: 0.8, height: 2.7 }];
    const boxes = wallBoxes({ ...sideToSide, doors }, room);
    expect(boxes.map(({ min, max }) => [min.x, max.x, min.y])).toEqual([
      [-2.5, 0.6, 0],
      [1.9, 2.5, 0],
      [0.6, 1.4, 2],
    ]);
  });
});

describe('doors as their wall changes', () => {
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
