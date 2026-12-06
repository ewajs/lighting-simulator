import * as THREE from 'three/webgpu';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { constrainPosition, defaultPosition, mountSurfaceHit, roomSurfaceHit } from '../placement';
import type { Simulator } from '../simulator';
import { findItem, itemCentre } from '../scene-items';
import { zoneOpenings } from '../zones';
import type { FloorPoint, PickTarget, Scene, Surface } from '../types';
import {
  indirectIlluminance,
  FILL_SPLIT,
  MIN_FILL_LUX,
  toneMappingExposure,
  viewPose,
  type ViewName,
} from './lighting';
import { FixtureModels } from './FixtureModels';
import { FurnitureMeshes } from './FurnitureMeshes';
import { IesLight, IesLightNode } from './IesLight';
import { LuminaireMeshes } from './LuminaireMeshes';
import { Manipulator, type HandleMode, type MoveStartEvent } from './Manipulator';
import { PointerGestures } from './PointerGestures';
import { itemIdOf } from './overlay';
import type { IlluminanceAnalysis } from '../analysis/analyse';
import { IlluminanceMeshes, type SurfacePoint } from './IlluminanceMeshes';
import { RoomMeshes, type RenderMode } from './RoomMeshes';
import { WallMeshes } from './WallMeshes';
import { WindowMeshes } from './WindowMeshes';
import { ZoneMeshes } from './ZoneMeshes';
import { AmbientOcclusion } from './AmbientOcclusion';
import { StairMeshes } from './StairMeshes';
import { DaylightLights } from './DaylightLights';
import {
  daylightExposureScale,
  daylightLighting,
  type DaylightLighting,
} from './daylight-lighting';
import { SurfaceTextures, type PreparedTexture } from './SurfaceTextures';

const VIEW_TRANSITION_MS = 450;
/** Weight of each new frame in the smoothed frame time: about a second's memory at 60 fps. */
const FRAME_SMOOTHING = 0.05;
/** How far below the horizon the camera may orbit, in radians from straight down: 0.85 π, 63° below. */
const MAX_POLAR_ANGLE = Math.PI * 0.85;

/** A click this close to a fixture on screen still picks it: thin fixtures, fingers. In px. */
const PICK_SLOP_PX = 10;
/** Camera distance when framing a selection, in m. */
const FRAME_DISTANCE = 3;
/**
 * The illuminance view's studio light, untone-mapped (ADR 0066): bright
 * enough for clay at about its own grey from above, darker from below so
 * shapes read.
 */
const STUDIO_INTENSITY = 2.5;
const STUDIO_GROUND = 0x555555;

/** Options for `Viewport.screenshot()`. */
export interface ScreenshotOptions {
  /** CSS colour painted behind the scene; without it, empty areas are transparent. */
  readonly background?: string;
}

interface PendingCapture {
  readonly options: ScreenshotOptions;
  readonly resolve: (png: Blob) => void;
  readonly reject: (error: unknown) => void;
}

/** What a Viewport is created with. */
export interface ViewportOptions {
  /** The scene to draw, and where edits from dragging go. */
  readonly simulator: Simulator;
  /** Element the canvas is added to. The viewport fills it and follows its size. */
  readonly container: HTMLElement;
}

/** A distance shown while moving luminaires, and where to label it (ADR 0042). */
export interface Measurement {
  readonly lengthM: number;
  /** The label's place, the dimension's midpoint, in CSS px from the container's top left. */
  readonly x: number;
  readonly y: number;
}

/** How the viewport is doing, e.g. for a debug overlay. Read with `Viewport.diagnostics()`. */
export interface Diagnostics {
  readonly backend: 'WebGPU' | 'WebGL 2';
  /** Frames per second, smoothed over the last second or so. */
  readonly fps: number;
  /** Luminaires drawn: those still waiting for their files aren't (ADR 0054). */
  readonly luminaires: number;
  /** Lights casting shadows, at most the shadow budget. */
  readonly shadowCasters: number;
  /** Draw calls in the last frame, shadow passes included. */
  readonly drawCalls: number;
  /** Triangles drawn in the last frame, shadow passes included. */
  readonly triangles: number;
}

/** A click in the viewport. */
export interface PickEvent {
  /** The luminaire or piece of furniture clicked, or null for neither. */
  readonly target: PickTarget | null;
  readonly event: PointerEvent;
  /**
   * True when a touch or pen was held still for LONG_PRESS_MS. Fired while the
   * finger is still down; hosts usually treat it like Shift-click.
   */
  readonly longPress: boolean;
}

