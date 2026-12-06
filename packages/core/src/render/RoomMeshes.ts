import * as THREE from 'three/webgpu';
import { brightnessScale } from '../texture-asset';
import { roomWallSurface } from '../finishes';
import type { Room, RoomWall, RoomWindow, Surface, Vec3, Zone } from '../types';
import { windowRect } from '../windows';
import { zoneBounds, zoneRoomWalls } from '../zones';
import type { PreparedTexture } from './SurfaceTextures';

/**
 * How the scene is drawn. Clay replaces surface colours with a neutral grey;
 * illuminance draws the calculated light in false colour over clay furniture
 * and luminaires (ADR 0066).
 */
export type RenderMode = 'realistic' | 'clay' | 'illuminance';

/** Surface colour in clay mode. */
export const CLAY_COLOR = '#dcdcdc';

/** A face of the room's shell: the floor, the ceiling, or one of its four walls (ADR 0086). */
export type RoomFace = 'floor' | 'ceiling' | RoomWall;

/**
 * The texture to draw on a part of the room finished as `surface`, if it has
 * one and it's ready. `key` names the part: a face of the room, or a zone's
 * floor or walls (`zone:<id>:floor`, `zone:<id>:walls`).
 */
export type SurfaceTextureLookup = (key: string, surface: Surface) => PreparedTexture | undefined;

/** A rectangle in a face's own frame: x across it, y up it, from its centre. */
interface Rect {
  readonly x0: number;
  readonly x1: number;
  readonly y0: number;
  readonly y1: number;
}

/** A part of a face finished on its own: a zone's floor or walls (ADR 0089). */
interface Region {
  readonly key: string;
  readonly surface: Surface;
  readonly rect: Rect;
}

/** A face of the room: its size, and where it is. */
interface FaceFrame {
  readonly name: RoomFace;
  readonly width: number;
  readonly height: number;
  readonly position: [number, number, number];
  readonly rotation: [number, number, number];
}

/**
 * The room shell. Surfaces face inward and back faces are culled, so the near
 * walls disappear when the camera orbits from outside (a free cutaway). A
 * textured surface repeats its image at its real size, scaled so its average
 * brightness equals the surface's reflectance (ADR 0050); each wall as it's
 * finished (ADR 0086), and each zone's floor and the walls along it as the
 * zone finishes them (ADR 0089). Each window, and each zone open to the sky,
 * leaves a hole in its wall or the ceiling (ADR 0078); WindowMeshes draws
 * what fills a window. Each face is split into rectangles at the holes' and
 * zones' edges, so a hole may reach the face's edge, as a door does.
 */
export class RoomMeshes {
  readonly group = new THREE.Group();
  /** A material per part finished on its own, by key: a face, or a zone's floor or walls. */
  readonly #materials = new Map<string, THREE.MeshStandardMaterial>();

  /**
   * Rebuilds the room around its `openings` (windows, and zones open to the
   * sky as `zoneOpenings` gives them), with `zones` finishing parts of it;
   * `textureOf` gives the textures ready to draw (none in clay mode).
   */
  update(
    room: Room,
    openings: readonly RoomWindow[],
    zones: readonly Zone[],
    mode: RenderMode,
    textureOf: SurfaceTextureLookup,
  ): void {
    this.#clear();
    const used = new Set<string>();
    for (const face of roomFaces(room)) {
      const surface =
        face.name === 'floor' || face.name === 'ceiling'
          ? room.surfaces[face.name]
          : roomWallSurface(room, face.name);
      const frame = new THREE.Object3D();
      frame.position.set(...face.position);
      frame.rotation.set(...face.rotation);
      frame.updateMatrixWorld(true);
      // The face's own frame: x across it, y up it, centred, as PlaneGeometry would be.
      const toFace = frame.matrixWorld.clone().invert();
      const holes = openings.flatMap((window) => holeIn(window, room, toFace) ?? []);
      const regions = zoneRegions(face.name, zones, room, toFace);
      for (const [key, rects] of splitFace(face, holes, regions)) {
        const own = regions.find((region) => region.key === key)?.surface ?? surface;
        const texture = mode === 'clay' ? undefined : textureOf(key, own);
        const material = this.#material(key, face.name === 'floor');
        finish(material, own, mode, texture);
        used.add(key);
        const mesh = new THREE.Mesh(faceGeometry(face, rects, texture), material);
        mesh.position.set(...face.position);
        mesh.rotation.set(...face.rotation);
        mesh.receiveShadow = true;
        mesh.castShadow = true;
        this.group.add(mesh);
      }
    }
    for (const [key, material] of this.#materials) {
      if (used.has(key)) continue;
      material.dispose();
      this.#materials.delete(key);
    }
  }

