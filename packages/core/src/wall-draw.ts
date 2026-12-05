// Drawing interior walls on the floor (ADR 0084): press where a wall starts,
// drag to where it ends. Rays are plain data, so this runs without three.js
// and is unit-tested in Node.

import { horizontalHit, type Ray } from './placement';
import type { EditOptions, Simulator } from './simulator';
import { toGrid, type SnapOptions } from './snap';
import type { FloorPoint, Room, Scene, Wall } from './types';
import { acrossAxis, MIN_WALL_LENGTH_M, roomExtent, wallEnds } from './walls';

/** How close counts as on a line, in m: rounding, not a gap anyone could see. */
const ON_LINE_EPSILON_M = 1e-6;

/**
 * Where the floor point `point` snaps to while drawing, each coordinate on
 * its own: to the room's walls, to another wall's centre line or end, within
 * `toleranceM`; otherwise to the GRID_STEP grid.
 */
export function snapWallPoint(point: FloorPoint, scene: Scene, toleranceM: number): FloorPoint {
  const lines = (axis: 'x' | 'z') => [
    -roomExtent(scene.room, axis) / 2,
    roomExtent(scene.room, axis) / 2,
    ...scene.walls.flatMap((wall) =>
      // A wall across this axis sits on a line of it; one along it ends on two.
      wall.axis === axis ? wallEnds(wall) : [wall.position[axis]],
    ),
  ];
  const snap = (value: number, targets: readonly number[]) => {
    let best: number | undefined;
    for (const target of targets) {
      const distance = Math.abs(target - value);
      if (distance <= toleranceM && (best === undefined || distance < Math.abs(best - value))) {
        best = target;
      }
    }
    return best ?? toGrid(value);
  };
  return { x: snap(point.x, lines('x')), z: snap(point.z, lines('z')) };
}

/** A drawn wall's shape: which way it runs, where, and how long. */
export type DrawnWall = Pick<Wall, 'axis' | 'position' | 'length'>;

/**
 * The wall drawn from `from` to `to`: along whichever axis they're further
 * apart on, on `from`'s line, from one to the other. An end on another wall's
 * centre line reaches on to that wall's far face, so a corner has no notch.
 * None while it would be shorter than MIN_WALL_LENGTH_M.
 */
export function drawnWall(
  from: FloorPoint,
  to: FloorPoint,
  walls: readonly Wall[],
): DrawnWall | undefined {
  const axis = Math.abs(to.x - from.x) >= Math.abs(to.z - from.z) ? 'x' : 'z';
  const across = acrossAxis(axis);
  let start = Math.min(from[axis], to[axis]);
  let end = Math.max(from[axis], to[axis]);
  if (end - start < MIN_WALL_LENGTH_M) return undefined;
  const line = from[across];
  for (const other of walls) {
    if (other.axis === axis) continue;
    // The other wall must reach this one's line.
    const [low, high] = wallEnds(other);
    if (line < low - ON_LINE_EPSILON_M || line > high + ON_LINE_EPSILON_M) continue;
    const centre = other.position[axis];
    if (Math.abs(start - centre) <= ON_LINE_EPSILON_M) start = centre - other.thickness / 2;
    if (Math.abs(end - centre) <= ON_LINE_EPSILON_M) end = centre + other.thickness / 2;
  }
  const position = { x: 0, y: 0, z: 0, [axis]: (start + end) / 2, [across]: line };
  return { axis, position, length: end - start };
}

/**
 * One wall being drawn. The wall is added once the pointer has moved far
 * enough to make one, then follows the pointer; all of it is a single undo
 * step. `onAdded` reports the new wall's id, e.g. to select it.
 */
export class WallDraw {
  readonly #simulator: Simulator;
  readonly #start: FloorPoint | null;
  readonly #onAdded: (id: string) => void;
  readonly #options: EditOptions = { mergeKey: `draw-wall-${crypto.randomUUID()}` };
  #id: string | undefined;

  /** Starts a wall where `ray` meets the floor. */
  constructor(simulator: Simulator, ray: Ray, onAdded: (id: string) => void) {
    this.#simulator = simulator;
    const hit = horizontalHit(ray, 0);
    this.#start = hit && { x: hit.x, z: hit.z };
    this.#onAdded = onAdded;
  }

  /** The wall being drawn, once there is one. */
  get id(): string | undefined {
    return this.#id;
  }

  /** Where the wall starts, on the floor: where it was pressed, before snapping. */
  get start(): FloorPoint | null {
    return this.#start;
  }

  /** Draws the wall to where `ray` meets the floor, snapping unless `snap` is null. */
  moveTo(ray: Ray, snap: SnapOptions | null = null): void {
    const hit = horizontalHit(ray, 0);
    if (!this.#start || !hit) return;
    const scene = this.#simulator.scene;
    // Undo during the drag can take the wall away: then it's drawn again.
    if (this.#id && !scene.walls.some((w) => w.id === this.#id)) this.#id = undefined;
    const others = { ...scene, walls: scene.walls.filter((w) => w.id !== this.#id) };
    const at = (point: FloorPoint) =>
      snap ? snapWallPoint(point, others, snap.toleranceM) : point;
    const shape = drawnWall(at(this.#start), at(hit), others.walls);
    if (!shape) return;
    const fitted = insideRoom(shape, scene.room);
    if (this.#id) {
      this.#simulator.updateWall(this.#id, fitted, { ...this.#options, together: [this.#id] });
    } else {
      this.#id = this.#simulator.addWall(fitted.axis, fitted, this.#options);
      this.#onAdded(this.#id);
    }
  }
}

/** A drawn wall's ends brought inside the room, before its thickness keeps it off the walls. */
function insideRoom(shape: DrawnWall, room: Room): DrawnWall {
  const half = roomExtent(room, shape.axis) / 2;
  const centre = shape.position[shape.axis];
  const start = Math.max(centre - shape.length / 2, -half);
  const end = Math.min(centre + shape.length / 2, half);
  return {
    ...shape,
    position: { ...shape.position, [shape.axis]: (start + end) / 2 },
    length: Math.max(end - start, MIN_WALL_LENGTH_M),
  };
}
