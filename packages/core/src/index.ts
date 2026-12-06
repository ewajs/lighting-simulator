export { Simulator } from './simulator';
export type { EditOptions, SceneListener, SimulatorOptions, WallEditOptions } from './simulator';
export type { PhotometryListener } from './photometry/asset';
export type { ModelListener } from './model-asset';
export type { LinearRgb, TextureListener } from './texture-asset';
export { colorReflectance, MAX_COLOR_REFLECTANCE } from './texture-asset';
export { Viewport } from './render/Viewport';
export { LONG_PRESS_MS } from './render/PointerGestures';
export { measureModel } from './render/model-size';
export type {
  Diagnostics,
  Measurement,
  PickEvent,
  ScreenshotOptions,
  ViewportOptions,
} from './render/Viewport';
export type { HandleMode, MoveStartEvent } from './render/Manipulator';
export type { ViewName } from './render/lighting';
export type { RenderMode } from './render/RoomMeshes';
export type { SurfacePoint } from './render/IlluminanceMeshes';
export { parseIes } from './photometry/ies';
export { beamAngleDeg, candelaAt, totalFlux } from './photometry/distribution';
export { DEFAULT_ROOM } from './room';
export { consoleLogger } from './logger';
export type { Logger, LogLevel } from './logger';
export { summarizeScene } from './summary';
export { analyseIlluminance, analyseSceneLight } from './analysis/analyse';
export type { IlluminanceAnalysis, SurfaceResult } from './analysis/analyse';
export { DEFAULT_ANALYSIS_SETTINGS } from './analysis/settings';
export type { AnalysisInputs, AnalysisSettings } from './analysis/settings';
export { directLight } from './analysis/direct-light';
export type { DirectLight } from './analysis/direct-light';
export { illuminanceAt, indirectLight, sceneLight } from './analysis/scene-light';
export type { PointIlluminance, SceneLight } from './analysis/scene-light';
export {
  daylightIlluminance,
  daylightSources,
  inWindow,
  NO_DAYLIGHT,
} from './analysis/window-light';
export type { DaylightSources, WindowSource } from './analysis/window-light';
export { GROUND_REFLECTANCE, skyFor } from './analysis/sky';
export type { Sky } from './analysis/sky';
export { AnalysisCache, bounceGeometryKey } from './analysis/cache';
export type { FormFactors } from './analysis/radiosity';
export { analysisSnapshot, snapshotInputs } from './analysis/snapshot';
export type { AnalysisSnapshot } from './analysis/snapshot';
export { checkCalculationOptions, DEFAULT_CALCULATION_OPTIONS } from './analysis/options';
export type { CalculationOptions } from './analysis/options';
export type { IndirectLight } from './analysis/radiosity';
export type { Patch, PatchCuts } from './analysis/patches';
export { directIlluminance } from './analysis/direct';
export { maxGridSpacing } from './analysis/calc-grid';
export type { CalcGrid, CalcSurfaceName, GridRect } from './analysis/calc-grid';
export {
  DAYLIGHT_FALSE_COLOUR_STOPS,
  FALSE_COLOUR_STOPS,
  falseColour,
  falseColourStops,
} from './analysis/false-colour';
export type { FalseColourStop } from './analysis/false-colour';
export {
  COVERED_GAP_M,
  coveredByFurniture,
  FURNITURE_BLOCKING,
  TABLE_TOP_M,
  wallBlockers,
} from './analysis/occlusion';
export type { Blocker } from './analysis/occlusion';
export type { Distribution, PointSource } from './analysis/sources';
export type { IlluminanceStats } from './analysis/stats';
export { fixtureLayout, modelLayout } from './fixture-layout';
export type { FixtureLayout } from './fixture-layout';
export { luminaireFrame } from './luminaire-frame';
export type { LuminaireFrame } from './luminaire-frame';
export type { SceneSummary } from './summary';
export type { RoomSize } from './room';
export type { AddLuminaireOptions, LuminairePatch } from './luminaires';
export type { AddFurnitureOptions, FurniturePatch } from './furniture';
export { findItem } from './scene-items';
export {
  parseScene,
  SCENE_FILE_EXTENSION,
  SCENE_FILE_FORMAT,
  SCENE_FILE_VERSION,
  SceneFileError,
  serializeScene,
  unknownProducts,
} from './scene-file';
export type { SceneFile, SceneFileProblem, SceneUpgrade } from './scene-file';
export { MAX_MODEL_SIDE_M, MAX_SIZE_SHARE, MIN_MODEL_SIDE_M, MIN_SIZE_SHARE } from './furniture';
export {
  FINISHES,
  finishOf,
  FURNITURE_KINDS,
  FURNITURE_TYPES,
  isHexColor,
} from './furniture-kinds';
export type { Finish, FurnitureType } from './furniture-kinds';
export type {
  Aim,
  Catalog,
  FinishName,
  FinishValue,
  HexColor,
  FloorPoint,
  Furniture,
  FurnitureFinish,
  FurnitureKind,
  FurnitureSize,
  GlazingKind,
  ItemKind,
  Luminaire,
  LuminousOpening,
  ModelProvider,
  MountType,
  Photometry,
  PhotometryProvider,
  PickTarget,
  Product,
  Room,
  RoomWall,
  RoomWindow,
  Daylight,
  SkyKind,
  Scene,
  SceneItem,
  SceneStorage,
  SharedScene,
  Surface,
  SurfaceName,
  TextureImage,
  TextureProvider,
  Vec3,
  Door,
  Wall,
  WallAxis,
  WallWindow,
  Zone,
  Stair,
  StairDirection,
  WallFace,
  WindowCovering,
  WindowSurface,
} from './types';
export {
  acrossAxis,
  addWall,
  assertWall,
  constrainWall,
  copyWall,
  MAX_WALL_THICKNESS_M,
  MIN_WALL_LENGTH_M,
  MIN_WALL_THICKNESS_M,
  roomExtent,
  updateWall,
  WALL_THICKNESS_M,
  wallBounds,
  wallEnds,
  wallSides,
} from './walls';
export type { AddWallOptions, WallPatch, WallSide } from './walls';
export {
  constrainDoors,
  constrainWallWindows,
  DOOR_HEIGHT_M,
  DOOR_WIDTH_M,
  freeOffset,
  MIN_DOOR_HEIGHT_M,
  MIN_DOOR_WIDTH_M,
  MIN_WALL_WINDOW_SIDE_M,
  WALL_WINDOW_GLAZINGS,
  WALL_WINDOW_HEIGHT_M,
  WALL_WINDOW_SILL_M,
  WALL_WINDOW_WIDTH_M,
  wallBoxes,
} from './openings';
export type { Box } from './openings';
export { ROOM_WALLS, roomWallSurface, WALL_FACES, wallFaceSurface } from './finishes';
export {
  addZone,
  constrainZone,
  copyZone,
  fitZone,
  inZone,
  MIN_ZONE_SIDE_M,
  updateZone,
  zoneBounds,
  zoneOpenings,
  zoneRoomWalls,
} from './zones';
export type { ZonePatch, ZoneUpdate } from './zones';
export {
  addStair,
  constrainStair,
  copyStair,
  MIN_STAIR_HEIGHT_M,
  MIN_STAIR_LENGTH_M,
  MIN_STAIR_WIDTH_M,
  RISER_M,
  STAIR_DIRECTIONS,
  STAIR_FINISH,
  STAIR_WIDTH_M,
  stairBoxes,
  stairFinish,
  stairFootprint,
  stairSteps,
  TREAD_M,
  updateStair,
} from './stairs';
export type { StairPatch, StairUpdate } from './stairs';
export {
  addWindow,
  assertWindow,
  constrainWindow,
  copyWindow,
  COVERINGS,
  GLAZINGS,
  isDoor,
  letsLightThrough,
  MIN_WINDOW_SIDE_M,
  updateWindow,
  WINDOW_MARGIN_M,
  WINDOW_SURFACES,
  WINDOW_TYPES,
  windowAt,
  windowRect,
} from './windows';
export type { WindowPatch, WindowPreset, WindowRect, WindowType } from './windows';
export {
  assertDaylight,
  dayOfYear,
  DEFAULT_DAYLIGHT,
  SKY_KINDS,
  solarDeclinationDeg,
  sunDirection,
  sunPosition,
  updateDaylight,
} from './daylight';
export type { DaylightPatch, SunPosition } from './daylight';
