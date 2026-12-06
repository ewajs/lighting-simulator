import { addWall, updateWall, type AddWallOptions, type WallPatch } from './walls';
import { addWindow, updateWindow, type WindowPatch, type WindowPreset } from './windows';
import {
  addFurniture,
  updateFurniture,
  type AddFurnitureOptions,
  type FurniturePatch,
} from './furniture';
import * as history from './history';
import { consoleLogger, type Logger } from './logger';
import { AssetCache } from './asset-cache';
import { MODEL_ASSET, type ModelListener } from './model-asset';
import { PHOTOMETRY_ASSET, type PhotometryListener } from './photometry/asset';
import { TEXTURE_ASSET, type TextureListener } from './texture-asset';
import {
  addLuminaire,
  assertProduct,
  updateLuminaire,
  type AddLuminaireOptions,
  type LuminairePatch,
} from './luminaires';
import { DEFAULT_ROOM, resizeRoom, setSurface, type RoomSize } from './room';
import { setRoomWallFinish, setWallFaceFinish } from './finishes';
import { addZone, updateZone, type ZonePatch, type ZoneUpdate } from './zones';
import { addStair, updateStair, type StairPatch, type StairUpdate } from './stairs';
import { assertScene } from './scene-file';
import { duplicateItems, removeItems } from './scene-items';
import type {
  FloorPoint,
  Catalog,
  FurnitureKind,
  ModelProvider,
  Photometry,
  PhotometryProvider,
  Product,
  Scene,
  Surface,
  SurfaceName,
  TextureImage,
  TextureProvider,
  RoomWall,
  WallAxis,
  WallFace,
} from './types';
import { DEFAULT_DAYLIGHT, updateDaylight, type DaylightPatch } from './daylight';

/** Options for edits that can be merged into one undo step. */
export interface EditOptions {
  /**
   * Consecutive edits with the same key become a single undo step, e.g. one
   * key per slider drag.
   */
  readonly mergeKey?: string;
}

/** Options for moving a wall as part of a gesture that moves others too. */
export interface WallEditOptions extends EditOptions {
  /**
   * The walls moving with this one in the same gesture, itself included:
   * they don't follow it as joined walls do (ADR 0084).
   */
  readonly together?: readonly string[];
}

/** Called after every scene change, including undo and redo. */
export type SceneListener = (scene: Scene, previous: Scene) => void;

/** What a Simulator is created with: the host's data and, optionally, a starting scene. */
export interface SimulatorOptions {
  /** Product lookup. Every luminaire's productId should resolve here. */
  readonly catalog: Catalog;
  /** Starting scene. Defaults to an empty DEFAULT_ROOM. */
  readonly scene?: Scene;
  /**
   * IES files for products that have them. Without it, or for products it has
   * no file for, light is estimated from the product's flux and beam angle.
   */
  readonly photometry?: PhotometryProvider;
  /**
   * 3D models (binary glTF) for products that have them. Without it, or for
   * products it has no model for, luminaires are drawn as simple placeholders.
   */
  readonly models?: ModelProvider;
  /** Furniture models (ADR 0094), as binary glTF files by model id. */
  readonly furnitureModels?: ModelProvider;
  /**
   * Images for surfaces that name a texture (ADR 0050). Without it, or for
   * ids it has no image for, those surfaces show their colour.
   */
  readonly textures?: TextureProvider;
  /**
   * Where the library reports what it does (ADR 0044). Defaults to the
   * console, warnings and errors only; `consoleLogger('debug')` shows every
   * step. The viewport logs through the same one.
   */
  readonly logger?: Logger;
}

/**
 * The core entry point: owns the scene, its edits and their undo history.
 *
 * ```ts
 * const sim = new Simulator({ catalog });
 * const id = sim.addLuminaire('spot-7w', { at: { x: 1, z: -1 } });
 * sim.undo();
 * ```
 */
