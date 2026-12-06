// Direct manipulation in the viewport: the move, aim and rotation handles on
// the highlighted luminaires or furniture, what a press lands on, and the
// drags that follow. Kept apart from Viewport so that one stays about drawing
// (ADRs 0038–0042, 0047, 0049).

import * as THREE from 'three/webgpu';
import { AimPointDrag, beamHit, isAimable } from '../aim';
import { ItemDrag } from '../drag';
import { horizontalHit } from '../placement';
import { WallDraw } from '../wall-draw';
import { FURNITURE_TYPES } from '../furniture-kinds';
import { itemRules } from '../item-rules';
import {
  furnitureDimensions,
  windowDimensions,
  wallDimensions,
  wallLengthDimension,
  groupDimensions,
  luminaireDimensions,
  type Dimension,
} from '../measure';
import { AxisDrag, groupAxes, groupCenter } from '../move-handle';
import type { Ray } from '../placement';
import { findItem, itemCentre } from '../scene-items';
import type { Simulator } from '../simulator';
import type { Guide, SnapOptions } from '../snap';
import { TurnDrag } from '../turn';
import type { PickTarget, SceneItem, Vec3 } from '../types';
import { AimHandle } from './AimHandle';
import { DimensionLines } from './DimensionLines';
import { MoveHandle } from './MoveHandle';
import { worldPerPixel } from './overlay';
import type { PressTarget } from './PointerGestures';
import { RotateHandle } from './RotateHandle';
import { SnapGuides } from './SnapGuides';

/** How close on screen counts as lined up with another luminaire, in CSS px. */
const ALIGN_TOLERANCE_PX = 8;

/** How far outside the room a press still starts a wall, in m: it's brought inside. */
const DRAW_MARGIN_M = 0.5;

/** A drag in progress: follows the pointer and reports what it lined up with. */
interface Drag {
  moveTo(ray: Ray, snap: SnapOptions | null): readonly Guide[] | void;
}

/**
 * Which handle the viewport shows on the highlighted items. `move`: arrows to
 * move luminaires or furniture, plus a rotation ring on the floor around a
 * single piece. `aim`: the aim point and rotation ring for one aimable
 * luminaire. `draw`: no handles; a drag over the floor draws a wall (ADR 0084).
 */
export type HandleMode = 'move' | 'aim' | 'draw' | 'none';

/** A press on a luminaire or piece of furniture started moving it. */
export interface MoveStartEvent {
  /** What is being moved. */
  readonly target: PickTarget;
  /** The pointer move that started it. */
  readonly event: PointerEvent;
}

/** What the Manipulator uses from the Viewport. */
export interface ManipulatorOptions {
  readonly simulator: Simulator;
  readonly camera: THREE.PerspectiveCamera;
  /** A ray through a screen point, with world matrices up to date. */
  raycasterAt(clientX: number, clientY: number): THREE.Raycaster;
  /** The fixture or piece of furniture under a screen point, if any. */
  itemAt(clientX: number, clientY: number): PickTarget | null;
  /**
   * How high above the floor the furniture or wall under a screen point is,
   * where the pointer meets it; 0 if none. Drags of furniture and walls slide
   * at that height.
   */
  grabHeightAt(clientX: number, clientY: number): number;
  /** The viewport's height in CSS px, for handles that keep their size on screen. */
  viewportHeightPx(): number;
}

/** Handles and drags for the highlighted luminaires. Add `group` to the scene. */
export class Manipulator {
  /** Everything it draws, hidden together for screenshots. */
  readonly group = new THREE.Group();
  readonly #options: ManipulatorOptions;
  readonly #moveHandle = new MoveHandle();
  readonly #aimHandle = new AimHandle();
  readonly #rotateHandle = new RotateHandle();
  readonly #guides = new SnapGuides();
  readonly #dimensionLines = new DimensionLines();
  #dimensions: readonly Dimension[] = [];
  readonly #moveStartListeners = new Set<(start: MoveStartEvent) => void>();
  #highlighted: readonly string[] = [];
  #mode: HandleMode = 'none';
  /** Whether a drag is in progress, so its end is logged once. */
  #dragging = false;
  /** Whether drags snap (ADR 0041). Holding Alt during a drag moves freely. */
  snapping = true;