  dispose(): void {
    this.#clear();
    for (const material of this.#materials.values()) material.dispose();
    this.#materials.clear();
  }

  /** The material for the part `key`, made the first time it's asked for. */
  #material(key: string, floor: boolean): THREE.MeshStandardMaterial {
    let material = this.#materials.get(key);
    if (!material) {
      material = new THREE.MeshStandardMaterial({ roughness: floor ? 0.85 : 0.95 });
      this.#materials.set(key, material);
    }
    return material;
  }

  #clear(): void {
    for (const child of this.group.children) (child as THREE.Mesh).geometry.dispose();
    this.group.clear();
  }
}

/** The room's six faces, each turned so its own +z faces into the room. */
function roomFaces(room: Room): FaceFrame[] {
  const { width: w, depth: d, height: h } = room;
  const face = (
    name: RoomFace,
    width: number,
    height: number,
    position: FaceFrame['position'],
    rotation: FaceFrame['rotation'],
  ): FaceFrame => ({ name, width, height, position, rotation });
  return [
    face('floor', w, d, [0, 0, 0], [-Math.PI / 2, 0, 0]),
    face('ceiling', w, d, [0, h, 0], [Math.PI / 2, 0, 0]),
    face('wall-z-', w, h, [0, h / 2, -d / 2], [0, 0, 0]),
    face('wall-z+', w, h, [0, h / 2, d / 2], [0, Math.PI, 0]),
    face('wall-x-', d, h, [-w / 2, h / 2, 0], [0, Math.PI / 2, 0]),
    face('wall-x+', d, h, [w / 2, h / 2, 0], [0, -Math.PI / 2, 0]),
  ];
}

/** A part's colour, or its texture scaled to its reflectance (ADR 0050); grey in clay. */
function finish(
  material: THREE.MeshStandardMaterial,
  { color, reflectance }: Surface,
  mode: RenderMode,
  texture: PreparedTexture | undefined,
): void {
  // A map added or removed changes the shader.
  if (material.map !== (texture?.texture ?? null)) material.needsUpdate = true;
  material.map = texture?.texture ?? null;
  if (mode === 'clay') material.color.set(CLAY_COLOR);
  // The photo times this grey averages to the reflectance.
  else if (texture) material.color.setScalar(brightnessScale(reflectance, texture.meanLuminance));
  else material.color.set(color);
}

/** Within this distance of a face, in m, a window is in it: windows sit on their surface's plane. */
const ON_FACE_M = 1e-6;

/**
 * A face split into rectangles at its holes' and regions' edges: those in no
 * hole, grouped by the key of the part they're in (the last region over
 * them, or the face itself).
 */
function splitFace(
  face: FaceFrame,
  holes: readonly Rect[],
  regions: readonly Region[],
): Map<string, Rect[]> {
  const [halfW, halfH] = [face.width / 2, face.height / 2];
  const rects = [...holes, ...regions.map((region) => region.rect)];
  const edges = (low: number, high: number, values: readonly number[]) =>
    [...new Set([low, high, ...values.map((v) => Math.min(Math.max(v, low), high))])].sort(
      (a, b) => a - b,
    );
  const xs = edges(
    -halfW,
    halfW,
    rects.flatMap((r) => [r.x0, r.x1]),
  );
  const ys = edges(
    -halfH,
    halfH,
    rects.flatMap((r) => [r.y0, r.y1]),
  );
  const inside = (r: Rect, x: number, y: number) => x > r.x0 && x < r.x1 && y > r.y0 && y < r.y1;
  const cells = new Map<string, Rect[]>();
  for (let j = 0; j + 1 < ys.length; j++) {
    for (let i = 0; i + 1 < xs.length; i++) {
      const cell = { x0: xs[i]!, x1: xs[i + 1]!, y0: ys[j]!, y1: ys[j + 1]! };
      if (cell.x1 - cell.x0 <= ON_FACE_M || cell.y1 - cell.y0 <= ON_FACE_M) continue;
      const [x, y] = [(cell.x0 + cell.x1) / 2, (cell.y0 + cell.y1) / 2];
      if (holes.some((hole) => inside(hole, x, y))) continue;
      let key: string = face.name;
      for (const region of regions) if (inside(region.rect, x, y)) key = region.key;
      cells.set(key, [...(cells.get(key) ?? []), cell]);
    }
  }
  return cells;
}

