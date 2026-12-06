import * as THREE from 'three/webgpu';
import { stairBoxes, stairFinish } from '../stairs';
import { brightnessScale } from '../texture-asset';
import type { Scene, Stair, Surface } from '../types';
import { selectionOutline, tagItem } from './overlay';
import { CLAY_COLOR, type RenderMode } from './RoomMeshes';
import type { PreparedTexture } from './SurfaceTextures';

/** Gap between a highlighted stair and its outline, in m. */
const HIGHLIGHT_MARGIN = 0.02;

/**
 * The texture to draw on a stair finished as `surface`, if it has one and
 * it's ready. `key` names the stair, e.g. to keep its previous texture while
 * a new one loads.
 */
export type StairTextureLookup = (key: string, surface: Surface) => PreparedTexture | undefined;

interface Item {
  readonly root: THREE.Group;
  readonly material: THREE.MeshStandardMaterial;
  /** What the geometry was built for: the stair's shape and its texture's repeat. */
  readonly shape: string;
  outline?: THREE.Box3Helper;
}

/**
 * The stairs (ADR 0090): each its steps, boxes from the floor up to each
 * tread, in its finish, colour or texture repeated at its real size. They
 * cast shadows and are picked as one item.
 */
export class StairMeshes {
  readonly group = new THREE.Group();
  readonly #items = new Map<string, Item>();

  /** Matches the meshes to the scene's stairs, outlining the highlighted ones. */
  sync(
    scene: Scene,
    highlighted: readonly string[],
    mode: RenderMode,
    textureOf: StairTextureLookup,
  ): void {
    const present = new Set<string>();
    for (const stair of scene.stairs) {
      present.add(stair.id);
      const surface = stairFinish(stair);
      const texture = mode === 'clay' ? undefined : textureOf(`stair:${stair.id}`, surface);
      const { direction, width, length, height, position } = stair;
      const shape = JSON.stringify([
        direction,
        width,
        length,
        height,
        position,
        texture?.widthM,
        texture?.heightM,
      ]);
      let item = this.#items.get(stair.id);
      if (item && item.shape !== shape) {
        this.#remove(stair.id);
        item = undefined;
      }
      item ??= this.#build(stair, shape, texture);
      finish(item.material, surface, mode, texture);
      this.#outline(item, highlighted.includes(stair.id));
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

  #build(stair: Stair, shape: string, texture: PreparedTexture | undefined): Item {
    const root = new THREE.Group();
    const material = new THREE.MeshStandardMaterial({ roughness: 0.85 });
    for (const { min, max } of stairBoxes(stair)) {
      const size = new THREE.Vector3(max.x - min.x, max.y - min.y, max.z - min.z);
      const geometry = new THREE.BoxGeometry(size.x, size.y, size.z);
      metreCoordinates(geometry, size, texture);
      const mesh = new THREE.Mesh(geometry, material);
      mesh.position.set((min.x + max.x) / 2, (min.y + max.y) / 2, (min.z + max.z) / 2);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      root.add(mesh);
    }
    tagItem(root, stair.id);
    const item: Item = { root, material, shape };
    this.group.add(root);
    this.#items.set(stair.id, item);
    return item;
  }

  #outline(item: Item, on: boolean): void {
    if (on && !item.outline) {
      const box = new THREE.Box3();
      for (const child of item.root.children) box.expandByObject(child);
      const outline = selectionOutline(box.expandByScalar(HIGHLIGHT_MARGIN));
      item.root.add(outline);
      item.outline = outline;
    } else if (!on && item.outline) {
      item.root.remove(item.outline);
      item.outline.dispose();
      delete item.outline;
    }
  }

  #remove(id: string): void {
    const item = this.#items.get(id);
    if (!item) return;
    if (item.outline) item.outline.dispose();
    this.group.remove(item.root);
    for (const child of item.root.children) {
      if (child instanceof THREE.Mesh) (child.geometry as THREE.BufferGeometry).dispose();
    }
    item.material.dispose();
    this.#items.delete(id);
  }
}

/** A stair's colour, or its texture scaled to its reflectance (ADR 0050); grey in clay. */
function finish(
  material: THREE.MeshStandardMaterial,
  { color, reflectance }: Surface,
  mode: RenderMode,
  texture: PreparedTexture | undefined,
): void {
  const map = mode === 'clay' ? null : (texture?.texture ?? null);
  if (material.map !== map) material.needsUpdate = true;
  material.map = map;
  if (mode === 'clay') material.color.set(CLAY_COLOR);
  else if (texture && map)
    material.color.setScalar(brightnessScale(reflectance, texture.meanLuminance));
  else material.color.set(color);
}

/**
 * Texture coordinates in m over each face of a box of `size`, from the
 * face's corner, per copy of the texture: it repeats at its real size.
 */
function metreCoordinates(
  geometry: THREE.BufferGeometry,
  size: THREE.Vector3,
  texture: PreparedTexture | undefined,
): void {
  const position = geometry.getAttribute('position') as THREE.BufferAttribute;
  const normal = geometry.getAttribute('normal') as THREE.BufferAttribute;
  const uv = geometry.getAttribute('uv') as THREE.BufferAttribute;
  const [repeatU, repeatV] = texture ? [texture.widthM, texture.heightM] : [1, 1];
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i) + size.x / 2;
    const y = position.getY(i) + size.y / 2;
    const z = position.getZ(i) + size.z / 2;
    const [u, v] =
      Math.abs(normal.getX(i)) > 0.5 ? [z, y] : Math.abs(normal.getZ(i)) > 0.5 ? [x, y] : [x, z];
    uv.setXY(i, u / repeatU, v / repeatV);
  }
}
