import * as THREE from 'three/webgpu';
import { brightnessScale } from '../texture-asset';
import type { Room, Scene, Wall } from '../types';
import { wallBoxes } from '../doors';
import { wallBounds } from '../walls';
import { selectionOutline, tagItem } from './overlay';
import { CLAY_COLOR, type RenderMode } from './RoomMeshes';
import type { PreparedTexture } from './SurfaceTextures';

/** Gap between a highlighted wall and its outline, in m. */
const HIGHLIGHT_MARGIN = 0.02;

interface Item {
  /** At the wall's centre on the floor: its boxes are children, so moving it is one assignment. */
  readonly root: THREE.Group;
  /** What the geometry was built for: the wall's size and doors, the room's height and the texture's repeat. */
  readonly shape: string;
  /** The whole wall's extent around its root, doorways included: what the outline follows. */
  readonly bounds: THREE.Box3;
  outline?: THREE.Box3Helper;
}

/**
 * The interior walls (ADR 0083): each the boxes it's made of, from the floor
 * to the ceiling around its doorways (ADR 0085), finished as the room's walls
 * are, colour or texture. Unlike the room's own walls, they're solid from
 * every side, so they cast shadows and hide what's behind them. A wall is
 * rebuilt when its size or doors change; moving it only moves its root.
 */
export class WallMeshes {
  readonly group = new THREE.Group();
  readonly #material = new THREE.MeshStandardMaterial({ roughness: 0.95 });
  readonly #items = new Map<string, Item>();

  /**
   * Matches the meshes to the scene's walls, outlining the highlighted ones.
   * `texture` is the room walls' texture ready to draw, if they have one and
   * the mode shows it.
   */
  sync(
    scene: Scene,
    highlighted: readonly string[],
    mode: RenderMode,
    texture: PreparedTexture | undefined,
  ): void {
    this.#finish(scene.room, mode, texture);
    const present = new Set<string>();
    for (const wall of scene.walls) {
      present.add(wall.id);
      const shape = JSON.stringify([
        wall.axis,
        wall.length,
        wall.thickness,
        wall.doors,
        scene.room.height,
        texture?.widthM,
        texture?.heightM,
      ]);
      let item = this.#items.get(wall.id);
      if (item && item.shape !== shape) {
        this.#remove(wall.id);
        item = undefined;
      }
      item ??= this.#build(wall, scene.room, shape, texture);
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
    this.#material.dispose();
  }

  /** The room walls' colour, or their texture scaled to their reflectance (ADR 0050); grey in clay. */
  #finish(room: Room, mode: RenderMode, texture: PreparedTexture | undefined): void {
    const material = this.#material;
    const map = mode === 'clay' ? null : (texture?.texture ?? null);
    // A map added or removed changes the shader.
    if (material.map !== map) material.needsUpdate = true;
    material.map = map;
    const { color, reflectance } = room.surfaces.walls;
    if (mode === 'clay') material.color.set(CLAY_COLOR);
    else if (texture && map)
      material.color.setScalar(brightnessScale(reflectance, texture.meanLuminance));
    else material.color.set(color);
  }

  #build(wall: Wall, room: Room, shape: string, texture: PreparedTexture | undefined): Item {
    const root = new THREE.Group();
    const { x, z } = wall.position;
    for (const { min, max } of wallBoxes(wall, room)) {
      const size = new THREE.Vector3(max.x - min.x, max.y - min.y, max.z - min.z);
      const geometry = new THREE.BoxGeometry(size.x, size.y, size.z);
      textureCoordinates(geometry, size, texture);
      const mesh = new THREE.Mesh(geometry, this.#material);
      // Placed from the wall's centre on the floor, where its root stands.
      mesh.position.set((min.x + max.x) / 2 - x, (min.y + max.y) / 2, (min.z + max.z) / 2 - z);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      root.add(mesh);
    }
    tagItem(root, wall.id);
    const { min, max } = wallBounds(wall, room);
    const bounds = new THREE.Box3(
      new THREE.Vector3(min.x - x, min.y, min.z - z),
      new THREE.Vector3(max.x - x, max.y, max.z - z),
    );
    const item: Item = { root, shape, bounds };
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
      if (child instanceof THREE.Mesh) (child.geometry as THREE.BufferGeometry).dispose();
    }
    this.#items.delete(id);
  }
}

/**
 * Texture coordinates in metres over each face of a box of `size`, from the
 * face's corner, divided by one texture copy's size: a texture repeats at its
 * real size, as on the room's walls. A box's own coordinates stretch one copy
 * over each face.
 */
function textureCoordinates(
  geometry: THREE.BufferGeometry,
  size: THREE.Vector3,
  texture: PreparedTexture | undefined,
): void {
  const position = geometry.getAttribute('position') as THREE.BufferAttribute;
  const normal = geometry.getAttribute('normal') as THREE.BufferAttribute;
  const uv = geometry.getAttribute('uv') as THREE.BufferAttribute;
  const [repeatU, repeatV] = texture ? [texture.widthM, texture.heightM] : [1, 1];
  for (let i = 0; i < position.count; i++) {
    // From the box's corner, so every face starts at 0.
    const x = position.getX(i) + size.x / 2;
    const y = position.getY(i) + size.y / 2;
    const z = position.getZ(i) + size.z / 2;
    const [u, v] =
      Math.abs(normal.getX(i)) > 0.5 ? [z, y] : Math.abs(normal.getZ(i)) > 0.5 ? [x, y] : [x, z];
    uv.setXY(i, u / repeatU, v / repeatV);
  }
}
