import * as THREE from 'three/webgpu';
import type { Scene } from '../types';
import { zoneBounds } from '../zones';
import { selectionOutline } from './overlay';

/** How high a zone's outline reaches above the floor, in m: a flat frame. */
const OUTLINE_HEIGHT_M = 0.02;

/**
 * The selected zones' outlines (ADR 0089): a flat frame round each on the
 * floor. The zones themselves are drawn by RoomMeshes, as parts of the
 * room's floor and walls, and holes in its ceiling.
 */
export class ZoneMeshes {
  readonly group = new THREE.Group();
  readonly #outlines = new Map<
    string,
    { readonly key: string; readonly helper: THREE.Box3Helper }
  >();

  /** Outlines the highlighted zones, where they are now. */
  sync(scene: Scene, highlighted: readonly string[]): void {
    const shown = new Set<string>();
    for (const zone of scene.zones) {
      if (!highlighted.includes(zone.id)) continue;
      shown.add(zone.id);
      const { x0, x1, z0, z1 } = zoneBounds(zone);
      const key = JSON.stringify([x0, x1, z0, z1]);
      const current = this.#outlines.get(zone.id);
      if (current?.key === key) continue;
      if (current) this.#remove(zone.id);
      const helper = selectionOutline(
        new THREE.Box3(new THREE.Vector3(x0, 0, z0), new THREE.Vector3(x1, OUTLINE_HEIGHT_M, z1)),
      );
      this.group.add(helper);
      this.#outlines.set(zone.id, { key, helper });
    }
    for (const id of [...this.#outlines.keys()]) if (!shown.has(id)) this.#remove(id);
  }

  /** Shows or hides the outlines without changing which are highlighted. */
  setOutlinesVisible(visible: boolean): void {
    this.group.visible = visible;
  }

  dispose(): void {
    for (const id of [...this.#outlines.keys()]) this.#remove(id);
  }

  #remove(id: string): void {
    const outline = this.#outlines.get(id);
    if (!outline) return;
    this.group.remove(outline.helper);
    outline.helper.dispose();
    this.#outlines.delete(id);
  }
}