/**
 * Draws a Simulator's scene with three.js. Follows the three.js lifecycle:
 * construct, `await init()`, and `dispose()` when done.
 *
 * ```ts
 * const viewport = new Viewport({ simulator, container });
 * await viewport.init();
 * viewport.onPick(({ target }) => viewport.setHighlighted(target ? [target.id] : []));
 * ```
 *
 * The viewport has no selection of its own: it reports picks and highlights
 * whatever the host asks for. Dragging a luminaire moves it along the surface
 * it's mounted on, and a piece of furniture over the floor (a picture over
 * the walls), one undo step per drag. If it is highlighted, the other
 * highlighted items move with it. `onMoveStart` reports the start, e.g. for
 * the host to select what is being moved (ADRs 0038, 0047).
 */
export class Viewport {
  readonly #simulator: Simulator;
  readonly #container: HTMLElement;
  readonly #renderer = new THREE.WebGPURenderer({ antialias: true, alpha: true });
  readonly #scene = new THREE.Scene();
  readonly #camera = new THREE.PerspectiveCamera(40, 1, 0.05, 200);
  readonly #controls: OrbitControls;
  readonly #room = new RoomMeshes();
  readonly #illuminance = new IlluminanceMeshes();
  #analysis: IlluminanceAnalysis | undefined;
  readonly #luminaires: LuminaireMeshes;
  readonly #models: FixtureModels;
  /** Furniture models (ADR 0094), parsed once each, as fixtures' are. */
  readonly #furnitureModels: FixtureModels;
  readonly #furniture = new FurnitureMeshes();
  readonly #windows = new WindowMeshes();
  readonly #walls = new WallMeshes();
  readonly #zones = new ZoneMeshes();
  readonly #stairs = new StairMeshes();
  readonly #daylight = new DaylightLights();
  /** The daylight's lights, kept while the room, its windows and the daylight stay. */
  #daylightLighting: { readonly from: Scene; readonly lighting: DaylightLighting } | undefined;
  readonly #textures: SurfaceTextures;
  // Stand-in for inter-reflections (SPEC §6), more from above than below (ADR 0091).
  readonly #bounce = new THREE.HemisphereLight(0xffffff, 0xffffff, 0);
  /** Draws each frame with ambient occlusion (ADR 0091), once the renderer has started. */
  #occlusion: AmbientOcclusion | undefined;
  readonly #pickListeners = new Set<(pick: PickEvent) => void>();
  readonly #measureListeners = new Set<(measurements: readonly Measurement[]) => void>();
  /** What was last reported to measure listeners, to report only changes. */
  #lastMeasurements = '[]';
  readonly #resizeObserver = new ResizeObserver(() => this.#resize());
  #unsubscribe: (() => void) | undefined;
  #unsubscribeAssets: (() => void) | undefined;
  readonly #loadingListeners = new Set<(loading: boolean) => void>();
  /** What was last reported to loading listeners. */
  #lastLoading = false;
  /** Each surface's texture as last drawn, by surface: kept while a new one loads, so no plain colour flashes. */
  readonly #shownTextures = new Map<string, PreparedTexture>();
  #renderMode: RenderMode = 'realistic';
  #exposureEv = 0;
  #highlighted: readonly string[] = [];
  readonly #manipulator: Manipulator;
  #transition: ((now: number) => void) | undefined;
  /** Smoothed time between frames, in ms; 0 until two frames have been drawn. */
  #frameMs = 0;
  #lastFrame: number | undefined;
  #gestures: PointerGestures | undefined;
  #captures: PendingCapture[] = [];
  #started = false;

