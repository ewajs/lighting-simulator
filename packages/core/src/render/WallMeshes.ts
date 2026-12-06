import * as THREE from 'three/webgpu';
import { wallBoxes } from '../openings';
import { wallFaceSurface } from '../finishes';
import { brightnessScale } from '../texture-asset';
import type { Room, Scene, Surface, Wall, WallFace } from '../types';
import { wallBounds } from '../walls';
import { selectionOutline, tagItem } from './overlay';
import { CLAY_COLOR, type RenderMode } from './RoomMeshes';
import { GLASS_LOOK, pane } from './WindowMeshes';
import type { PreparedTexture } from './SurfaceTextures';

/** Gap between a highlighted wall and its outline, in m. */
const HIGHLIGHT_MARGIN = 0.02;

/** A part of an interior wall finished on its own: a long face, or the rest (its ends and top). */
type Part = WallFace | 'rest';
const PARTS: readonly Part[] = ['before', 'after', 'rest'];

/**
 * The texture to draw on a part of a wall finished as `surface`, if it has
 * one and it's ready. `key` names the part, e.g. to keep its previous texture
 * while a new one loads.
 */
export type WallTextureLookup = (key: string, surface: Surface) => PreparedTexture | undefined;

interface Item {
  /** At the wall's centre on the floor: its boxes are children, so moving it is one assignment. */
  readonly root: THREE.Group;
  /** Each part's material, shared by the wall's boxes. */
  readonly materials: Readonly<Record<Part, THREE.MeshStandardMaterial>>;
  /** What the geometry was built for: the wall's size, doors and windows, the room's height and the textures' repeats. */
  readonly shape: string;
  /** The whole wall's extent around its root, doorways included: what the outline follows. */
  readonly bounds: THREE.Box3;
  outline?: THREE.Box3Helper;
}

/**
 * The interior walls (ADR 0083): each the boxes it's made of, from the floor
 * to the ceiling around its doorways (ADR 0085) and windows, with their
 * glass (ADR 0088). Each long face is finished
 * as it's set, the ends and top as the room's walls (ADR 0086), colour or
 * texture. Unlike the room's own walls, they're solid from every side, so
 * they cast shadows and hide what's behind them. A wall is rebuilt when its
 * size, doors or textures' sizes change; moving it only moves its root.
 */
export class WallMeshes {
  readonly group = new THREE.Group();
  readonly #items = new Map<string, Item>();

