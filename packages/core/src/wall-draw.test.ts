import { describe, expect, it } from 'vitest';
import { Simulator } from './simulator';
import { catalog, emptyScene } from './test-fixtures';
import type { Wall } from './types';
import { drawnWall, snapWallPoint, WallDraw } from './wall-draw';
import { joinedEnds, WALL_THICKNESS_M } from './walls';

// DEFAULT_ROOM is 5 × 4 × 2.7 m: x ∈ [−2.5, 2.5], z ∈ [−2, 2].
const sideToSide: Wall = {
  id: 'a',
  axis: 'x',
  position: { x: 0, y: 0, z: 0.5 },
  length: 5,
  thickness: 0.1,
  doors: [],
  windows: [],
};

/** Looking straight down at a floor point. */
const down = (x: number, z: number) => ({
  origin: { x, y: 5, z },
  direction: { x: 0, y: -1, z: 0 },
});

describe('snapWallPoint', () => {
  const scene = { ...emptyScene, walls: [sideToSide] };

  it("snaps to the room's walls and another wall's line, else to the grid", () => {
    // Near the right wall and near the wall's centre line at z = 0.5.
    expect(snapWallPoint({ x: 2.43, z: 0.46 }, scene, 0.08)).toEqual({ x: 2.5, z: 0.5 });
    // Far from both: to the 10 cm grid.
    expect(snapWallPoint({ x: 1.23, z: -1.17 }, scene, 0.08)).toEqual({ x: 1.2, z: -1.2 });
  });

  it("snaps to another wall's ends along it", () => {
    const stub = { ...sideToSide, length: 2, position: { x: -1, y: 0, z: 0.5 } };
    expect(snapWallPoint({ x: 0.04, z: -1 }, { ...emptyScene, walls: [stub] }, 0.08).x).toBe(0);
  });
});

describe('drawnWall', () => {
  it('runs along whichever axis the points are further apart on, on the first point’s line', () => {
    expect(drawnWall({ x: -1, z: 0.2 }, { x: 1, z: 0.6 }, [])).toEqual({
      axis: 'x',
      position: { x: 0, y: 0, z: 0.2 },
      length: 2,
    });
    expect(drawnWall({ x: 1, z: 1 }, { x: 1.2, z: -1 }, [])?.axis).toBe('z');
  });

  it('is none while too short to be a wall', () => {
    expect(drawnWall({ x: 0, z: 0 }, { x: 0.05, z: 0 }, [])).toBeUndefined();
  });

  it('reaches on to the far face of a wall it ends on, and so is joined to it', () => {
    // From the back wall to the centre line of the wall at z = 0.5.
    const shape = drawnWall({ x: 1, z: -2 }, { x: 1, z: 0.5 }, [sideToSide])!;
    expect(shape.length).toBeCloseTo(2.5 + WALL_THICKNESS_M / 2, 12);
    const drawn = { ...shape, id: 'd', thickness: 0.1, doors: [], windows: [] };
    expect(joinedEnds(drawn, sideToSide)).toEqual(['end']);
  });
});

describe('WallDraw', () => {
  it('adds the wall once it is long enough, follows the pointer, and is one undo step', () => {
    const sim = new Simulator({ catalog });
    const added: string[] = [];
    const draw = new WallDraw(sim, down(-1.5, -1.03), (id) => added.push(id));
    draw.moveTo(down(-1.48, -1), { toleranceM: 0.08 });
    expect(sim.scene.walls).toHaveLength(0);
    draw.moveTo(down(0.5, -1.04), { toleranceM: 0.08 });
    draw.moveTo(down(1.21, -0.98), { toleranceM: 0.08 });
    expect(added).toEqual([draw.id]);
    // Snapped to the grid: from x = −1.5 to 1.2, on z = −1.
    expect(sim.scene.walls).toEqual([
      {
        id: draw.id,
        axis: 'x',
        position: { x: expect.closeTo(-0.15, 12) as number, y: 0, z: -1 },
        length: expect.closeTo(2.7, 12) as number,
        thickness: WALL_THICKNESS_M,
        doors: [],
        windows: [],
      },
    ]);
    sim.undo();
    expect(sim.scene.walls).toHaveLength(0);
    expect(sim.canUndo()).toBe(false);
  });

  it('keeps the wall inside the room when drawn past its walls', () => {
    const sim = new Simulator({ catalog });
    const draw = new WallDraw(sim, down(0, 1), () => {});
    draw.moveTo(down(4, 1));
    const [wall] = sim.scene.walls;
    expect(wall!.position.x + wall!.length / 2).toBeCloseTo(2.5, 12);
  });
});
