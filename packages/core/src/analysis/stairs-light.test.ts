// Stairs in the calculation (ADR 0090): their steps cast shadows whatever
// the options say, and the floor under them isn't measured.

import { describe, expect, it } from 'vitest';
import { catalog, emptyScene, isotropic, room } from '../test-fixtures';
import type { Luminaire, Stair } from '../types';
import { analyseIlluminance } from './analyse';
import { DEFAULT_CALCULATION_OPTIONS } from './options';
import type { AnalysisInputs } from './settings';

const inputs: AnalysisInputs = {
  catalog,
  photometry: () => isotropic(100),
  modelFile: () => undefined,
};

/** A lamp low on the left, at x = −2.3, 0.5 m up: a stair's steps shadow the floor behind them. */
const low: Luminaire = {
  id: 'l',
  productId: 'test-recessed',
  position: { x: -2.3, y: 0.5, z: 0 },
  aim: { tiltDeg: 0, panDeg: 0 },
  dimming: 1,
  on: true,
  cct: 3000,
};
/** A stair the room's depth wide, from x = −1 to 0, rising to the right up to 1.4 m. */
const stair: Stair = {
  id: 's',
  position: { x: -0.5, y: 0, z: 0 },
  direction: 'x+',
  width: room.depth,
  length: 1,
  height: 1.4,
};

describe('a stair in the calculation', () => {
  it('shadows the floor beyond it, and covers the floor under it, with furniture shadows off', () => {
    const options = {
      ...DEFAULT_CALCULATION_OPTIONS,
      furnitureShadows: false,
      furnitureInBouncedLight: false,
    };
    const floor = (stairs: Stair[]) =>
      analyseIlluminance({ ...emptyScene, luminaires: [low], stairs }, inputs, undefined, options)
        .surfaces[1]!;
    const open = floor([]);
    const stepped = floor([stair]);
    stepped.grid.points.forEach((point, k) => {
      // Beyond the top step, low enough that the line to the lamp crosses the stair.
      if (point.x > 0.2 && point.x < 1.5) expect(stepped.directLx[k]).toBe(0);
      if (point.x < -2.4 + 1e-9) expect(stepped.directLx[k]).toBeCloseTo(open.directLx[k]!, 9);
      expect(stepped.covered[k]).toBe(point.x > -1 && point.x < 0);
    });
  });
});
