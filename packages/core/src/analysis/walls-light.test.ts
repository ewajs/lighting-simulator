// Interior walls in the calculation (ADR 0083): they cast shadows, reflect,
// and keep the light of one side from the other, directly and by bounce.

import { describe, expect, it } from 'vitest';
import { DEFAULT_DAYLIGHT } from '../daylight';
import { catalog, isotropic, room } from '../test-fixtures';
import type { Luminaire, Scene, Wall } from '../types';
import { analyseIlluminance } from './analyse';
import { wallBlockers } from './occlusion';
import { DEFAULT_CALCULATION_OPTIONS } from './options';
import { rectanglePatches } from './patches';
import type { AnalysisInputs } from './settings';

const inputs: AnalysisInputs = {
  catalog,
  photometry: () => isotropic(100),
  modelFile: () => undefined,
};

/** A recessed luminaire in the ceiling at x, z. */
const recessed = (x: number, z: number): Luminaire => ({
  id: `l-${x}`,
  productId: 'test-recessed',
  position: { x, y: room.height, z },
  aim: { tiltDeg: 0, panDeg: 0 },
  dimming: 1,
  on: true,
  cct: 3000,
});

/**
 * A wall along z at x = 0.6, from the back wall to the front: the room split
 * in two. Its faces, at 0.55 and 0.65, fall inside 0.25 m patches.
 */
const divider: Wall = {
  id: 'w',
  axis: 'z',
  position: { x: 0.6, y: 0, z: 0 },
  length: room.depth,
  thickness: 0.1,
  doors: [],
  windows: [],
};

const scene = (walls: Wall[]): Scene => ({
  room,
  luminaires: [recessed(-1.5, 0)],
  furniture: [],
  windows: [],
  walls,
  zones: [],
  stairs: [],
  daylight: DEFAULT_DAYLIGHT,
});

describe('wallBlockers', () => {
  it('is the wall from the floor to the ceiling, reflecting as the room walls do', () => {
    const [box] = wallBlockers([divider], room);
    expect(box).toMatchObject({ yawRad: 0, reflectance: room.surfaces.walls.reflectance });
    expect(box!.centre).toEqual({ x: 0.6, y: room.height / 2, z: 0 });
    expect(box!.half.x).toBeCloseTo(0.05, 12);
    expect(box!.half.y).toBe(room.height / 2);
    expect(box!.half.z).toBe(room.depth / 2);
  });
});

describe('rectanglePatches with cuts', () => {
  it('divides at every cut, so no patch reaches across one', () => {
    const X = { x: 1, y: 0, z: 0 };
    const Z = { x: 0, y: 0, z: 1 };
    const Y = { x: 0, y: 1, z: 0 };
    const cuts = { x: [0.45, 0.55], z: [] };
    const patches = rectanglePatches({ x: -2.5, y: 0, z: -2 }, X, Z, 5, 4, Y, 0.3, 1, cuts);
    for (const patch of patches) {
      const xs = patch.vertices.map((v) => v.x);
      for (const cut of cuts.x) {
        expect(Math.min(...xs) >= cut - 1e-9 || Math.max(...xs) <= cut + 1e-9).toBe(true);
      }
      expect(patch.sizeM).toBeLessThanOrEqual(1);
    }
    // 3 m to the left of the wall in 3 columns, the wall's 0.1 m, 1.95 m in 2: 6 columns of 4.
    expect(patches).toHaveLength(24);
    const area = patches.reduce((sum, patch) => sum + patch.area, 0);
    expect(area).toBeCloseTo(20, 9);
  });
});

