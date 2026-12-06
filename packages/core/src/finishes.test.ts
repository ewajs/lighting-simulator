import { describe, expect, it } from 'vitest';
import { boxPatches, roomPatches } from './analysis/patches';
import { wallBlockers } from './analysis/occlusion';
import { roomWallSurface, setRoomWallFinish, setWallFaceFinish, wallFaceSurface } from './finishes';
import { Simulator } from './simulator';
import { catalog, emptyScene, room } from './test-fixtures';
import type { Wall } from './types';

const accent = { color: '#2f4a6b', reflectance: 0.2 };
const wall: Wall = {
  id: 'w',
  axis: 'x',
  position: { x: 0, y: 0, z: 0 },
  length: 5,
  thickness: 0.1,
  doors: [],
  windows: [],
};

describe('finishing the room’s own walls', () => {
  it('finishes one wall unlike the rest, from how it looks, and back', () => {
    const scene = setRoomWallFinish(emptyScene, 'wall-z-', { color: accent.color });
    expect(roomWallSurface(scene.room, 'wall-z-')).toEqual({
      ...room.surfaces.walls,
      color: accent.color,
    });
    expect(roomWallSurface(scene.room, 'wall-x-')).toBe(room.surfaces.walls);
    expect(setRoomWallFinish(scene, 'wall-z-', null).room.wallFinishes).toEqual({});
  });

  it('refuses an impossible finish', () => {
    expect(() => setRoomWallFinish(emptyScene, 'wall-x+', { reflectance: 1 })).toThrow(
      /wall-x\+\.reflectance/,
    );
  });
});

describe('finishing a face of an interior wall', () => {
  it('finishes one face, leaving the other as the room’s walls', () => {
    const scene = setWallFaceFinish({ ...emptyScene, walls: [wall] }, 'w', 'after', accent);
    const [finished] = scene.walls;
    expect(wallFaceSurface(scene.room, finished!, 'after')).toEqual(accent);
    expect(wallFaceSurface(scene.room, finished!, 'before')).toBe(room.surfaces.walls);
  });

  it('is one undo step through the simulator', () => {
    const sim = new Simulator({ catalog, scene: { ...emptyScene, walls: [wall] } });
    sim.setWallFaceFinish('w', 'before', { reflectance: 0.5 });
    expect(sim.scene.walls[0]!.finishes?.before?.reflectance).toBe(0.5);
    sim.undo();
    expect(sim.scene.walls[0]!.finishes).toBeUndefined();
  });
});

describe('finishes in bounced light', () => {
  it("give each of the room's walls its own reflectance", () => {
    const finished = { ...room, wallFinishes: { 'wall-z-': accent } };
    const patches = roomPatches(finished, 1);
    const back = patches.filter((p) => p.normal.z === 1);
    const front = patches.filter((p) => p.normal.z === -1);
    expect(back.every((p) => p.reflectance === 0.2)).toBe(true);
    expect(front.every((p) => p.reflectance === room.surfaces.walls.reflectance)).toBe(true);
  });

  it("give an interior wall's two faces their own, its ends and top the room walls'", () => {
    const finished = { ...wall, finishes: { before: accent } };
    const [box] = wallBlockers([finished], room);
    const patches = boxPatches(box!, 1);
    const reflectanceTowards = (z: number) =>
      new Set(patches.filter((p) => p.normal.z === z).map((p) => p.reflectance));
    expect(reflectanceTowards(-1)).toEqual(new Set([0.2]));
    expect(reflectanceTowards(1)).toEqual(new Set([room.surfaces.walls.reflectance]));
    const ends = patches.filter((p) => Math.abs(p.normal.x) === 1);
    expect(ends.every((p) => p.reflectance === room.surfaces.walls.reflectance)).toBe(true);
  });
});
