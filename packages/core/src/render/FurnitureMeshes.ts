import * as THREE from 'three/webgpu';
import { finishOf } from '../furniture-kinds';
import { DEG } from '../math';
import type { Furniture, Scene } from '../types';
import { PIECE_BUILDERS } from './furniture/builders';
import { disposePiece } from './furniture/style';
import { selectionOutline, tagItem } from './overlay';
import { CLAY_COLOR, type RenderMode } from './RoomMeshes';

/** Gap between a highlighted piece and its outline, in m. */
const HIGHLIGHT_MARGIN = 0.02;
/** Clay furniture is a little rougher than the room, so it reads as matte card. */
const CLAY_ROUGHNESS = 0.9;

interface Item {
  /** The piece as drawn: kind, size and finishes it was built with. */
  piece: Furniture;
  readonly mode: RenderMode;
  readonly root: THREE.Group;
  /** The piece's extent around its own origin, unturned: what the outline follows. */
  readonly bounds: THREE.Box3;
  /** For a model piece, the parsed model it was drawn from: its geometry and materials are the model's, shared. */
  readonly model: THREE.Object3D | undefined;
  outline?: THREE.Box3Helper;
}

/**
 * A model piece's parsed model (ADR 0094), once it's ready: undefined while
 * it loads, or if it can't be used, when the piece is drawn as a box.
 */
export type FurnitureModelLookup = (piece: Furniture) => THREE.Object3D | undefined;

/**
 * Keeps one built piece per furniture item in sync with the scene (ADR 0047).
 * A piece is rebuilt when its kind, size, finishes or the render mode change;
 * moving or turning it only moves its root.
 */
export class FurnitureMeshes {
  readonly group = new THREE.Group();
  readonly #items = new Map<string, Item>();
  /** In clay mode every part shares these, one per face side. */
  readonly #clay = {
    single: clayMaterial(THREE.FrontSide),
    double: clayMaterial(THREE.DoubleSide),
  };

  sync(
    scene: Scene,
    highlighted: readonly string[],
    mode: RenderMode,
    modelOf: FurnitureModelLookup = () => undefined,
  ): void {
    const present = new Set<string>();
    for (const piece of scene.furniture) {
      present.add(piece.id);
      const model = piece.kind === 'model' ? modelOf(piece) : undefined;
      let item = this.#items.get(piece.id);
      if (item && (!sameBuild(item, piece, mode) || item.model !== model)) {
        this.#remove(piece.id);
        item = undefined;
      }
      item ??= this.#build(piece, mode, model);
      item.piece = piece;
      const { x, y, z } = piece.position;
      item.root.position.set(x, y, z);
      item.root.rotation.set(0, piece.rotationDeg * DEG, 0);
      this.#outline(item, highlighted.includes(piece.id));
    }
    for (const id of [...this.#items.keys()]) if (!present.has(id)) this.#remove(id);
  }

  /** Shows or hides all highlight outlines without changing which are highlighted. */
  setOutlinesVisible(visible: boolean): void {
    for (const item of this.#items.values()) if (item.outline) item.outline.visible = visible;
  }

  dispose(): void {
    for (const id of [...this.#items.keys()]) this.#remove(id);
    this.#clay.single.dispose();
    this.#clay.double.dispose();
  }

  #build(piece: Furniture, mode: RenderMode, model: THREE.Object3D | undefined): Item {
    const finishes = { main: finishOf(piece.finish.main), accent: finishOf(piece.finish.accent) };
    const root = model ? fitted(model, piece) : PIECE_BUILDERS[piece.kind](piece.size, finishes);
    // A model's materials are shared with it: swapped for clay, not freed.
    if (mode === 'clay') this.#toClay(root, !model);
    tagItem(root, piece.id);
    // Measured before it is placed, so the outline can turn with it.
    root.updateMatrixWorld(true);
    const bounds = new THREE.Box3().setFromObject(root, true);
    const item: Item = { piece, mode, root, bounds, model };
    this.group.add(root);
    this.#items.set(piece.id, item);
    return item;
  }

  /** Swaps every part's material for the shared clay one, freeing the originals if they're the piece's own. */
  #toClay(root: THREE.Object3D, own = true): void {
    const originals = new Set<THREE.Material>();
    root.traverse((object) => {
      if (!(object instanceof THREE.Mesh)) return;
      const material = object.material as THREE.Material;
      originals.add(material);
      object.material = material.side === THREE.DoubleSide ? this.#clay.double : this.#clay.single;
    });
    if (own) originals.forEach((material) => material.dispose());
  }

  #outline(item: Item, on: boolean): void {
    if (on && !item.outline) {
      const outline = selectionOutline(item.bounds.clone().expandByScalar(HIGHLIGHT_MARGIN));
      // A child of the piece, so it turns with it.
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
    // A model's geometry and materials are the model's; clay materials are shared too.
    if (item.model) {
      // Nothing of its own to free.
    } else if (item.mode === 'clay') {
      item.root.traverse((object) => {
        if (object instanceof THREE.Mesh) (object.geometry as THREE.BufferGeometry).dispose();
      });
    } else {
      disposePiece(item.root);
    }
    this.#items.delete(id);
  }
}

/** Whether a built item still shows `piece` in `mode`, so only its placement needs updating. */
function sameBuild(item: Item, piece: Furniture, mode: RenderMode): boolean {
  const built = item.piece;
  return (
    item.mode === mode &&
    built.kind === piece.kind &&
    built.size.width === piece.size.width &&
    built.size.depth === piece.size.depth &&
    built.size.height === piece.size.height &&
    built.finish.main === piece.finish.main &&
    built.finish.accent === piece.finish.accent &&
    built.modelId === piece.modelId
  );
}

function clayMaterial(side: THREE.Side): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ color: CLAY_COLOR, roughness: CLAY_ROUGHNESS, side });
}

/**
 * A copy of a parsed model fitted into a piece's box (ADR 0094): scaled along
 * each axis to its width, height and depth, centred on its footprint and
 * standing on the floor. The copy shares the model's geometry and materials.
 */
function fitted(model: THREE.Object3D, piece: Furniture): THREE.Group {
  const copy = model.clone(true);
  const box = new THREE.Box3().setFromObject(copy, true);
  const natural = box.getSize(new THREE.Vector3());
  const { width, depth, height } = piece.size;
  const scale = new THREE.Vector3(
    natural.x > 0 ? width / natural.x : 1,
    natural.y > 0 ? height / natural.y : 1,
    natural.z > 0 ? depth / natural.z : 1,
  );
  copy.scale.multiply(scale);
  const centre = box.getCenter(new THREE.Vector3());
  copy.position.set(-centre.x * scale.x, -box.min.y * scale.y, -centre.z * scale.z);
  copy.traverse((object) => {
    if (object instanceof THREE.Mesh) {
      object.castShadow = true;
      object.receiveShadow = true;
    }
  });
  const root = new THREE.Group();
  root.add(copy);
  return root;
}