describe('a wall across the room', () => {
  it('keeps every lux, direct and bounced, on the lit side', () => {
    // With 0.5 m patches, the floor's patch from x = 0.5 to 1 has its middle
    // beside this wall and sample points on both sides of it: uncut, it would
    // carry light across.
    const across: Wall = { ...divider, position: { x: 0.69, y: 0, z: 0 } };
    const options = { ...DEFAULT_CALCULATION_OPTIONS, patchSizeM: 0.5 };
    const { surfaces } = analyseIlluminance(scene([across]), inputs, undefined, options);
    let litSide = 0;
    for (const { grid, illuminanceLx, covered } of surfaces) {
      grid.points.forEach((point, k) => {
        if (covered[k]) return;
        if (point.x > 0.74) expect(illuminanceLx[k]).toBe(0);
        else if (point.x < 0.64) litSide += illuminanceLx[k]!;
      });
    }
    expect(litSide).toBeGreaterThan(0);
  });

  it('shades the far side of a short wall and leaves the points inside it out', () => {
    const stub: Wall = { ...divider, length: 1, position: { x: 0.6, y: 0, z: 1.5 } };
    const open = analyseIlluminance(scene([]), inputs).surfaces[1]!;
    const walled = analyseIlluminance(scene([stub]), inputs).surfaces[1]!;
    expect(walled.grid.surface).toBe('floor');
    walled.grid.points.forEach((point, k) => {
      // The line from the luminaire at (−1.5, 0) meets the wall's line, x = 0.6,
      // at z = 2.1 · z / (x + 1.5): behind the stub when that's past its end at z = 1.
      const behind = point.x > 0.65 && (2.1 * point.z) / (point.x + 1.5) > 1.05;
      if (behind) expect(walled.directLx[k]).toBe(0);
      const inside = Math.abs(point.x - 0.6) < 0.05 && point.z > 1;
      expect(walled.covered[k]).toBe(inside);
    });
    const before = open.directLx.reduce((a, b) => a + b, 0);
    const after = walled.directLx.reduce((a, b) => a + b, 0);
    expect(after).toBeLessThan(before);
  });

  it('lets light through a doorway, and only through it, to the far side', () => {
    // A door 1 m wide in the wall at x = 0.6, centred on z = 0.
    const withDoor: Wall = { ...divider, doors: [{ offset: 0, width: 1, height: 2.2 }] };
    const floor = analyseIlluminance(scene([withDoor]), inputs).surfaces[1]!;
    let throughDoor = 0;
    floor.grid.points.forEach((point, k) => {
      if (point.x < 0.7) return;
      // The line from the luminaire at (−1.5, 2.7, 0) crosses the wall's line, x = 0.6,
      // at z = 2.1 · z / (x + 1.5) and at a height 2.7 · (x − 0.6) / (x + 1.5): it gets
      // through where that's inside the doorway, with a margin for the jambs' thickness.
      const zAtWall = (2.1 * point.z) / (point.x + 1.5);
      const heightAtWall = (2.7 * (point.x - 0.6)) / (point.x + 1.5);
      const clear = Math.abs(zAtWall) < 0.4 && heightAtWall < 2.1;
      const blocked = Math.abs(zAtWall) > 0.6 || heightAtWall > 2.3;
      if (clear) {
        expect(floor.directLx[k]).toBeGreaterThan(0);
        throughDoor++;
      }
      if (blocked) expect(floor.directLx[k]).toBe(0);
    });
    expect(throughDoor).toBeGreaterThan(0);
  });

  it('lets light through a window over its sill, and not below it (ADR 0088)', () => {
    // A window 1 m wide, from 1 to 2 m up, in the wall at x = 0.6, centred on z = 0.
    const window = { offset: 0, width: 1, sill: 1, height: 1, glazing: 'clear' as const };
    const withWindow: Wall = { ...divider, windows: [window] };
    const floor = analyseIlluminance(scene([withWindow]), inputs).surfaces[1]!;
    let [through, under] = [0, 0];
    floor.grid.points.forEach((point, k) => {
      if (point.x < 0.7) return;
      // As through the doorway: where the line to the luminaire crosses the wall's line.
      const zAtWall = (2.1 * point.z) / (point.x + 1.5);
      const heightAtWall = (2.7 * (point.x - 0.6)) / (point.x + 1.5);
      const clear = Math.abs(zAtWall) < 0.4 && heightAtWall > 1.1 && heightAtWall < 1.9;
      const blocked = Math.abs(zAtWall) > 0.6 || heightAtWall < 0.9 || heightAtWall > 2.1;
      if (clear) {
        expect(floor.directLx[k]).toBeGreaterThan(0);
        through++;
      }
      if (blocked) expect(floor.directLx[k]).toBe(0);
      // Lines that would pass a doorway there, but meet the wall below the sill.
      if (blocked && Math.abs(zAtWall) < 0.4) under++;
    });
    expect(through).toBeGreaterThan(0);
    expect(under).toBeGreaterThan(0);
  });
});
