import { describe, expect, it } from 'vitest';
import {
  parseScene,
  SCENE_FILE_EXTENSION,
  SCENE_FILE_FORMAT,
  SCENE_FILE_VERSION,
  SceneFileError,
  serializeScene,
  unknownProducts,
  type SceneFileProblem,
} from './scene-file';
import { Simulator } from './simulator';
import { catalog } from './test-fixtures';
import type { Scene } from './types';
import { DEFAULT_DAYLIGHT } from './daylight';

/** A scene with a bit of everything: a textured floor, luminaires, furniture, windows and a wall. */
function sampleScene(): Scene {
  const sim = new Simulator({ catalog });
  sim.setSurface('floor', { texture: 'oak-planks', reflectance: 0.3 });
  sim.addLuminaire('test-track', { at: { x: 1, z: 0 }, aim: { tiltDeg: 30, panDeg: 90 } });
  sim.addLuminaire('test-pendant', { dimming: 0.5, on: false });
  sim.addFurniture('sofa', { at: { x: -1, z: 1 }, rotationDeg: 90, finish: { main: 'slate' } });
  sim.addWindow('window', { surface: 'wall-x+', glazing: 'tinted', covering: 'sheer' });
  sim.addWindow('skylight');
  sim.addWall('z', { at: { x: 1.5, z: 0 } });
  return sim.scene;
}

/** The text of a file with this scene data, at this version. */
const fileWith = (scene: unknown, version: unknown = SCENE_FILE_VERSION) =>
  JSON.stringify({ format: SCENE_FILE_FORMAT, version, scene });

/** The problem parseScene reports for `text`, and its message. */
function failure(text: string): { problem: SceneFileProblem; message: string } {
  try {
    parseScene(text);
  } catch (error) {
    if (error instanceof SceneFileError) return { problem: error.problem, message: error.message };
    throw error;
  }
  throw new Error('parseScene accepted it');
}