  /**
   * Matches the meshes to the scene's walls, outlining the highlighted ones.
   * `textureOf` gives each part's texture ready to draw (none in clay mode).
   */
  sync(
    scene: Scene,
    highlighted: readonly string[],
    mode: RenderMode,
    textureOf: WallTextureLookup,
  ): void {
    const present = new Set<string>();
    for (const wall of scene.walls) {
      present.add(wall.id);
      const surfaces = partSurfaces(scene.room, wall);
      const textures = Object.fromEntries(
        PARTS.map((part) => [
          part,
          mode === 'clay' ? undefined : textureOf(`${wall.id}:${part}`, surfaces[part]),
        ]),
      ) as Record<Part, PreparedTexture | undefined>;
      const shape = JSON.stringify([
        mode === 'clay',
        wall.axis,
        wall.length,
        wall.thickness,
        wall.doors,
        wall.windows,
        scene.room.height,
        PARTS.map((part) => [textures[part]?.widthM, textures[part]?.heightM]),
      ]);
      let item = this.#items.get(wall.id);
      if (item && item.shape !== shape) {
        this.#remove(wall.id);
        item = undefined;
      }
      item ??= this.#build(wall, scene.room, shape, textures, mode);
      for (const part of PARTS) finish(item.materials[part], surfaces[part], mode, textures[part]);
      item.root.position.set(wall.position.x, 0, wall.position.z);
      this.#outline(item, highlighted.includes(wall.id));
    }
    for (const id of [...this.#items.keys()]) if (!present.has(id)) this.#remove(id);
  }

  /** Shows or hides all highlight outlines without changing which are highlighted. */
  setOutlinesVisible(visible: boolean): void {
    for (const item of this.#items.values()) if (item.outline) item.outline.visible = visible;
  }

  dispose(): void {
    for (const id of [...this.#items.keys()]) this.#remove(id);
  }

  #build(
    wall: Wall,
    room: Room,
    shape: string,
    textures: Record<Part, PreparedTexture | undefined>,
    mode: RenderMode,
  ): Item {
    const root = new THREE.Group();
    const materials = {
      before: new THREE.MeshStandardMaterial({ roughness: 0.95 }),
      after: new THREE.MeshStandardMaterial({ roughness: 0.95 }),
      rest: new THREE.MeshStandardMaterial({ roughness: 0.95 }),
    };
    // BoxGeometry's faces in order: +x, −x, +y, −y, +z, −z.
    const parts: Part[] =
      wall.axis === 'x'
        ? ['rest', 'rest', 'rest', 'rest', 'after', 'before']
        : ['after', 'before', 'rest', 'rest', 'rest', 'rest'];
    const { x, z } = wall.position;
    for (const { min, max } of wallBoxes(wall, room)) {
      const size = new THREE.Vector3(max.x - min.x, max.y - min.y, max.z - min.z);
      const geometry = new THREE.BoxGeometry(size.x, size.y, size.z);
      textureCoordinates(geometry, size, wall.axis, textures);
      const mesh = new THREE.Mesh(
        geometry,
        parts.map((part) => materials[part]),
      );
      // Placed from the wall's centre on the floor, where its root stands.
      mesh.position.set((min.x + max.x) / 2 - x, (min.y + max.y) / 2, (min.z + max.z) / 2 - z);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      root.add(mesh);
    }
    for (const window of wall.windows) {
      if (window.glazing === 'none') continue;
      // The glass in the middle of the wall's thickness; a look only, the calculation takes it as open.
      const look = GLASS_LOOK[window.glazing];
      const glass = pane(
        window.width,
        window.height,
        0,
        mode === 'clay' ? '#ffffff' : look.color,
        look.opacity,
      );
      const y = window.sill + window.height / 2;
      if (wall.axis === 'x') glass.position.set(window.offset, y, 0);
      else {
        glass.position.set(0, y, window.offset);
        glass.rotation.y = Math.PI / 2;
      }
      root.add(glass);
    }
    tagItem(root, wall.id);
    const { min, max } = wallBounds(wall, room);
    const bounds = new THREE.Box3(
      new THREE.Vector3(min.x - x, min.y, min.z - z),
      new THREE.Vector3(max.x - x, max.y, max.z - z),
    );
    const item: Item = { root, materials, shape, bounds };
    this.group.add(root);
    this.#items.set(wall.id, item);
    return item;
  }

  #outline(item: Item, on: boolean): void {
    if (on && !item.outline) {
      const outline = selectionOutline(item.bounds.clone().expandByScalar(HIGHLIGHT_MARGIN));
      // A child of the wall, so it moves with it.
      item.root.add(outline);
      item.outline = outline;
    } else if (!on && item.outline) {
      this.#removeOutline(item);
    }
  }

  #removeOutline(item: Item): void {
    if (!item.outline) return;
    item.root.remove(item.outline);
    item.outline.dispose();
    delete item.outline;
  }

  #remove(id: string): void {
    const item = this.#items.get(id);
    if (!item) return;
    this.#removeOutline(item);
    this.group.remove(item.root);
    for (const child of item.root.children) {
      if (!(child instanceof THREE.Mesh)) continue;
      (child.geometry as THREE.BufferGeometry).dispose();
      // A window's glass has its own material; the wall's are shared and disposed below.
      if (!Array.isArray(child.material)) (child.material as THREE.Material).dispose();
    }
    for (const material of Object.values(item.materials)) material.dispose();
    this.#items.delete(id);
  }
}

/** How each part of a wall is finished: its faces as set, the rest as the room's walls. */
function partSurfaces(room: Room, wall: Wall): Record<Part, Surface> {
  return {
    before: wallFaceSurface(room, wall, 'before'),
    after: wallFaceSurface(room, wall, 'after'),
    rest: room.surfaces.walls,
  };
}

/** A part's colour, or its texture scaled to its reflectance (ADR 0050); grey in clay. */
function finish(
  material: THREE.MeshStandardMaterial,
  { color, reflectance }: Surface,
  mode: RenderMode,
  texture: PreparedTexture | undefined,
): void {
  const map = mode === 'clay' ? null : (texture?.texture ?? null);
  // A map added or removed changes the shader.
  if (material.map !== map) material.needsUpdate = true;
  material.map = map;
  if (mode === 'clay') material.color.set(CLAY_COLOR);
  else if (texture && map)
    material.color.setScalar(brightnessScale(reflectance, texture.meanLuminance));
  else material.color.set(color);
}

/**
 * Texture coordinates in metres over each face of a box of `size`, from the
 * face's corner, divided by the size of one copy of that face's texture: a
 * texture repeats at its real size, as on the room's walls. A box's own
 * coordinates stretch one copy over each face.
 */
function textureCoordinates(
  geometry: THREE.BufferGeometry,
  size: THREE.Vector3,
  axis: Wall['axis'],
  textures: Record<Part, PreparedTexture | undefined>,
): void {
  const position = geometry.getAttribute('position') as THREE.BufferAttribute;
  const normal = geometry.getAttribute('normal') as THREE.BufferAttribute;
  const uv = geometry.getAttribute('uv') as THREE.BufferAttribute;
  const across = axis === 'x' ? 'z' : 'x';
  for (let i = 0; i < position.count; i++) {
    // From the box's corner, so every face starts at 0.
    const x = position.getX(i) + size.x / 2;
    const y = position.getY(i) + size.y / 2;
    const z = position.getZ(i) + size.z / 2;
    const n = { x: normal.getX(i), z: normal.getZ(i) };
    const part: Part = Math.abs(n[across]) > 0.5 ? (n[across] < 0 ? 'before' : 'after') : 'rest';
    const texture = textures[part];
    const [repeatU, repeatV] = texture ? [texture.widthM, texture.heightM] : [1, 1];
    const [u, v] = Math.abs(n.x) > 0.5 ? [z, y] : Math.abs(n.z) > 0.5 ? [x, y] : [x, z];
    uv.setXY(i, u / repeatU, v / repeatV);
  }
}