/**
 * Rectangles of a face as one geometry facing out of the face's frame (+z),
 * with texture coordinates in m from the face's corner, per texture repeat.
 */
function faceGeometry(
  face: FaceFrame,
  rects: readonly Rect[],
  texture: PreparedTexture | undefined,
): THREE.BufferGeometry {
  const [repeatU, repeatV] = texture
    ? [texture.widthM, texture.heightM]
    : [face.width, face.height];
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  for (const { x0, x1, y0, y1 } of rects) {
    const base = positions.length / 3;
    const corners: readonly (readonly [number, number])[] = [
      [x0, y0],
      [x1, y0],
      [x1, y1],
      [x0, y1],
    ];
    for (const [x, y] of corners) {
      positions.push(x, y, 0);
      uvs.push((x + face.width / 2) / repeatU, (y + face.height / 2) / repeatV);
    }
    // Anticlockwise seen from +z, so the face is in front from the room.
    indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

/**
 * The zones finishing part of a face (ADR 0089), each as its rectangle in
 * the face's frame: on the floor, every zone with a floor of its own; on one
 * of the room's walls, every zone along it with walls of its own, the
 * wall's whole height beside it. None on the ceiling.
 */
function zoneRegions(
  face: RoomFace,
  zones: readonly Zone[],
  room: Room,
  toFace: THREE.Matrix4,
): Region[] {
  if (face === 'ceiling') return [];
  const [w, d, h] = [room.width / 2, room.depth / 2, room.height];
  return zones.flatMap((zone): Region[] => {
    const { x0, x1, z0, z1 } = zoneBounds(zone);
    let corners: readonly [Vec3, Vec3];
    let surface: Surface;
    if (face === 'floor') {
      if (!zone.floor) return [];
      corners = [
        { x: x0, y: 0, z: z0 },
        { x: x1, y: 0, z: z1 },
      ];
      surface = zone.floor;
    } else {
      if (!zone.walls || !zoneRoomWalls(zone, room).includes(face)) return [];
      const at = { 'wall-x-': -w, 'wall-x+': w, 'wall-z-': -d, 'wall-z+': d }[face];
      corners = face.startsWith('wall-x')
        ? [
            { x: at, y: 0, z: z0 },
            { x: at, y: h, z: z1 },
          ]
        : [
            { x: x0, y: 0, z: at },
            { x: x1, y: h, z: at },
          ];
      surface = zone.walls;
    }
    const [a, b] = corners.map((c) => new THREE.Vector3(c.x, c.y, c.z).applyMatrix4(toFace));
    const rect = {
      x0: Math.min(a!.x, b!.x),
      x1: Math.max(a!.x, b!.x),
      y0: Math.min(a!.y, b!.y),
      y1: Math.max(a!.y, b!.y),
    };
    const part = face === 'floor' ? 'floor' : 'walls';
    return [{ key: `zone:${zone.id}:${part}`, surface, rect }];
  });
}

/**
 * A window's hole in one face, in the face's own frame, or nothing if the
 * window isn't in this face: its corners, mapped by `toFace`, must lie on it.
 */
function holeIn(window: RoomWindow, room: Room, toFace: THREE.Matrix4): Rect | undefined {
  const { corner, u, v, width, height } = windowRect(window, room);
  const at = (a: number, b: number) =>
    new THREE.Vector3(
      corner.x + u.x * a + v.x * b,
      corner.y + u.y * a + v.y * b,
      corner.z + u.z * a + v.z * b,
    ).applyMatrix4(toFace);
  const corners = [at(0, 0), at(width, 0), at(width, height), at(0, height)];
  if (corners.some((c) => Math.abs(c.z) > ON_FACE_M)) return undefined;
  const xs = corners.map((c) => c.x);
  const ys = corners.map((c) => c.y);
  return { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) };
}