describe('serializeScene and parseScene', () => {
  it('round-trip a scene', () => {
    const scene = sampleScene();
    const text = serializeScene(scene);
    expect(JSON.parse(text)).toMatchObject({
      format: 'lux-studio-scene',
      version: SCENE_FILE_VERSION,
    });
    expect(parseScene(text).windows).toHaveLength(2);
    expect(parseScene(text).walls).toHaveLength(1);
    expect(parseScene(text)).toEqual(scene);
    expect(SCENE_FILE_EXTENSION).toBe('.luxstudio.json');
  });

  it('keeps only the fields it knows', () => {
    const scene = sampleScene();
    const [first, ...rest] = scene.luminaires;
    const extended = {
      ...scene,
      notes: 'from another tool',
      luminaires: [{ ...first, colour: 'red' }, ...rest],
    };
    const read = parseScene(fileWith(extended));
    expect(read).not.toHaveProperty('notes');
    expect(read.luminaires[0]).not.toHaveProperty('colour');
  });

  it('tells other files apart from damaged scene files', () => {
    expect(failure('not json').problem).toBe('not-a-scene');
    expect(failure('{"name": "package.json"}').problem).toBe('not-a-scene');
    const newer = failure(fileWith(sampleScene(), SCENE_FILE_VERSION + 1));
    expect(newer.problem).toBe('newer-version');
    expect(newer.message).toMatch(
      new RegExp(`version ${SCENE_FILE_VERSION + 1}.*up to ${SCENE_FILE_VERSION}`),
    );
    expect(failure(fileWith(sampleScene(), 0.5)).problem).toBe('invalid');
  });

  it('names the first field that is missing, of the wrong type or out of range', () => {
    const scene = sampleScene();
    const [lamp, pendant] = scene.luminaires;
    const [sofa] = scene.furniture;
    const message = (broken: unknown) => failure(fileWith(broken)).message;
    const { floor, ceiling } = scene.room.surfaces;
    expect(
      failure(fileWith({ ...scene, room: { ...scene.room, surfaces: { floor, ceiling } } })),
    ).toEqual({
      problem: 'invalid',
      message: 'walls must be an object',
    });
    expect(message({ ...scene, luminaires: [lamp, { ...pendant, on: 'yes' }] })).toBe(
      'luminaires[1].on must be true or false',
    );
    expect(message({ ...scene, luminaires: [{ ...lamp, dimming: 3 }, pendant] })).toMatch(
      /dimming/,
    );
    expect(
      message({
        ...scene,
        furniture: [{ ...sofa, kind: 'throne' }],
        windows: [],
        walls: [],
        zones: [],
        stairs: [],
        daylight: DEFAULT_DAYLIGHT,
      }),
    ).toMatch(/throne/);
    expect(
      message({
        ...scene,
        furniture: [{ ...sofa, id: lamp!.id }],
        windows: [],
        walls: [],
        zones: [],
        stairs: [],
        daylight: DEFAULT_DAYLIGHT,
      }),
    ).toMatch(/share the id/);
    expect(message({ ...scene, furniture: null })).toBe('furniture must be a list');
  });

  it('reads a version 1 file, from before windows, as a scene without windows', () => {
    const { room, luminaires, furniture } = sampleScene();
    const read = parseScene(fileWith({ room, luminaires, furniture }, 1));
    expect(read.windows).toEqual([]);
    expect(read.daylight).toEqual(DEFAULT_DAYLIGHT);
    expect(read.luminaires).toHaveLength(2);
  });

  it('reads a version 2 file, from before interior walls, as a scene without walls', () => {
    const before: Record<string, unknown> = { ...sampleScene() };
    delete before.walls;
    const read = parseScene(fileWith(before, 2));
    expect(read.walls).toEqual([]);
    expect(read.windows).toHaveLength(2);
  });

  it('reads a version 3 file, from before doorways, as walls without doors', () => {
    const scene = sampleScene();
    const walls = scene.walls.map((wall) => {
      const before: Record<string, unknown> = { ...wall };
      delete before.doors;
      return before;
    });
    expect(parseScene(fileWith({ ...scene, walls }, 3)).walls[0]!.doors).toEqual([]);
  });

  it("keeps a wall's doors, and refuses one without a width", () => {
    const scene = sampleScene();
    const [wall] = scene.walls;
    const door = { offset: 0.5, width: 0.8, height: 2 };
    const withDoor = { ...scene, walls: [{ ...wall!, doors: [door] }] };
    expect(parseScene(serializeScene(withDoor)).walls[0]!.doors).toEqual([door]);
    const broken = { ...scene, walls: [{ ...wall!, doors: [{ ...door, width: 0 }] }] };
    expect(failure(fileWith(broken)).message).toMatch(/doors\[0\]\.width/);
  });

  it("reads a version 6 file's walls without windows; keeps windows, and refuses a solid one", () => {
    const scene = sampleScene();
    const walls = scene.walls.map((wall) => {
      const before: Record<string, unknown> = { ...wall };
      delete before.windows;
      return before;
    });
    expect(parseScene(fileWith({ ...scene, walls }, 6)).walls[0]!.windows).toEqual([]);
    const [wall] = scene.walls;
    const window = { offset: 0, width: 1.2, sill: 1, height: 1, glazing: 'frosted' as const };
    const withWindow = { ...scene, walls: [{ ...wall!, windows: [window] }] };
    expect(parseScene(serializeScene(withWindow)).walls[0]!.windows).toEqual([window]);
    const solid = { ...scene, walls: [{ ...wall!, windows: [{ ...window, glazing: 'opaque' }] }] };
    expect(failure(fileWith(solid)).message).toMatch(/windows\[0\] has an unknown glazing/);
  });

  it('reads a version 7 file without zones; keeps zones, and refuses one without a name', () => {
    const scene = sampleScene();
    const before: Record<string, unknown> = { ...scene };
    delete before.zones;
    expect(parseScene(fileWith(before, 7)).zones).toEqual([]);
    const zone = {
      id: 'z',
      name: 'Patio',
      position: { x: 1, y: 0, z: 0 },
      width: 2,
      depth: 3,
      open: true,
      floor: { color: '#8a8a80', reflectance: 0.3 },
    };
    expect(parseScene(serializeScene({ ...scene, zones: [zone] })).zones).toEqual([zone]);
    const unnamed: Record<string, unknown> = { ...zone };
    delete unnamed.name;
    expect(failure(fileWith({ ...scene, zones: [unnamed] })).message).toMatch(/zones\[0\]\.name/);
  });

  it("keeps walls' own finishes, and refuses one for a wall that doesn't exist", () => {
    const scene = sampleScene();
    const accent = { color: '#2f4a6b', reflectance: 0.2 };
    const finished = {
      ...scene,
      room: { ...scene.room, wallFinishes: { 'wall-z-': accent } },
      walls: scene.walls.map((wall) => ({ ...wall, finishes: { after: accent } })),
    };
    expect(parseScene(serializeScene(finished))).toEqual(finished);
    const unknown = { ...finished, room: { ...finished.room, wallFinishes: { roof: accent } } };
    expect(failure(fileWith(unknown)).message).toMatch(/unknown wall "roof"/);
    const sideways = { ...finished, walls: [{ ...finished.walls[0]!, finishes: { top: accent } }] };
    expect(failure(fileWith(sideways)).message).toMatch(/unknown face "top"/);
  });

  it('refuses a wall with an unknown axis or no length', () => {
    const scene = sampleScene();
    const [wall] = scene.walls;
    expect(failure(fileWith({ ...scene, walls: [{ ...wall, axis: 'y' }] })).message).toMatch(
      /axis "y"/,
    );
    expect(failure(fileWith({ ...scene, walls: [{ ...wall, length: 0 }] })).message).toMatch(
      /length/,
    );
    expect(
      failure(fileWith({ ...scene, walls: [{ ...wall, id: scene.windows[0]!.id }] })).message,
    ).toMatch(/share the id/);
  });

  it('keeps the daylight, and refuses an impossible one', () => {
    const scene = { ...sampleScene(), daylight: { ...DEFAULT_DAYLIGHT, sky: 'clear' as const } };
    expect(parseScene(serializeScene(scene)).daylight.sky).toBe('clear');
    const daylight = { ...DEFAULT_DAYLIGHT, month: 13 };
    expect(failure(fileWith({ ...scene, daylight })).message).toMatch(/daylight.month/);
    expect(failure(fileWith({ ...scene, daylight: undefined })).message).toMatch(/daylight/);
  });

  it('refuses a window with an unknown glazing or surface', () => {
    const scene = sampleScene();
    const [first, ...rest] = scene.windows;
    expect(
      failure(fileWith({ ...scene, windows: [{ ...first, glazing: 'stained' }, ...rest] })).message,
    ).toMatch(/glazing "stained"/);
    expect(
      failure(fileWith({ ...scene, windows: [{ ...first, surface: 'floor' }, ...rest] })).message,
    ).toMatch(/surface "floor"/);
  });

  it('upgrades files from older versions step by step', () => {
    // As if version 2 had added furniture: a version-1 file without any still opens.
    const { room, luminaires } = sampleScene();
    const addFurniture = (scene: unknown) => ({
      ...(scene as object),
      furniture: [],
      windows: [],
      walls: [],
      zones: [],
      stairs: [],
      daylight: DEFAULT_DAYLIGHT,
    });
    const scene = parseScene(fileWith({ room, luminaires }, 1), [addFurniture]);
    expect(scene.furniture).toEqual([]);
    expect(scene.luminaires).toEqual(luminaires);
  });
});

