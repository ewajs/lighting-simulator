import { describe, expect, it } from 'vitest';
import { resizeRoom } from './room';
import {
  addStair,
  constrainStair,
  copyStair,
  stairBoxes,
  stairFootprint,
  stairSteps,
  STAIR_FINISH,
  updateStair,
} from './stairs';
import { catalog, emptyScene, room } from './test-fixtures';
import type { Stair } from './types';

// DEFAULT_ROOM is 5 × 4 × 2.7 m: x ∈ [−2.5, 2.5], z ∈ [−2, 2].
const stair = (patch: Partial<Stair> = {}): Stair => ({
  id: 's',
  position: { x: 0, y: 0, z: 0 },
  direction: 'x+',
  width: 1,
  length: 3,
  height: 2.7,
  ...patch,
});

describe('stairSteps and stairBoxes', () => {
  it('has as many steps as keep each riser near 17.5 cm', () => {
    // 2.7 m: 15.4 risers of 17.5 cm, so 15 of 18 cm.
    expect(stairSteps(stair())).toBe(15);
    expect(stairSteps(stair({ height: 0.3 }))).toBe(2);
  });

  it('is a box per step, from the floor to its tread, rising the way it faces', () => {
    const boxes = stairBoxes(stair({ height: 0.7, length: 1 }));
    // 4 steps of 17.5 cm, 25 cm deep, from x = −0.5 up towards +x.
    expect(boxes).toHaveLength(4);
    expect(boxes[0]).toEqual({
      min: { x: -0.5, y: 0, z: -0.5 },
      max: { x: -0.25, y: 0.175, z: 0.5 },
    });
    expect(boxes[3]!.max.y).toBeCloseTo(0.7, 12);
    expect(boxes[3]!.max.x).toBeCloseTo(0.5, 12);
    // Rising towards the back: the first step at the front.
    const back = stairBoxes(stair({ height: 0.7, length: 1, direction: 'z-' }));
    expect(back[0]!.max.z).toBeCloseTo(0.5, 12);
    expect(back[0]!.min.z).toBeCloseTo(0.25, 12);
    expect(back[0]!.min.x).toBe(-0.5);
  });
});

describe('constrainStair', () => {
  it('keeps the footprint inside the room, its run along the way it rises', () => {
    const moved = constrainStair(stair({ position: { x: 9, y: 2, z: -9 } }), room);
    expect(moved.position).toEqual({ x: 1, y: 0, z: -1.5 });
    expect(stairFootprint(stair({ direction: 'z+' }))).toEqual({ x: 1, z: 3 });
  });

  it('is no taller than the room, nor longer than it', () => {
    const big = constrainStair(stair({ height: 9, length: 9, direction: 'z+' }), room);
    expect(big.height).toBe(2.7);
    expect(big.length).toBe(4);
  });
});

describe('addStair, updateStair and copyStair', () => {
  it('adds a stair up to the ceiling, its run from comfortable treads', () => {
    const [added] = addStair(emptyScene, 's', { at: { x: -1, z: 1 } }).stairs;
    expect(added).toMatchObject({ direction: 'x+', width: 0.9, height: 2.7 });
    // 15 treads of 28 cm, but no longer than the room's 5 m.
    expect(added!.length).toBeCloseTo(4.2, 12);
    expect(added!.position.z).toBe(1);
  });

  it('sets a finish over the default, and back with null', () => {
    const scene = { ...emptyScene, stairs: [stair()] };
    const wood = updateStair(scene, 's', { finish: { color: '#8b5a2b' } });
    expect(wood.stairs[0]!.finish).toEqual({ ...STAIR_FINISH, color: '#8b5a2b' });
    expect(updateStair(wood, 's', { finish: null }).stairs[0]).not.toHaveProperty('finish');
    expect(() => updateStair(scene, 'nope', {})).toThrow(/Unknown stair/);
  });

  it('copies a stair beside it, across its run', () => {
    expect(copyStair(stair(), 'c', room).position.z).toBeCloseTo(1.2, 12);
  });

  it('keeps stairs inside a smaller room', () => {
    const scene = resizeRoom({ ...emptyScene, stairs: [stair()] }, { height: 2.4 }, catalog);
    expect(scene.stairs[0]!.height).toBe(2.4);
  });
});
