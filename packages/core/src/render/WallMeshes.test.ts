import { describe, expect, it } from 'vitest';
import { emptyScene } from '../test-fixtures';
import type { Wall } from '../types';
import { WallMeshes } from './WallMeshes';

// DEFAULT_ROOM is 5 × 4 × 2.7 m.
const wall: Wall = {
  id: 'w',
  axis: 'x',
  position: { x: 0, y: 0, z: 0.8 },
  length: 5,
  thickness: 0.1,
  doors: [],
  windows: [],
};
const window = { offset: 0, width: 1.2, sill: 1, height: 1, glazing: 'clear' as const };

describe('WallMeshes', () => {
  it('rebuilds a wall when a window is added: four boxes round it and its glass (ADR 0088)', () => {
    const meshes = new WallMeshes();
    const sync = (w: Wall) =>
      meshes.sync({ ...emptyScene, walls: [w] }, [], 'realistic', () => undefined);
    sync(wall);
    const root = () => meshes.group.children[0]!;
    expect(root().children).toHaveLength(1);
    sync({ ...wall, windows: [window] });
    expect(root().children).toHaveLength(5);
    // Without glass, an open window has no pane.
    sync({ ...wall, windows: [{ ...window, glazing: 'none' }] });
    expect(root().children).toHaveLength(4);
    meshes.dispose();
  });
});