describe('unknownProducts', () => {
  it('lists the products a scene uses that the catalog lacks, each once', () => {
    const scene = sampleScene();
    const elsewhere = {
      ...scene,
      luminaires: scene.luminaires.map((l) => ({ ...l, productId: 'acme-spot' })),
    };
    expect(unknownProducts(scene, catalog)).toEqual([]);
    expect(unknownProducts(elsewhere, catalog)).toEqual(['acme-spot']);
  });
});

describe('Simulator.setScene', () => {
  it('replaces the scene as one undo step', () => {
    const sim = new Simulator({ catalog });
    sim.addLuminaire('test-recessed');
    const before = sim.scene;
    const opened = sampleScene();
    sim.setScene(opened);
    expect(sim.scene).toBe(opened);
    sim.undo();
    expect(sim.scene).toBe(before);
  });

  it('rejects an invalid scene, leaving the current one', () => {
    const sim = new Simulator({ catalog });
    const before = sim.scene;
    const { room } = sampleScene();
    expect(() =>
      sim.setScene({
        room: { ...room, width: 0 },
        luminaires: [],
        furniture: [],
        windows: [],
        walls: [],
        zones: [],
        stairs: [],
        daylight: DEFAULT_DAYLIGHT,
      }),
    ).toThrow(/room.width/);
    expect(sim.scene).toBe(before);
    expect(sim.canUndo()).toBe(false);
  });
});
