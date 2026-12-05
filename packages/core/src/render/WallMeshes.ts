import * as THREE from 'three/webgpu';
import { brightnessScale } from '../texture-asset';
import type { Room, Scene, Wall } from '../types';
import { wallBounds } from '../walls';
import { selectionOutline, tagItem } from './overlay';
import { CLAY_COLOR, type RenderMode } from './RoomMeshes';
import type { PreparedTexture } from './SurfaceTextures';

/** Gap between a highlighted wall and its outline, in m. */
const HIGHLIGHT_MARGIN = 0.02;

interface Item {
  readonly mesh: THREE.Mesh;
  /** What the geometry was built for: the wall's size, the room's height and the texture's repeat. */
  readonly shape: string;
  outline?: THREE.Box3Helper;
}

/**
 * The interior walls (ADR 0083): one box per wall, from the floor to the
 * ceiling, finished as the room's walls are, colour or texture. Unlike the
 * room's own walls, they're solid from every side, so they cast shadows and
 * hide what's behind them. A wall's box is rebuilt when its size changes;
 * moving it only moves its mesh.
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
      item.mesh.position.set(wall.position.x, scene.room.height / 2, wall.position.z);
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
    const { min, max } = wallBounds(wall, room);
    const size = new THREE.Vector3(max.x - min.x, max.y - min.y, max.z - min.z);
    const geometry = new THREE.BoxGeometry(size.x, size.y, size.z);
    textureCoordinates(geometry, size, texture);
    const mesh = new THREE.Mesh(geometry, this.#material);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    tagItem(mesh, wall.id);
    const item: Item = { mesh, shape };
    this.group.add(mesh);
    this.#items.set(wall.id, item);
    return item;
  }

  #outline(item: Item, on: boolean): void {
    if (on && !item.outline) {
      item.mesh.geometry.computeBoundingBox();
      const box = item.mesh.geometry.boundingBox!.clone().expandByScalar(HIGHLIGHT_MARGIN);
      const outline = selectionOutline(box);
      // A child of the wall, so it moves with it.
      item.mesh.add(outline);
      item.outline = outline;
    } else if (!on && item.outline) {
      this.#removeOutline(item);
    }
  }

  #removeOutline(item: Item): void {
    if (!item.outline) return;
    item.mesh.remove(item.outline);
    item.outline.dispose();
    delete item.outline;
  }

  #remove(id: string): void {
    const item = this.#items.get(id);
    if (!item) return;
    this.#removeOutline(item);
    this.group.remove(item.mesh);
    item.mesh.geometry.dispose();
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
