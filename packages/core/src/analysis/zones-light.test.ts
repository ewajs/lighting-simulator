// Zones in the calculation (ADR 0089): one open to the sky lets daylight in
// as an opening in the ceiling does, and a zone's own floor reflects as
// it's finished.

import { describe, expect, it } from 'vitest';
import { DEFAULT_DAYLIGHT } from '../daylight';
import { catalog, emptyScene, isotropic, room } from '../test-fixtures';
import type { Daylight, Luminaire, RoomWindow, Scene, Zone } from '../types';
import { analyseIlluminance } from './analyse';
import type { AnalysisInputs } from './settings';

const inputs: AnalysisInputs = {
  catalog,
  photometry: () => isotropic(1000),
  modelFile: () => undefined,
};
// 40° N on an equinox noon, as in daylight-analysis.test.ts.
const NOON: Daylight = { ...DEFAULT_DAYLIGHT, latitudeDeg: 40 };
// DEFAULT_ROOM is 5 × 4 × 2.7 m. A zone over the right 2 m of it, the whole depth.
const patio: Zone = {
  id: 'p',
  name: 'Patio',
  position: { x: 1.5, y: 0, z: 0 },
  width: 2,
  depth: 4,
  open: true,
};

describe('a zone open to the sky', () => {
  it('lets daylight in as an unglazed opening of its size in the ceiling does', () => {
    const opening: RoomWindow = {
      id: 'o',
      surface: 'ceiling',
      position: { x: 1.5, y: room.height, z: 0 },
      width: 2,
      height: 4,
      glazing: 'none',
      covering: 'none',
    };
    const floor = (scene: Scene) => analyseIlluminance(scene, inputs).surfaces[1]!;
    const zoned = floor({ ...emptyScene, daylight: NOON, zones: [patio] });
    const windowed = floor({ ...emptyScene, daylight: NOON, windows: [opening] });
    expect(zoned.daylightLx).toEqual(windowed.daylightLx);
    // In the patio, thousands of lux from the overcast sky; beside it, under the ceiling, less.
    // The floor point nearest (x, 0).
    const at = (x: number) => {
      const distance = (k: number) =>
        Math.hypot(zoned.grid.points[k]!.x - x, zoned.grid.points[k]!.z);
      return zoned.grid.points.reduce((best, _, k) => (distance(k) < distance(best) ? k : best), 0);
    };
    expect(zoned.daylightLx[at(1.5)]).toBeGreaterThan(3000);
    expect(zoned.daylightLx[at(-2)]).toBeLessThan(zoned.daylightLx[at(1.5)]! / 3);
  });

  it('has no ceiling to measure over it', () => {
    const ceiling = analyseIlluminance({ ...emptyScene, daylight: NOON, zones: [patio] }, inputs)
      .surfaces[2]!;
    ceiling.grid.points.forEach((point, k) => {
      if (point.x > 0.55) expect(ceiling.covered[k]).toBe(true);
      if (point.x < 0.45) expect(ceiling.covered[k]).toBe(false);
    });
  });
});

describe('a zone’s own floor', () => {
  it('reflects as it’s finished: a dark floor sends less light to the ceiling above it', () => {
    const lamp: Luminaire = {
      id: 'l',
      productId: 'test-recessed',
      position: { x: 0, y: room.height, z: 0 },
      aim: { tiltDeg: 0, panDeg: 0 },
      dimming: 1,
      on: true,
      cct: 3000,
    };
    const dark = { color: '#222222', reflectance: 0.05 };
    const ceiling = (zones: Zone[]) =>
      analyseIlluminance({ ...emptyScene, luminaires: [lamp], zones }, inputs).surfaces[2]!;
    const plain = ceiling([]);
    const darkFloor = ceiling([{ ...patio, open: false, floor: dark }]);
    const sum = (result: typeof plain, side: (x: number) => boolean) =>
      result.grid.points.reduce(
        (total, p, k) => total + (side(p.x) ? result.indirectLx[k]! : 0),
        0,
      );
    const right = (x: number) => x > 1;
    expect(sum(darkFloor, right)).toBeLessThan(0.9 * sum(plain, right));
    // The direct light doesn't change.
    expect(darkFloor.directLx).toEqual(plain.directLx);
  });
});
