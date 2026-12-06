// Preview entries for the house pieces (ADR 0093). Each id renders with
// ?piece=<id>; together with ?group=kitchen or ?group=house.

import { bathtub, toilet, vanity } from '../../../../packages/core/src/render/furniture/bathroom';
import { car, roundTable, rug } from '../../../../packages/core/src/render/furniture/extras';
import {
  cooker,
  fridge,
  kitchenCounter,
  wallCabinet,
} from '../../../../packages/core/src/render/furniture/kitchen';
import {
  displayCabinet,
  sideboard,
  wardrobe,
} from '../../../../packages/core/src/render/furniture/storage';
import type { PreviewPiece } from './preview-types';

export const KITCHEN: Record<string, PreviewPiece> = {
  kitchenCounter: {
    build: kitchenCounter,
    size: { width: 2.4, depth: 0.6, height: 0.9 },
    main: 'oak',
    accent: 'slate',
    at: [-1.4, -1.3],
  },
  wallCabinet: {
    build: wallCabinet,
    size: { width: 1.2, depth: 0.35, height: 0.7 },
    main: 'oak',
    accent: 'metal',
    at: [-1.4, 1.85],
    onWall: true,
  },
  cooker: {
    build: cooker,
    size: { width: 0.6, depth: 0.6, height: 0.9 },
    main: 'steel',
    accent: 'metal',
    at: [0.3, -1.3],
  },
  fridge: {
    build: fridge,
    size: { width: 0.7, depth: 0.7, height: 1.8 },
    main: 'white',
    accent: 'steel',
    at: [1.25, -1.25],
  },
  roundTable: {
    build: roundTable,
    size: { width: 1.2, depth: 1.2, height: 0.75 },
    main: 'oak',
    accent: 'walnut',
    at: [2.6, 0.2],
  },
};

export const HOUSE: Record<string, PreviewPiece> = {
  sideboard: {
    build: sideboard,
    size: { width: 1.6, depth: 0.45, height: 0.8 },
    main: 'walnut',
    accent: 'walnut',
    at: [-3.2, -1.35],
  },
  displayCabinet: {
    build: displayCabinet,
    size: { width: 1.0, depth: 0.42, height: 1.9 },
    main: 'charcoal',
    accent: 'white',
    at: [-1.8, -1.35],
  },
  wardrobe: {
    build: wardrobe,
    size: { width: 1.6, depth: 0.6, height: 2.2 },
    main: 'white',
    accent: 'metal',
    at: [-0.3, -1.25],
  },
  vanity: {
    build: vanity,
    size: { width: 1.0, depth: 0.5, height: 0.85 },
    main: 'oak',
    accent: 'white',
    at: [1.2, -1.3],
  },
  toilet: {
    build: toilet,
    size: { width: 0.4, depth: 0.65, height: 0.8 },
    main: 'white',
    accent: 'white',
    at: [2.2, -1.2],
  },
  bathtub: {
    build: bathtub,
    size: { width: 1.6, depth: 0.7, height: 0.55 },
    main: 'white',
    accent: 'white',
    at: [3.4, -1.2],
  },
  rug: {
    build: rug,
    size: { width: 2.0, depth: 1.4, height: 0.01 },
    main: 'terracotta',
    accent: 'linen',
    at: [-2.2, 0.8],
  },
  car: {
    build: car,
    size: { width: 4.3, depth: 1.8, height: 1.45 },
    main: 'slate',
    accent: 'charcoal',
    at: [1.6, 1.4],
  },
};