  constructor(options: ManipulatorOptions) {
    this.#options = options;
    this.group.add(
      this.#moveHandle.group,
      this.#aimHandle.group,
      this.#rotateHandle.group,
      this.#guides.group,
      this.#dimensionLines.object,
    );
  }

  /** Distances from what is being moved to the walls and floor; empty when nothing is (ADR 0042). */
  get dimensions(): readonly Dimension[] {
    return this.#dimensions;
  }

  get mode(): HandleMode {
    return this.#mode;
  }

  set mode(mode: HandleMode) {
    this.#mode = mode;
    this.refresh();
  }

  /** What the handles act on, and what moves together when one of them is dragged. */
  setHighlighted(ids: readonly string[]): void {
    this.#highlighted = ids;
    this.refresh();
  }

  /** Calls `listener` when dragging a luminaire or piece starts. Returns an unsubscribe function. */
  onMoveStart(listener: (start: MoveStartEvent) => void): () => void {
    this.#moveStartListeners.add(listener);
    return () => this.#moveStartListeners.delete(listener);
  }

  /** Puts the handles of the current mode on the highlighted items. Call after scene changes. */
  refresh(): void {
    const { simulator } = this.#options;
    const { room } = simulator.scene;
    const selected = this.#selected();
    const [only] = selected.length === 1 ? selected : [];

    const moving = this.#mode === 'move' && selected[0];
    if (moving) {
      const axes = groupAxes(itemRules(simulator, moving.kind), this.#highlighted);
      this.#moveHandle.show(groupCenter(selected.map((item) => itemCentre(item, room))), axes);
    } else {
      this.#moveHandle.show(null, []);
    }

    const aimed = this.#mode === 'aim' && only?.kind === 'luminaire' ? only.item : undefined;
    const aimedProduct = aimed && simulator.catalog.get(aimed.productId);
    if (aimed && aimedProduct && isAimable(aimedProduct)) {
      this.#aimHandle.show(aimed.position, beamHit(aimed.position, aimed.aim, room));
    } else {
      this.#aimHandle.show(null);
    }

    // A wall piece's rotation is set by its wall, so it gets no ring.
    const turned = this.#mode === 'move' && only?.kind === 'furniture' ? only.item : undefined;
    if (turned && !FURNITURE_TYPES[turned.kind].onWall) {
      this.#rotateHandle.show(turned.position, turned.size.width, turned.size.depth);
    } else {
      this.#rotateHandle.show(null);
    }
    // Sized now, not on the next frame, so they can be grabbed straight away.
    this.updateSizes();
  }

  /** Keeps the handles a constant size on screen. Call before each render. */
  updateSizes(): void {
    const heightPx = this.#options.viewportHeightPx();
    this.#moveHandle.update(this.#options.camera, heightPx);
    this.#aimHandle.update(this.#options.camera, heightPx);
    this.#rotateHandle.update(this.#options.camera, heightPx);
  }

  /**
   * The handle part, fixture or piece under a screen point. Handles are drawn
   * on top, so they win. While drawing walls, the floor inside the room and
   * nothing else.
   */
  targetAt(clientX: number, clientY: number): PressTarget | null {
    const raycaster = this.#options.raycasterAt(clientX, clientY);
    if (this.#mode === 'draw') {
      const { room } = this.#options.simulator.scene;
      const hit = horizontalHit(raycaster.ray, 0);
      // A little outside counts: seen from above, the tops of the walls hide the floor's edge.
      const near =
        hit &&
        Math.abs(hit.x) <= room.width / 2 + DRAW_MARGIN_M &&
        Math.abs(hit.z) <= room.depth / 2 + DRAW_MARGIN_M;
      return near ? { kind: 'draw' } : null;
    }
    const axis = this.#moveHandle.axisAt(raycaster);
    if (axis) return { kind: 'move-axis', axis };
    const part = this.#aimHandle.partAt(raycaster);
    if (part) return { kind: 'aim', part };
    if (this.#rotateHandle.isAt(raycaster)) return { kind: 'rotate' };
    return this.#options.itemAt(clientX, clientY);
  }

  /**
   * Highlights the handle part under the mouse or being dragged. Null clears
   * it, the snap guides and the dimensions: it's also called when a drag ends.
   */
  hover(target: PressTarget | null): void {
    this.#moveHandle.setActive(target?.kind === 'move-axis' ? target.axis : null);
    this.#aimHandle.setActive(target?.kind === 'aim' ? target.part : null);
    this.#rotateHandle.setActive(target?.kind === 'rotate');
    if (target) return;
    if (this.#dragging) this.#options.simulator.logger.debug('[drag] Ended');
    this.#dragging = false;
    this.#guides.show([], 0, this.#options.simulator.scene.room);
    this.#showDimensions([]);
  }

  /**
   * Starts a drag. A fixture or piece moves with the other highlighted ones
   * if it is highlighted, otherwise alone (ADRs 0038, 0047). A move arrow slides all
   * highlighted ones along its axis (ADRs 0039, 0049). The aim point and ring
   * turn the one highlighted luminaire (ADR 0040), and the floor ring the one
   * highlighted piece (ADR 0049). Returns how to follow the pointer.
   */
  startDrag(
    target: PressTarget,
    press: PointerEvent,
    move: PointerEvent,
  ): ((move: PointerEvent) => void) | undefined {
    const { simulator } = this.#options;
    const grabbed = this.#rayAt(press);
    const [highlighted] = this.#highlighted;
    let drag: Drag;
    let wallDraw: WallDraw | undefined;
    if (target.kind === 'draw') {
      // The new wall is reported as moved, so the host selects it.
      wallDraw = new WallDraw(simulator, grabbed, (id) =>
        this.#moveStartListeners.forEach((listener) =>
          listener({ target: { kind: 'wall', id }, event: move }),
        ),
      );
      drag = wallDraw;
    } else if (target.kind === 'move-axis') {
      drag = new AxisDrag(simulator, this.#highlighted, target.axis, grabbed);
    } else if (target.kind === 'aim' && highlighted) {
      drag =
        target.part === 'point'
          ? new AimPointDrag(simulator, highlighted)
          : new TurnDrag(simulator, { kind: 'luminaire', id: highlighted }, grabbed);
    } else if (target.kind === 'rotate' && highlighted) {
      drag = new TurnDrag(simulator, { kind: 'furniture', id: highlighted }, grabbed);
    } else if (isItem(target)) {
      const { id } = target;
      // Undo or delete may have removed it since the press.
      if (!findItem(simulator.scene, id)) return undefined;
      const group = this.#highlighted.includes(id) ? this.#highlighted : [id];
      const grabHeight = this.#options.grabHeightAt(press.clientX, press.clientY);
      drag = new ItemDrag(simulator, target, group, grabbed, grabHeight);
      this.#moveStartListeners.forEach((listener) => listener({ target, event: move }));
    } else {
      return undefined;
    }
    this.hover(target);
    this.#dragging = true;
    simulator.logger.debug(`[drag] ${describeTarget(target)}`, {
      highlighted: this.#highlighted.length,
      snapping: this.snapping,
    });
    // Where the drag is measured: what was grabbed, or the handle's centre.
    const grabbedItem = isItem(target) ? target : undefined;
    return (event) => {
      const start = wallDraw?.start;
      const anchor = start ? { x: start.x, y: 0, z: start.z } : this.#anchor(grabbedItem);
      const snap =
        this.snapping && !event.altKey && anchor ? { toleranceM: this.#toleranceAt(anchor) } : null;
      const guides = drag.moveTo(this.#rayAt(event), snap) ?? [];
      this.#guides.show(guides, this.#anchor(grabbedItem)?.y ?? 0, simulator.scene.room);
      this.#showDimensions(wallDraw ? this.#measureDrawn(wallDraw.id) : this.#measure(target));
    };
  }

  /** While a wall is drawn: its length, and the spaces either side of it. */
  #measureDrawn(id: string | undefined): Dimension[] {
    const { scene } = this.#options.simulator;
    const wall = id && scene.walls.find((w) => w.id === id);
    if (!wall) return [];
    return [wallLengthDimension(wall), ...wallDimensions(wall, scene.walls, scene.room)];
  }

  /**
   * What a drag measures: the grabbed luminaire or piece, the piece being
   * turned, or the group moved by an arrow; for a group, only the shortest
   * distance each way (ADRs 0042, 0049). Aiming measures nothing.
   */
  #measure(target: PressTarget): Dimension[] {
    if (target.kind === 'aim' || target.kind === 'draw') return [];
    const { scene, catalog } = this.#options.simulator;
    const ids = isItem(target) ? [target.id] : this.#highlighted;
    // A pendant's height is measured only while an arrow slides it up or down.
    const withHeight = target.kind === 'move-axis' && target.axis === 'y';
    const dimensions = ids.flatMap((id) => {
      const found = findItem(scene, id);
      if (found?.kind === 'furniture') return furnitureDimensions(found.item, scene.room);
      if (found?.kind === 'window') return windowDimensions(found.item, scene.room);
      if (found?.kind === 'wall') return wallDimensions(found.item, scene.walls, scene.room);
      if (found?.kind !== 'luminaire') return [];
      const mount = found && catalog.get(found.item.productId)?.mount;
      return mount
        ? luminaireDimensions({ position: found.item.position, mount }, scene.room, withHeight)
        : [];
    });
    return groupDimensions(dimensions);
  }

  #showDimensions(dimensions: readonly Dimension[]): void {
    this.#dimensions = dimensions;
    this.#dimensionLines.show(dimensions);
  }

  /** The grabbed luminaire's or piece's position, or the centre of the highlighted items. */
  #anchor(grabbed: PickTarget | undefined): Vec3 | undefined {
    if (grabbed) return findItem(this.#options.simulator.scene, grabbed.id)?.item.position;
    const selected = this.#selected();
    const { room } = this.#options.simulator.scene;
    return selected.length > 0
      ? groupCenter(selected.map((item) => itemCentre(item, room)))
      : undefined;
  }

  /** The highlighted items still in the scene. */
  #selected(): SceneItem[] {
    const { scene } = this.#options.simulator;
    return this.#highlighted.flatMap((id) => findItem(scene, id) ?? []);
  }

  /** ALIGN_TOLERANCE_PX in metres at `point`'s distance from the camera. */
  #toleranceAt(point: Vec3): number {
    const at = new THREE.Vector3(point.x, point.y, point.z);
    const heightPx = this.#options.viewportHeightPx();
    return ALIGN_TOLERANCE_PX * worldPerPixel(this.#options.camera, at, heightPx);
  }

  dispose(): void {
    this.#moveHandle.dispose();
    this.#aimHandle.dispose();
    this.#rotateHandle.dispose();
    this.#guides.dispose();
    this.#dimensionLines.dispose();
  }

  #rayAt(event: PointerEvent): Ray {
    return this.#options.raycasterAt(event.clientX, event.clientY).ray;
  }
}

/** Whether a press landed on a scene item rather than a handle. */
function isItem(target: PressTarget): target is PickTarget {
  return (
    target.kind === 'luminaire' ||
    target.kind === 'furniture' ||
    target.kind === 'window' ||
    target.kind === 'wall' ||
    target.kind === 'zone' ||
    target.kind === 'stair'
  );
}

/** What a drag grabbed, for the log. */
function describeTarget(target: PressTarget): string {
  switch (target.kind) {
    case 'luminaire':
    case 'furniture':
    case 'window':
    case 'wall':
    case 'zone':
    case 'stair':
      return `Moving ${target.kind} ${target.id}`;
    case 'move-axis':
      return `Sliding along ${target.axis}`;
    case 'aim':
      return target.part === 'point' ? 'Aiming at a point' : 'Turning pan';
    case 'rotate':
      return 'Turning a piece';
    case 'draw':
      return 'Drawing a wall';
  }
}