export class Simulator {
  readonly #catalog: Catalog;
  readonly #photometry: AssetCache<string, Photometry>;
  readonly #models: AssetCache<ArrayBuffer, ArrayBuffer>;
  readonly #furnitureModels: AssetCache<ArrayBuffer, ArrayBuffer>;
  readonly #textures: AssetCache<TextureImage, TextureImage>;
  readonly #logger: Logger;
  readonly #listeners = new Set<SceneListener>();
  #scene: Scene;
  #history = history.emptyHistory<Scene>();

  constructor({
    catalog,
    scene,
    photometry,
    models,
    furnitureModels,
    textures,
    logger,
  }: SimulatorOptions) {
    const initial = scene ?? {
      room: DEFAULT_ROOM,
      luminaires: [],
      furniture: [],
      windows: [],
      walls: [],
      zones: [],
      stairs: [],
      daylight: DEFAULT_DAYLIGHT,
    };
    assertScene(initial);
    this.#catalog = catalog;
    this.#logger = logger ?? consoleLogger();
    this.#photometry = new AssetCache(photometry, PHOTOMETRY_ASSET, this.#logger);
    this.#models = new AssetCache(models, MODEL_ASSET, this.#logger);
    this.#furnitureModels = new AssetCache(furnitureModels, MODEL_ASSET, this.#logger);
    this.#textures = new AssetCache(textures, TEXTURE_ASSET, this.#logger);
    this.#scene = initial;
    const { width, depth, height } = initial.room;
    this.#logger.debug(
      `[scene] Started: ${width} × ${depth} × ${height} m room, ${initial.luminaires.length} luminaires, ${initial.furniture.length} pieces of furniture, ${initial.windows.length} windows, ${initial.walls.length} walls`,
    );
  }

  /** Where the library reports what it does; see `SimulatorOptions.logger`. */
  get logger(): Logger {
    return this.#logger;
  }

  /** The product lookup this simulator was created with. */
  get catalog(): Catalog {
    return this.#catalog;
  }

  /**
   * The product's parsed IES photometry, or undefined while it loads or if it
   * has none. The first call for a product starts loading it from the provider;
   * `onPhotometry` reports when it arrives. A file that fails to load or parse
   * is reported as a warning to the logger and treated as missing.
   */
  photometry(productId: string): Photometry | undefined {
    return this.#photometry.get(productId);
  }

  /** Calls `listener` when a product's photometry loads. Returns an unsubscribe function. */
  onPhotometry(listener: PhotometryListener): () => void {
    return this.#photometry.subscribe(listener);
  }

  /**
   * The product's 3D model file (binary glTF), or undefined while it loads or
   * if it has none. The first call starts loading it; `onModel` reports when it
   * arrives. A file that fails to load or isn't a .glb is reported as a
   * warning to the logger and treated as missing.
   */
  model(productId: string): ArrayBuffer | undefined {
    return this.#models.get(productId);
  }

  /**
   * A furniture model's file (binary glTF, ADR 0094), or undefined while it
   * loads or if there's none. The first call starts loading it.
   */
  furnitureModel(modelId: string): ArrayBuffer | undefined {
    return this.#furnitureModels.get(modelId);
  }

  /** Like `productSettled`, for a furniture model. */
  furnitureModelSettled(modelId: string): boolean {
    this.#furnitureModels.get(modelId);
    return !this.#furnitureModels.isLoading(modelId);
  }

  /** Calls `listener` when a product's model loads. Returns an unsubscribe function. */
  onModel(listener: ModelListener): () => void {
    return this.#models.subscribe(listener);
  }

  /**
   * A surface texture's image, or undefined while it loads or if there's
   * none. The first call starts loading it; `onTexture` reports when it
   * arrives. An image that fails to load or isn't a JPEG or PNG is reported
   * as a warning to the logger and treated as missing.
   */
  texture(textureId: string): TextureImage | undefined {
    return this.#textures.get(textureId);
  }

  /** Calls `listener` when a texture loads. Returns an unsubscribe function. */
  onTexture(listener: TextureListener): () => void {
    return this.#textures.subscribe(listener);
  }

  /**
   * Whether nothing more is coming for the product: its IES file and model
   * have each arrived, turned out not to exist, failed or timed out. The
   * first call starts loading them. The viewport draws a luminaire only once
   * its product has settled, so a stand-in never shows (ADR 0054).
   */
  productSettled(productId: string): boolean {
    this.#photometry.get(productId);
    this.#models.get(productId);
    return !this.#photometry.isLoading(productId) && !this.#models.isLoading(productId);
  }

  /** Like `productSettled`, for a surface texture. */
  textureSettled(textureId: string): boolean {
    this.#textures.get(textureId);
    return !this.#textures.isLoading(textureId);
  }

  /**
   * Calls `listener` whenever an IES file, model or texture load ends, in
   * whatever way, including one that arrives after timing out. Returns an
   * unsubscribe function.
   */
  onAssetSettled(listener: () => void): () => void {
    const caches = [this.#photometry, this.#models, this.#furnitureModels, this.#textures];
    const unsubscribes = caches.map((cache) => cache.onSettled(() => listener()));
    return () => unsubscribes.forEach((unsubscribe) => unsubscribe());
  }

  /** Current scene snapshot. Never mutate it; it is replaced on every change. */
  get scene(): Scene {
    return this.#scene;
  }

  /**
   * Replaces the whole scene, e.g. with one opened from a file (`parseScene`)
   * or a template, as one undo step: undo brings the previous scene back
   * (ADR 0051). Throws a RangeError naming the field if the scene isn't valid.
   */
  setScene(scene: Scene): void {
    assertScene(scene);
    const { room, luminaires, furniture } = scene;
    this.#commit(scene, undefined, 'Replaced', {
      room: `${room.width} × ${room.depth} × ${room.height} m`,
      luminaires: luminaires.length,
      furniture: furniture.length,
    });
  }

  /**
   * Resizes the room. Luminaires outside the new walls are moved back inside,
   * mount by mount, and so is furniture.
   */
  setRoomSize(size: Partial<RoomSize>, options?: EditOptions): void {
    this.#commit(resizeRoom(this.#scene, size, this.#catalog), options, 'Resize room', size);
  }

  /**
   * Changes a room surface's colour, reflectance or texture. `texture:
   * undefined` takes the texture off.
   */
  setSurface(name: SurfaceName, patch: Partial<Surface>, options?: EditOptions): void {
    this.#commit(setSurface(this.#scene, name, patch), options, `Finish ${name}`, patch);
  }

  /**
   * Finishes one of the room's own walls unlike the rest, e.g. an accent wall
   * (ADR 0086): `patch` changes how it looks now. `null` finishes it as the
   * rest again.
   */
  setRoomWallFinish(wall: RoomWall, patch: Partial<Surface> | null, options?: EditOptions): void {
    this.#commit(setRoomWallFinish(this.#scene, wall, patch), options, `Finish ${wall}`, patch);
  }

  /**
   * Finishes one face of an interior wall unlike the room's walls (ADR 0086):
   * `patch` changes how it looks now. `null` finishes it as the room's walls
   * again. Throws for an unknown id or an invalid value.
   */
  setWallFaceFinish(
    id: string,
    face: WallFace,
    patch: Partial<Surface> | null,
    options?: EditOptions,
  ): void {
    this.#commit(setWallFaceFinish(this.#scene, id, face, patch), options, 'Finish wall face', {
      id,
      face,
      patch,
    });
  }

  /**
   * Changes the daylight: the sky, the solar time, the date, the latitude or
   * which way north is (ADR 0079). Throws for an invalid value.
   */
  setDaylight(patch: DaylightPatch, options?: EditOptions): void {
    this.#commit(updateDaylight(this.#scene, patch), options, 'Daylight', patch);
  }

  /**
   * Adds a luminaire and returns its id. It starts at the product's defaults,
   * standing over `at`, with any other fields given set as by
   * `updateLuminaire`, all in one undo step. Throws if the product isn't in the
   * catalog or a field is invalid.
   */
  addLuminaire(productId: string, { at, ...fields }: AddLuminaireOptions = {}): string {
    const id = crypto.randomUUID();
    const added = addLuminaire(this.#scene, this.#product(productId), id, at);
    this.#commit(updateLuminaire(added, id, fields, this.#catalog), undefined, 'Add', {
      productId,
      id,
      at,
      ...fields,
    });
    return id;
  }

  /**
   * Changes a luminaire's position, aim, dimming, on/off or colour
   * temperature. A new position is moved to where its mount type allows.
   * Throws for an unknown id or an invalid value.
   */
  updateLuminaire(id: string, patch: LuminairePatch, options?: EditOptions): void {
    this.#commit(updateLuminaire(this.#scene, id, patch, this.#catalog), options, 'Update', {
      id,
      ...patch,
    });
  }

  /**
   * Adds a piece of furniture and returns its id. It starts at its usual size
   * and finishes, standing at `at` or, without it, at the free spot nearest
   * the room centre (ADR 0049). Any other fields given are set as by
   * `updateFurniture`, all in one undo step. Throws for an unknown kind or an
   * invalid field.
   */
  addFurniture(kind: FurnitureKind, { at, ...fields }: AddFurnitureOptions = {}): string {
    const id = crypto.randomUUID();
    const added = addFurniture(this.#scene, kind, id, at);
    this.#commit(updateFurniture(added, id, fields), undefined, 'Add furniture', {
      kind,
      id,
      at,
      ...fields,
    });
    return id;
  }

  /**
   * Changes a piece's position, rotation, size or finishes. The result is kept
   * inside the room and within the piece's size range (ADR 0047). Throws for
   * an unknown id or an invalid value.
   */
  updateFurniture(id: string, patch: FurniturePatch, options?: EditOptions): void {
    this.#commit(updateFurniture(this.#scene, id, patch), options, 'Update furniture', {
      id,
      ...patch,
    });
  }

  /**
   * Adds a window of `preset` (ADR 0078): on its surface, centred along it, at
   * its sill height on a wall. `patch` overrides any field, e.g. another wall,
   * and the result is kept on its surface. Returns the new window's id.
   */
  addWindow(preset: WindowPreset, patch: WindowPatch = {}): string {
    const id = crypto.randomUUID();
    this.#commit(addWindow(this.#scene, preset, id, patch), undefined, 'Add window', {
      preset,
      id,
      ...patch,
    });
    return id;
  }

  /**
   * Changes a window's surface, place, size, glazing or covering. The result
   * is kept on its surface, inside its edges. Throws for an unknown id or an
   * invalid value.
   */
  updateWindow(id: string, patch: WindowPatch, options?: EditOptions): void {
    this.#commit(updateWindow(this.#scene, id, patch), options, 'Update window', {
      id,
      ...patch,
    });
  }

  /**
   * Adds an interior wall running along `axis` across the whole room, through
   * the floor point `at` or the room centre (ADR 0083), and returns its id.
   * Other fields given replace the defaults, e.g. a drawn wall's length and
   * place. With a `mergeKey`, the edits that follow with the same key are
   * the same undo step, as while a wall is drawn (ADR 0084).
   */
  addWall(axis: WallAxis = 'x', fields: AddWallOptions = {}, options?: EditOptions): string {
    const id = crypto.randomUUID();
    this.#commit(addWall(this.#scene, id, axis, fields), options, 'Add wall', {
      id,
      axis,
      ...fields,
    });
    return id;
  }

  /**
   * Changes a wall's axis, place, length or thickness. The result is kept
   * inside the room; walls joined to it follow it as it moves across itself
   * (ADR 0084). Throws for an unknown id or an invalid value.
   */
  updateWall(id: string, patch: WallPatch, options?: WallEditOptions): void {
    this.#commit(updateWall(this.#scene, id, patch, options?.together), options, 'Update wall', {
      id,
      ...patch,
    });
  }

  /**
   * Adds a zone (ADR 0089) fitted between the walls around the floor point
   * `at`, or the room centre, and returns its id. Other fields given replace
   * the defaults: no name, a ceiling, the room's finishes.
   */
  addZone(fields: ZonePatch & { readonly at?: FloorPoint } = {}, options?: EditOptions): string {
    const id = crypto.randomUUID();
    this.#commit(addZone(this.#scene, id, fields), options, 'Add zone', { id, ...fields });
    return id;
  }

  /**
   * Changes a zone's name, place, size, whether it's open to the sky, or its
   * floor's or walls' finish (`null` sets one back to the room's). The result
   * is kept inside the room. Throws for an unknown id or an invalid value.
   */
  updateZone(id: string, patch: ZoneUpdate, options?: EditOptions): void {
    this.#commit(updateZone(this.#scene, id, patch), options, 'Update zone', { id, ...patch });
  }

  /**
   * Adds a straight stair (ADR 0090) centred on the floor point `at`, or the
   * room centre, and returns its id: rising towards +x to the ceiling unless
   * `fields` say otherwise.
   */
  addStair(fields: StairPatch & { readonly at?: FloorPoint } = {}, options?: EditOptions): string {
    const id = crypto.randomUUID();
    this.#commit(addStair(this.#scene, id, fields), options, 'Add stair', { id, ...fields });
    return id;
  }

  /**
   * Changes a stair's place, direction, size or finish (`null` sets the
   * finish back to the default). The result is kept inside the room. Throws
   * for an unknown id or an invalid value.
   */
  updateStair(id: string, patch: StairUpdate, options?: EditOptions): void {
    this.#commit(updateStair(this.#scene, id, patch), options, 'Update stair', { id, ...patch });
  }

  /**
   * Removes these items, of whatever kind, as one
   * undo step. An empty list changes nothing. Throws for an unknown id.
   */
  remove(ids: readonly string[]): void {
    if (ids.length === 0) return;
    this.#commit(removeItems(this.#scene, ids), undefined, 'Remove', ids);
  }

  /**
   * Copies these items, each beside its source,
   * as one undo step, and returns the new ids in the same order. An empty list
   * changes nothing. Throws for an unknown id.
   */
  duplicate(ids: readonly string[]): string[] {
    if (ids.length === 0) return [];
    const newIds = ids.map(() => crypto.randomUUID());
    this.#commit(duplicateItems(this.#scene, ids, newIds, this.#catalog), undefined, 'Duplicate', {
      ids,
      newIds,
    });
    return newIds;
  }

  /** Goes back one undo step. Does nothing when there is none. */
  undo(): void {
    this.#travel(history.undo, 'Undo');
  }

  /** Goes forward again after an undo. Does nothing when there is nothing to redo. */
  redo(): void {
    this.#travel(history.redo, 'Redo');
  }

  /** Whether there is an edit to undo. */
  canUndo(): boolean {
    return this.#history.past.length > 0;
  }

  /** Whether there is an undone edit to redo. */
  canRedo(): boolean {
    return this.#history.future.length > 0;
  }

  /** Calls `listener` after every change. Returns an unsubscribe function. */
  subscribe(listener: SceneListener): () => void {
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  }

  /**
   * Applies an edit and records the previous scene for undo. `what` and
   * `details` describe it for the log, once per undo step: edits merged into
   * the step before (one slider or pointer drag) aren't logged again.
   */
  #commit(next: Scene, options: EditOptions | undefined, what: string, details: unknown): void {
    const mergeKey = options?.mergeKey;
    if (mergeKey === undefined || mergeKey !== this.#history.lastMergeKey) {
      this.#logger.debug(`[scene] ${what}`, details);
    }
    this.#history = history.record(this.#history, this.#scene, mergeKey);
    this.#show(next);
  }

  #travel(step: typeof history.undo, what: string): void {
    const result = step(this.#history, this.#scene);
    if (!result) return;
    this.#history = result.history;
    const { past, future } = result.history;
    this.#logger.debug(`[scene] ${what}: ${past.length} steps back, ${future.length} forward`);
    this.#show(result.state);
  }

  #show(next: Scene): void {
    const previous = this.#scene;
    this.#scene = next;
    this.#listeners.forEach((listener) => listener(next, previous));
  }

  #product(id: string): Product {
    const found = this.#catalog.get(id);
    if (!found) throw new Error(`Product "${id}" is not in the catalog`);
    assertProduct(found);
    return found;
  }
}