  constructor({ simulator, container }: ViewportOptions) {
    this.#simulator = simulator;
    this.#container = container;
    // A parsed model swaps placeholders for the real thing on the next sync.
    this.#models = new FixtureModels(
      () => this.#sync(this.#simulator.scene, undefined),
      simulator.logger,
    );
    this.#furnitureModels = new FixtureModels(
      () => this.#sync(this.#simulator.scene, undefined),
      simulator.logger,
    );
    // A decoded texture replaces its surface's colour.
    this.#textures = new SurfaceTextures(() => this.#updateRoom(), simulator.logger);
    this.#luminaires = new LuminaireMeshes({
      catalog: simulator.catalog,
      ready: (productId) => this.#productReady(productId),
      photometry: (productId) => simulator.photometry(productId),
      model: (productId) => this.#models.get(productId, simulator.model(productId)),
      modelFile: (productId) => simulator.model(productId),
      logger: simulator.logger,
    });
    // three.js picks each light's shader by its class; teach it ours.
    this.#renderer.library.addLight(IesLightNode, IesLight);
    this.#controls = new OrbitControls(this.#camera, this.#renderer.domElement);
    this.#controls.enableDamping = true;
    // Below the horizon too, so the ceiling and its skylights can be seen from
    // under the room: the floor drops away from below, as the near walls do
    // from outside (ADR 0078).
    this.#controls.maxPolarAngle = MAX_POLAR_ANGLE;
    this.#controls.maxDistance = 40;
    this.#manipulator = new Manipulator({
      simulator,
      camera: this.#camera,
      raycasterAt: (x, y) => this.#raycasterAt(x, y),
      itemAt: (x, y) => this.#itemAt(x, y),
      grabHeightAt: (x, y) => this.#solidHit(x, y)?.point.y ?? 0,
      viewportHeightPx: () => this.#container.clientHeight,
    });
    const manipulator = this.#manipulator.group;
    this.#illuminance.group.visible = false;
    this.#scene.add(
      this.#room.group,
      this.#illuminance.group,
      this.#luminaires.group,
      this.#furniture.group,
      this.#windows.group,
      this.#walls.group,
      this.#zones.group,
      this.#stairs.group,
      this.#daylight.group,
      manipulator,
      this.#bounce,
    );
  }

  /** Starts the renderer (WebGPU, or WebGL 2 as fallback) and begins drawing. */
  async init(): Promise<void> {
    const renderer = this.#renderer;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.toneMapping = THREE.AgXToneMapping;
    renderer.setClearColor(0x000000, 0); // Transparent: the host's background shows through.
    renderer.shadowMap.enabled = true;
    await renderer.init();
    this.#occlusion = new AmbientOcclusion(renderer, this.#scene, this.#camera);

    const canvas = renderer.domElement;
    canvas.style.display = 'block';
    canvas.style.width = canvas.style.height = '100%';
    canvas.style.touchAction = 'none';
    this.#gestures = new PointerGestures(canvas, this.#container, this.#controls, {
      targetAt: (x, y) => this.#manipulator.targetAt(x, y),
      hover: (target) => this.#manipulator.hover(target),
      pick: (event, longPress) => this.#pick(event, longPress),
      startDrag: (target, press, move) => this.#manipulator.startDrag(target, press, move),
    });
    this.#container.append(canvas);
    this.#resizeObserver.observe(this.#container);
    this.#resize();

    this.#unsubscribe = this.#simulator.subscribe((scene, previous) => this.#sync(scene, previous));
    // An IES file, model or texture that arrives (or fails) is used on the next
    // sync: fixtures waiting on it appear; models and textures are parsed, then shown.
    this.#unsubscribeAssets = this.#simulator.onAssetSettled(() =>
      this.#sync(this.#simulator.scene, undefined),
    );
    this.#sync(this.#simulator.scene, undefined);
    this.setView('perspective', { animate: false });

    this.#simulator.logger.info(`[render] Drawing with ${this.backend}`);
    await renderer.setAnimationLoop((now) => {
      this.#measureFrame(now);
      this.#transition?.(now);
      this.#controls.update();
      this.#windows.updateVisibility(this.#camera);
      this.#manipulator.updateSizes();
      this.#reportMeasurements();
      if (this.#captures.length > 0) this.#renderCaptures();
      else this.#draw();
    });
    this.#started = true;
  }

  /**
   * Draws one frame, with ambient occlusion (ADR 0091); without it in the
   * illuminance view, whose colours are readings.
   */
  #draw(): void {
    if (this.#occlusion && this.#renderMode !== 'illuminance') this.#occlusion.render();
    else this.#renderer.render(this.#scene, this.#camera);
  }

  /** Frame rate, lights, shadows and draw calls right now. Meaningful after init(). */
  diagnostics(): Diagnostics {
    const { drawCalls, triangles } = this.#renderer.info.render;
    return {
      backend: this.backend,
      fps: this.#frameMs > 0 ? 1000 / this.#frameMs : 0,
      luminaires: this.#luminaires.count,
      shadowCasters: this.#luminaires.shadowCasters,
      drawCalls,
      triangles,
    };
  }

  /** Which backend three.js picked. Available after init(). */
  get backend(): 'WebGPU' | 'WebGL 2' {
    return (this.#renderer.backend as { isWebGPUBackend?: boolean }).isWebGPUBackend
      ? 'WebGPU'
      : 'WebGL 2';
  }

  /** How surfaces are drawn: `realistic` colours, or neutral `clay` that shows light only. */
  get renderMode(): RenderMode {
    return this.#renderMode;
  }

  /** Switches the render mode and redraws. */
  set renderMode(mode: RenderMode) {
    this.#renderMode = mode;
    this.#room.group.visible = mode !== 'illuminance';
    this.#illuminance.group.visible = mode === 'illuminance';
    this.#sync(this.#simulator.scene, undefined);
  }

  /** The calculated light the illuminance mode draws, or none yet (ADR 0066). */
  get illuminance(): IlluminanceAnalysis | undefined {
    return this.#analysis;
  }

  /** Sets the calculated light the illuminance mode draws. */
  set illuminance(analysis: IlluminanceAnalysis | undefined) {
    if (analysis === this.#analysis) return;
    this.#analysis = analysis;
    this.#illuminance.update(analysis);
  }

  /**
   * In the illuminance mode, the point of a calculated surface under the
   * screen point `clientX`, `clientY`, for the lux probe (ADR 0067): the
   * nearest one facing the camera. Undefined in other modes or off the room.
   */
  surfaceAt(clientX: number, clientY: number): SurfacePoint | undefined {
    if (this.#renderMode !== 'illuminance' || !this.#started) return undefined;
    return this.#illuminance.hit(this.#raycasterAt(clientX, clientY));
  }

  /** How surfaces, furniture and luminaires are shaded: under the false colour, in clay. */
  get #shading(): RenderMode {
    return this.#renderMode === 'illuminance' ? 'clay' : this.#renderMode;
  }

  /**
   * The scene's light and tone mapping for the render mode. The illuminance
   * view needs its false colours exactly as the scale gives them, and
   * three's WebGPU renderer tone-maps the whole frame, whatever a material
   * says: so there, no tone mapping, the luminaires' lights off (they're
   * calibrated for the exposure), and a plain studio light so the clay
   * furniture and fittings keep their shape (ADR 0066).
   */
  #applyLighting(scene: Scene): void {
    const illuminance = this.#renderMode === 'illuminance';
    const daylight = this.#daylightFor(scene);
    this.#daylight.update(daylight, scene.room, !illuminance);
    this.#windows.setOutside(daylight.windows.length > 0 || daylight.sun ? daylight.sky : 'night');
    this.#renderer.toneMapping = illuminance ? THREE.NoToneMapping : THREE.AgXToneMapping;
    // By day the eye adapts to a brighter room (ADR 0082).
    this.#renderer.toneMappingExposure = illuminance
      ? 1
      : toneMappingExposure(this.#exposureEv) * daylightExposureScale(daylight.fluxLm, scene.room);
    // More from above than below, so faces turned differently read apart (ADR 0091).
    this.#bounce.color.setScalar(illuminance ? 1 : 1 + FILL_SPLIT);
    if (illuminance) this.#bounce.groundColor.set(STUDIO_GROUND);
    else this.#bounce.groundColor.setScalar(1 - FILL_SPLIT);
    const flux = this.#luminaires.totalFlux() + daylight.fluxLm;
    this.#bounce.intensity = illuminance
      ? STUDIO_INTENSITY
      : indirectIlluminance(flux, scene.room) + MIN_FILL_LUX;
  }

  /** The daylight's lights for `scene`, worked out again only when what they depend on changed. */
  #daylightFor(scene: Scene): DaylightLighting {
    const kept = this.#daylightLighting;
    const same =
      kept &&
      kept.from.room === scene.room &&
      kept.from.windows === scene.windows &&
      kept.from.zones === scene.zones &&
      kept.from.daylight === scene.daylight;
    if (same) return kept.lighting;
    const lighting = daylightLighting(scene);
    this.#daylightLighting = { from: scene, lighting };
    return lighting;
  }

  /** User exposure in EV stops; 0 is the calibrated default. */
  get exposureEv(): number {
    return this.#exposureEv;
  }

  /** Sets the user exposure, in EV stops. */
  set exposureEv(ev: number) {
    this.#exposureEv = ev;
    this.#applyLighting(this.#simulator.scene);
  }

  /**
   * A PNG of the next frame at the canvas resolution, without highlight
   * outlines (they're an editing aid, not part of the scene).
   */
  screenshot(options: ScreenshotOptions = {}): Promise<Blob> {
    if (!this.#started)
      return Promise.reject(new Error('Viewport.screenshot() called before init()'));
    return new Promise((resolve, reject) => this.#captures.push({ options, resolve, reject }));
  }

  /** Moves the camera to a preset view of the room. */
  setView(view: ViewName, { animate = true } = {}): void {
    const { position, target } = viewPose(
      view,
      this.#simulator.scene.room,
      this.#camera.aspect,
      this.#camera.fov,
    );
    this.#flyTo(
      new THREE.Vector3(position.x, position.y, position.z),
      new THREE.Vector3(target.x, target.y, target.z),
      animate,
    );
  }

  /** Centres the camera on the given luminaires and furniture, keeping the current viewing direction. */
  frame(ids: readonly string[]): void {
    // A piece's middle, not its footprint on the floor.
    const positions = ids.flatMap((id) => {
      const found = findItem(this.#simulator.scene, id);
      return found ? [itemCentre(found, this.#simulator.scene.room)] : [];
    });
    if (positions.length === 0) return;
    const center = new THREE.Vector3();
    for (const { x, y, z } of positions) center.add(new THREE.Vector3(x, y, z));
    center.divideScalar(positions.length);
    const offset = this.#camera.position
      .clone()
      .sub(this.#controls.target)
      .setLength(FRAME_DISTANCE);
    this.#flyTo(center.clone().add(offset), center, true);
  }

  /**
   * Where a product dropped at a screen point goes, as the floor point to pass
   * to `Simulator.addLuminaire` as `at`: below where the pointer meets the surface the
   * product mounts on, so it lands under the pointer. Null when the pointer
   * misses that surface (e.g. above the horizon) or the product is unknown.
   */
  dropPoint(productId: string, clientX: number, clientY: number): FloorPoint | null {
    const product = this.#simulator.catalog.get(productId);
    if (!product) return null;
    const { room } = this.#simulator.scene;
    const ray = this.#raycasterAt(clientX, clientY).ray;
    const hit = mountSurfaceHit(ray, product, defaultPosition(product, room), room);
    if (!hit) return null;
    const { x, z } = constrainPosition(hit, product, room);
    return { x, z };
  }

  /**
   * Where a piece of furniture dropped at a screen point goes, as the floor
   * point to pass to `Simulator.addFurniture` as `at`: under the pointer on the floor,
   * or below where it meets a wall. Null when it misses the room.
   */
  furnitureDropPoint(clientX: number, clientY: number): FloorPoint | null {
    const ray = this.#raycasterAt(clientX, clientY).ray;
    const hit = roomSurfaceHit(ray, this.#simulator.scene.room);
    return hit && { x: hit.x, z: hit.z };
  }

  /** Outlines these luminaires and pieces of furniture (e.g. the host's selection). */
  setHighlighted(ids: readonly string[]): void {
    this.#highlighted = ids;
    this.#luminaires.sync(this.#simulator.scene, ids, this.#renderMode);
    this.#syncFurniture(this.#simulator.scene, ids);
    this.#windows.sync(this.#simulator.scene, ids, this.#shading);
    this.#syncWalls();
    this.#zones.sync(this.#simulator.scene, ids);
    this.#syncStairs();
    this.#manipulator.setHighlighted(ids);
  }

  /**
   * The handle shown on the highlighted luminaires or furniture. `'move'`
   * shows arrows for the axes they can slide along (ADRs 0039, 0049), and a
   * rotation ring on the floor around a single piece of furniture. `'aim'`
   * shows the aim point and rotation ring, for a single recessed or track
   * luminaire (ADR 0040). Default `'none'`.
   */
  get handle(): HandleMode {
    return this.#manipulator.mode;
  }

  /** Switches the handle shown on the highlighted items. */
  set handle(mode: HandleMode) {
    this.#manipulator.mode = mode;
  }

  /**
   * Whether drags snap: to a 10 cm grid from the room centre, into line with
   * other items of the same kind and the centre lines, and rotation rings in
   * 15° steps (ADR 0041).
   * Holding Alt during a drag moves freely. Default true.
   */
  get snapping(): boolean {
    return this.#manipulator.snapping;
  }

  /** Switches snapping for the next drags. */
  set snapping(on: boolean) {
    this.#manipulator.snapping = on;
  }

  /**
   * Calls `listener` with the distances to the walls and floor while
   * luminaires are moved, as they change, and with an empty list when the
   * move ends. The viewport draws the lines; labelling them is up to the
   * host, e.g. in its own number format. Returns an unsubscribe function.
   */
  onMeasure(listener: (measurements: readonly Measurement[]) => void): () => void {
    this.#measureListeners.add(listener);
    return () => this.#measureListeners.delete(listener);
  }

  /** Calls `listener` on every click in the viewport. Returns an unsubscribe function. */
  onPick(listener: (pick: PickEvent) => void): () => void {
    this.#pickListeners.add(listener);
    return () => this.#pickListeners.delete(listener);
  }

  /** Calls `listener` when dragging a luminaire or piece of furniture starts. Returns an unsubscribe function. */
  onMoveStart(listener: (start: MoveStartEvent) => void): () => void {
    return this.#manipulator.onMoveStart(listener);
  }

  /** Stops drawing and frees GPU resources. The canvas is removed from the container. */
  dispose(): void {
    // Both return promises only to wait for init(), which has already happened.
    void this.#renderer.setAnimationLoop(null);
    this.#gestures?.dispose();
    for (const { reject } of this.#captures) reject(new Error('Viewport disposed'));
    this.#captures = [];
    this.#unsubscribe?.();
    this.#unsubscribeAssets?.();
    this.#resizeObserver.disconnect();
    this.#controls.dispose();
    this.#room.dispose();
    this.#illuminance.dispose();
    this.#luminaires.dispose();
    this.#furniture.dispose();
    this.#windows.dispose();
    this.#walls.dispose();
    this.#zones.dispose();
    this.#stairs.dispose();
    this.#daylight.dispose();
    this.#models.dispose();
    this.#furnitureModels.dispose();
    this.#textures.dispose();
    this.#occlusion?.dispose();
    this.#manipulator.dispose();
    this.#renderer.domElement.remove();
    void this.#renderer.dispose();
  }

  /**
   * Renders one frame without outlines and copies it for each pending capture.
   * The copy must happen in the same task as the render: a WebGPU canvas's
   * contents are only readable until the frame is presented.
   */
  #renderCaptures(): void {
    const captures = this.#captures;
    this.#captures = [];
    const source = this.#renderer.domElement;
    this.#luminaires.setOutlinesVisible(false);
    this.#furniture.setOutlinesVisible(false);
    this.#windows.setOutlinesVisible(false);
    this.#walls.setOutlinesVisible(false);
    this.#zones.setOutlinesVisible(false);
    this.#stairs.setOutlinesVisible(false);
    this.#manipulator.group.visible = false;
    this.#draw();
    for (const { options, resolve, reject } of captures) {
      const copy = document.createElement('canvas');
      copy.width = source.width;
      copy.height = source.height;
      const context = copy.getContext('2d');
      if (!context) {
        reject(new Error('2D canvas unavailable for screenshot'));
        continue;
      }
      if (options.background) {
        context.fillStyle = options.background;
        context.fillRect(0, 0, copy.width, copy.height);
      }
      context.drawImage(source, 0, 0);
      copy.toBlob(
        (png) => (png ? resolve(png) : reject(new Error('PNG encoding failed'))),
        'image/png',
      );
    }
    this.#luminaires.setOutlinesVisible(true);
    this.#furniture.setOutlinesVisible(true);
    this.#windows.setOutlinesVisible(true);
    this.#walls.setOutlinesVisible(true);
    this.#zones.setOutlinesVisible(true);
    this.#stairs.setOutlinesVisible(true);
    this.#manipulator.group.visible = true;
  }

  #sync(scene: Scene, previous: Scene | undefined): void {
    // Windows cut holes in the room's surfaces, and zones finish parts of them
    // or open the ceiling (ADR 0089): the shell is rebuilt when they change.
    if (
      scene.room !== previous?.room ||
      scene.windows !== previous?.windows ||
      scene.zones !== previous?.zones
    ) {
      this.#updateRoom();
    }
    this.#luminaires.sync(scene, this.#highlighted, this.#renderMode);
    this.#syncFurniture(scene, this.#highlighted);
    this.#windows.sync(scene, this.#highlighted, this.#shading);
    this.#syncWalls();
    this.#zones.sync(scene, this.#highlighted);
    this.#syncStairs();
    this.#applyLighting(scene);
    // Whatever moved, the sun's shadows follow.
    this.#daylight.requestShadows();
    this.#manipulator.refresh();
    this.#reportLoading();
  }

  /**
   * Rebuilds the room shell, with each surface's texture once it's ready.
   * While a new texture loads, the surface keeps the one it had.
   */
  #updateRoom(): void {
    const scene = this.#simulator.scene;
    const openings = [...scene.windows, ...zoneOpenings(scene)];
    this.#room.update(scene.room, openings, scene.zones, this.#shading, (key, surface) =>
      this.#textureFor(key, surface),
    );
    // A texture that arrives may be on the interior walls or stairs too.
    this.#syncWalls();
    this.#syncStairs();
    this.#reportLoading();
  }

  /** Brings the furniture up to date; a model piece shows its model once it's parsed (ADR 0094). */
  #syncFurniture(scene: Scene, highlighted: readonly string[]): void {
    this.#furniture.sync(scene, highlighted, this.#shading, ({ modelId }) =>
      modelId
        ? this.#furnitureModels.get(modelId, this.#simulator.furnitureModel(modelId))
        : undefined,
    );
  }

  /** Brings the stairs up to date, each with its texture as last drawn (ADR 0090). */
  #syncStairs(): void {
    this.#stairs.sync(this.#simulator.scene, this.#highlighted, this.#shading, (key, surface) =>
      this.#textureFor(key, surface),
    );
  }

  /** Brings the interior walls up to date, each part with its texture as last drawn. */
  #syncWalls(): void {
    this.#walls.sync(this.#simulator.scene, this.#highlighted, this.#shading, (key, surface) =>
      this.#textureFor(key, surface),
    );
  }

  /**
   * The texture to draw on the surface `key` names, finished as `surface`:
   * its texture once it's ready, or while a new one loads, the one it had.
   */
  #textureFor(key: string, surface: Surface): PreparedTexture | undefined {
    const id = surface.texture;
    const texture = id ? this.#textures.get(id, this.#simulator.texture(id)) : undefined;
    const shown =
      texture ?? (id && !this.#textureReady(id) ? this.#shownTextures.get(key) : undefined);
    if (shown) this.#shownTextures.set(key, shown);
    else this.#shownTextures.delete(key);
    return shown;
  }

  /**
   * Whether something the scene shows is still loading: a product's IES file
   * or model, or a surface's texture, including parsing and decoding. Its
   * luminaire or surface waits meanwhile (ADR 0054).
   */
  get loading(): boolean {
    const scene = this.#simulator.scene;
    const products = new Set(scene.luminaires.map((l) => l.productId));
    for (const id of products) if (!this.#productReady(id)) return true;
    for (const { modelId } of scene.furniture) {
      if (modelId && !this.#furnitureModelReady(modelId)) return true;
    }
    return usedTextures(scene).some((id) => !this.#textureReady(id));
  }

  /**
   * Calls `listener` when `loading` changes, e.g. to show a spinner while it's
   * true. Returns an unsubscribe function.
   */
  onLoadingChange(listener: (loading: boolean) => void): () => void {
    this.#loadingListeners.add(listener);
    return () => this.#loadingListeners.delete(listener);
  }

  #reportLoading(): void {
    const loading = this.loading;
    if (loading === this.#lastLoading) return;
    this.#lastLoading = loading;
    this.#simulator.logger.debug(`[render] ${loading ? 'Loading' : 'Everything loaded'}`);
    this.#loadingListeners.forEach((listener) => listener(loading));
  }

  #productReady(productId: string): boolean {
    return (
      this.#simulator.productSettled(productId) &&
      !this.#models.isParsing(this.#simulator.model(productId))
    );
  }

  #furnitureModelReady(modelId: string): boolean {
    return (
      this.#simulator.furnitureModelSettled(modelId) &&
      !this.#furnitureModels.isParsing(this.#simulator.furnitureModel(modelId))
    );
  }

  #textureReady(textureId: string): boolean {
    return (
      this.#simulator.textureSettled(textureId) &&
      !this.#textures.isDecoding(this.#simulator.texture(textureId))
    );
  }

  /** Projects the dimensions' midpoints to the screen and reports them if anything changed. */
  #reportMeasurements(): void {
    const { clientWidth: width, clientHeight: height } = this.#container;
    const measurements: Measurement[] = [];
    for (const { from, to, lengthM } of this.#manipulator.dimensions) {
      const middle = new THREE.Vector3(
        (from.x + to.x) / 2,
        (from.y + to.y) / 2,
        (from.z + to.z) / 2,
      ).project(this.#camera);
      if (middle.z > 1) continue; // Behind the camera.
      measurements.push({
        lengthM,
        x: Math.round(((middle.x + 1) / 2) * width),
        y: Math.round(((1 - middle.y) / 2) * height),
      });
    }
    const serialized = JSON.stringify(measurements);
    if (serialized === this.#lastMeasurements) return;
    this.#lastMeasurements = serialized;
    this.#measureListeners.forEach((listener) => listener(measurements));
  }

  /** Updates the smoothed frame time with the frame starting at `now` (ms). */
  #measureFrame(now: number): void {
    if (this.#lastFrame !== undefined) {
      const ms = now - this.#lastFrame;
      this.#frameMs =
        this.#frameMs === 0 ? ms : this.#frameMs + (ms - this.#frameMs) * FRAME_SMOOTHING;
    }
    this.#lastFrame = now;
  }

  #resize(): void {
    const { clientWidth: width, clientHeight: height } = this.#container;
    if (width === 0 || height === 0) return;
    this.#renderer.setSize(width, height, false);
    this.#camera.aspect = width / height;
    this.#camera.updateProjectionMatrix();
  }

  #flyTo(position: THREE.Vector3, target: THREE.Vector3, animate: boolean): void {
    if (!animate) {
      this.#camera.position.copy(position);
      this.#controls.target.copy(target);
      // Orient now rather than on the next controls.update(), so picking works before the first frame.
      this.#camera.lookAt(target);
      return;
    }
    const fromPosition = this.#camera.position.clone();
    const fromTarget = this.#controls.target.clone();
    let start: number | undefined;
    this.#transition = (now) => {
      start ??= now;
      const t = Math.min(1, (now - start) / VIEW_TRANSITION_MS);
      const eased = 1 - Math.pow(1 - t, 3);
      this.#camera.position.lerpVectors(fromPosition, position, eased);
      this.#controls.target.lerpVectors(fromTarget, target, eased);
      if (t === 1) this.#transition = undefined;
    };
  }

  /**
   * A ray from the camera through a screen point. World matrices are brought up
   * to date first: three.js only updates them when it renders, so objects added
   * since the last frame (e.g. restored by undo), or the camera itself before
   * the first frame, would otherwise be in the wrong place.
   */
  #raycasterAt(clientX: number, clientY: number): THREE.Raycaster {
    this.#scene.updateMatrixWorld();
    this.#camera.updateMatrixWorld();
    const raycaster = new THREE.Raycaster();
    raycaster.setFromCamera(this.#pointer(clientX, clientY), this.#camera);
    return raycaster;
  }

  /** Screen coordinates → normalised device coordinates (−1…1). */
  #pointer(clientX: number, clientY: number): THREE.Vector2 {
    const rect = this.#renderer.domElement.getBoundingClientRect();
    return new THREE.Vector2(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1,
    );
  }

  #pick(event: PointerEvent, longPress: boolean): void {
    const target = this.#itemAt(event.clientX, event.clientY);
    this.#pickListeners.forEach((listener) => listener({ target, event, longPress }));
  }

  /**
   * The luminaire, piece, window or wall under a screen point. Luminaires come
   * first, even a little off them or behind a piece: they're small, often over
   * furniture (a pendant over a table), and what the tool is about. Otherwise
   * the nearest of a piece, a window and a wall. Items can also be picked from
   * the scene list.
   */
  #itemAt(clientX: number, clientY: number): PickTarget | null {
    const luminaireId = this.#luminaireAt(clientX, clientY);
    if (luminaireId) return { kind: 'luminaire', id: luminaireId };
    const raycaster = this.#raycasterAt(clientX, clientY);
    // Only windows drawn: one in a wall seen from outside is hidden with it.
    const shown = this.#windows.group.children.filter((root) => root.visible);
    const hits = [
      { kind: 'furniture', hit: raycaster.intersectObject(this.#furniture.group, true)[0] },
      { kind: 'window', hit: raycaster.intersectObjects(shown, true)[0] },
      { kind: 'wall', hit: raycaster.intersectObject(this.#walls.group, true)[0] },
      { kind: 'stair', hit: raycaster.intersectObject(this.#stairs.group, true)[0] },
    ] as const;
    let nearest: PickTarget | null = null;
    let distance = Infinity;
    for (const { kind, hit } of hits) {
      const id = hit && itemIdOf(hit.object);
      if (id && hit.distance < distance) [nearest, distance] = [{ kind, id }, hit.distance];
    }
    return nearest;
  }

  /** Where the ray through a screen point first meets furniture or a wall, if it does. */
  #solidHit(clientX: number, clientY: number): THREE.Intersection | undefined {
    const raycaster = this.#raycasterAt(clientX, clientY);
    return raycaster.intersectObjects(
      [this.#furniture.group, this.#walls.group, this.#stairs.group],
      true,
    )[0];
  }

  /**
   * The fixture under a screen point: the one the ray hits first (outlines
   * and other helpers skipped), else the nearest within PICK_SLOP_PX.
   */
  #luminaireAt(clientX: number, clientY: number): string | null {
    const raycaster = this.#raycasterAt(clientX, clientY);
    const hits = raycaster.intersectObject(this.#luminaires.group, true);
    const hit = hits.map((h) => itemIdOf(h.object)).find(Boolean);
    if (hit) return hit;
    const rect = this.#renderer.domElement.getBoundingClientRect();
    const pointer = new THREE.Vector2(clientX - rect.left, clientY - rect.top);
    const size = new THREE.Vector2(rect.width, rect.height);
    return this.#luminaires.nearestOnScreen(this.#camera, pointer, size, PICK_SLOP_PX) ?? null;
  }
}

/** The textures a scene's surfaces show: the room's, its walls' own and its interior walls'. */
function usedTextures({ room, walls, zones, stairs }: Scene): string[] {
  const surfaces = [
    ...Object.values(room.surfaces),
    ...Object.values(room.wallFinishes ?? {}),
    ...walls.flatMap((wall) => Object.values(wall.finishes ?? {})),
    ...zones.flatMap((zone) => [zone.floor, zone.walls].filter((s) => s !== undefined)),
    ...stairs.flatMap((stair) => (stair.finish ? [stair.finish] : [])),
  ];
  return surfaces.flatMap((surface) => (surface.texture ? [surface.texture] : []));
}
