/**
 * Scene data model. Plain readonly data, SI units (metres, watts, lumens,
 * kelvin) unless a name says otherwise (e.g. `beamDeg`).
 *
 * Coordinates: Y is up and the room is centred on the origin. The floor is
 * y = 0, x spans ±width/2 and z spans ±depth/2. The back wall is z = −depth/2.
 */

/** A point in metres. */
export interface Vec3 {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

/** A point on the floor plan, in metres. */
export interface FloorPoint {
  readonly x: number;
  readonly z: number;
}

/** Finish of a room surface. */
export interface Surface {
  /** sRGB hex colour, e.g. `#f2f0ec`. */
  readonly color: string;
  /** Diffuse reflectance ρ, 0–1 (exclusive of 1). */
  readonly reflectance: number;
  /**
   * A texture the host's TextureProvider supplies, by id. Its image replaces
   * `color`, scaled so its average brightness equals `reflectance` (ADR 0050).
   */
  readonly texture?: string;
  /**
   * With a texture, the colour it's recoloured to (ADR 0092): its pattern
   * stays, its average becomes this colour, at `reflectance`. Not set, the
   * photo's own colours.
   */
  readonly tint?: string;
}

/** The room surfaces that can be finished independently. */
export type SurfaceName = 'floor' | 'walls' | 'ceiling';

/** One of the room's own four walls, named by the side of the room it's on, as windows name them. */
export type RoomWall = 'wall-x-' | 'wall-x+' | 'wall-z-' | 'wall-z+';

/** A rectangular room. */
export interface Room {
  readonly width: number;
  readonly depth: number;
  readonly height: number;
  readonly surfaces: Readonly<Record<SurfaceName, Surface>>;
  /**
   * Walls finished unlike the rest (ADR 0086), e.g. an accent wall. The
   * walls not named here take `surfaces.walls`.
   */
  readonly wallFinishes?: Readonly<Partial<Record<RoomWall, Surface>>>;
}

/** How a product is installed. Decides where it can be placed. */
export type MountType = 'recessed' | 'pendant' | 'track' | 'wall' | 'floor' | 'table';

/**
 * What the simulation needs to know about a product. Display data (name,
 * finish, category, images) belongs to the host's catalog, not to core.
 */
export interface Product {
  readonly id: string;
  readonly mount: MountType;
  /** Electrical power in W. */
  readonly power: number;
  /** Luminous flux in lm. */
  readonly flux: number;
  /** Nominal colour temperature in K. */
  readonly cct: number;
  /** Full beam angle in degrees. */
  readonly beamDeg: number;
  /** Pendants only: distance from the ceiling to the fixture, in m. */
  readonly suspension?: number;
}

/** Where a luminaire points. Zero tilt points straight down. */
export interface Aim {
  readonly tiltDeg: number;
  readonly panDeg: number;
}

/** A placed instance of a product. */
export interface Luminaire {
  readonly id: string;
  readonly productId: string;
  readonly position: Vec3;
  readonly aim: Aim;
  /** Output level, 0–1. */
  readonly dimming: number;
  readonly on: boolean;
  /** Colour temperature in K. Starts at the product's nominal CCT. */
  readonly cct: number;
}

/** The built-in furniture pieces (ADR 0047). */
export type FurnitureKind =
  | 'sofa'
  | 'armchair'
  | 'coffee-table'
  | 'tv-unit'
  | 'plant'
  | 'dining-table'
  | 'chair'
  | 'desk'
  | 'office-chair'
  | 'bookcase'
  | 'bed'
  | 'kitchen-island'
  | 'display-plinth'
  | 'artwork'
  | 'kitchen-counter'
  | 'wall-cabinet'
  | 'fridge'
  | 'cooker'
  | 'sideboard'
  | 'display-cabinet'
  | 'wardrobe'
  | 'round-table'
  | 'toilet'
  | 'vanity'
  | 'bathtub'
  | 'rug'
  | 'car'
  | 'model';

/** The furniture palette's finishes; `FINISHES` has their colours and reflectances. */
export type FinishName =
  | 'oak'
  | 'walnut'
  | 'white'
  | 'charcoal'
  | 'metal'
  | 'linen'
  | 'slate'
  | 'concrete'
  | 'terracotta'
  | 'leaf'
  | 'leafLight'
  | 'soil'
  | 'steel';

/** An sRGB hex colour, e.g. `#b8694c`: a finish of one's own colour (ADR 0093). */
export type HexColor = `#${string}`;

/** A part's finish: one of the palette's, or a colour of one's own (ADR 0093). */
export type FinishValue = FinishName | HexColor;

/** A piece's outer size: width along its x, depth along its z (front to back), height up. */
export interface FurnitureSize {
  readonly width: number;
  readonly depth: number;
  readonly height: number;
}

/** A piece's two finishes. What each covers depends on the piece, e.g. a sofa's upholstery and legs. */
export interface FurnitureFinish {
  readonly main: FinishValue;
  readonly accent: FinishValue;
}

/** A placed piece of furniture. It shapes the room and catches light, but gives none. */
export interface Furniture {
  readonly id: string;
  readonly kind: FurnitureKind;
  /**
   * On the floor: the centre of the piece's footprint, so y = 0. On a wall
   * (artwork): the centre of its back, on the wall.
   */
  readonly position: Vec3;
  /**
   * Turn around the vertical in degrees, in [−180, 180). At 0 the piece's
   * front faces +z; 90 turns it to face +x. Wall pieces face away from their wall.
   */
  readonly rotationDeg: number;
  readonly size: FurnitureSize;
  readonly finish: FurnitureFinish;
  /**
   * For a `model` piece (ADR 0094): the 3D model drawn for it, by id, from
   * the host's furniture ModelProvider. It's fitted to `size`.
   */
  readonly modelId?: string;
}

/** The surfaces a window can be in: a wall, or the ceiling (a skylight). */
export type WindowSurface = 'wall-x-' | 'wall-x+' | 'wall-z-' | 'wall-z+' | 'ceiling';

/**
 * What fills a window or door (ADR 0078, 0087): clear, tinted (darker) or
 * frosted glass (it scatters what it lets through); nothing, an open
 * opening; or an opaque leaf, a solid door that lets no light through.
 */
export type GlazingKind = 'clear' | 'tinted' | 'frosted' | 'none' | 'opaque';

/** What covers a window: nothing, a sheer curtain (it scatters light), or a closed blind. */
export type WindowCovering = 'none' | 'sheer' | 'blind';

/**
 * An opening in one of the room's own walls or the ceiling, glazed (ADR
 * 0078). One whose bottom is at the floor is a door (ADR 0087). On a wall, `width`
 * runs along it and `height` up it; in the ceiling, `width` runs along x and
 * `height` along z. Named RoomWindow so it doesn't hide the DOM's Window.
 */
export interface RoomWindow {
  readonly id: string;
  readonly surface: WindowSurface;
  /** The opening's centre, on its surface (a wall's plane, or the ceiling's). */
  readonly position: Vec3;
  readonly width: number;
  readonly height: number;
  readonly glazing: GlazingKind;
  readonly covering: WindowCovering;
}

/**
 * One of an interior wall's two long faces: `before` faces −x or −z (left,
 * or the back), `after` faces +x or +z (right, or the front).
 */
export type WallFace = 'before' | 'after';

/** Which way an interior wall runs on the floor plan: along x (the room's width) or z (its depth). */
export type WallAxis = 'x' | 'z';

/**
 * A doorway in an interior wall (ADR 0085): an opening from the floor up,
 * through the wall's thickness, with the wall above it as a lintel.
 */
export interface Door {
  /** Its centre along the wall, from the wall's centre, in m: negative towards −x or −z. */
  readonly offset: number;
  readonly width: number;
  /** From the floor to the lintel, in m. As tall as the room, there's no lintel. */
  readonly height: number;
}

/**
 * A window in an interior wall (ADR 0088): an opening over a sill, through
 * the wall's thickness, with wall below and above it. Through it, one space
 * sees the next, e.g. a kitchen the patio.
 */
export interface WallWindow {
  /** Its centre along the wall, from the wall's centre, in m: negative towards −x or −z. */
  readonly offset: number;
  readonly width: number;
  /** From the floor to its bottom edge, in m. */
  readonly sill: number;
  /** From its bottom edge to its top, in m. */
  readonly height: number;
  /** Its glass, or none. Only the picture shows it: the calculation takes it as open. */
  readonly glazing: Exclude<GlazingKind, 'opaque'>;
}

/**
 * An interior wall (ADR 0083): a straight partition from the floor to the
 * ceiling, running along x or z, that divides the room into spaces. It is a
 * box: `length` along its axis, `thickness` across it, the room's height up,
 * with its doorways and windows cut out of it.
 */
export interface Wall {
  readonly id: string;
  readonly axis: WallAxis;
  /** The centre of its footprint, on the floor, so y = 0. */
  readonly position: Vec3;
  /** End to end, along its axis, in m. */
  readonly length: number;
  /** Across its axis, in m. */
  readonly thickness: number;
  /** Its doorways (ADR 0085), in no particular order. */
  readonly doors: readonly Door[];
  /** Its windows (ADR 0088), in no particular order. */
  readonly windows: readonly WallWindow[];
  /**
   * Faces finished unlike the room's walls (ADR 0086). A face not named
   * here, and the ends and top, take the room's `surfaces.walls`.
   */
  readonly finishes?: Readonly<Partial<Record<WallFace, Surface>>>;
}

/**
 * A zone of the floor plan (ADR 0089): a named rectangle, such as a kitchen
 * or a patio, with its own floor and the room's walls along it finished on
 * their own, and, for a patio, no ceiling over it: open to the sky.
 */
export interface Zone {
  readonly id: string;
  /** What it's called, e.g. "Kitchen"; empty for a numbered default. */
  readonly name: string;
  /** The centre of its rectangle, on the floor, so y = 0. */
  readonly position: Vec3;
  /** Along x, in m. */
  readonly width: number;
  /** Along z, in m. */
  readonly depth: number;
  /** No ceiling over it: open to the sky, as a patio is. */
  readonly open: boolean;
  /** Its floor, unlike the room's. Not set, the room's. */
  readonly floor?: Surface;
  /** The room's own walls along it, unlike the rest of them. Not set, as they are. */
  readonly walls?: Surface;
}

/** Which way a stair rises: towards +x or −x, or towards +z (the front) or −z (the back). */
export type StairDirection = 'x+' | 'x-' | 'z+' | 'z-';

/**
 * A straight stair (ADR 0090): a flight of equal steps, solid underneath,
 * rising from the floor towards `direction`. Its steps are as many as keep
 * each riser comfortable (`stairSteps`).
 */
export interface Stair {
  readonly id: string;
  /** The centre of its footprint, on the floor, so y = 0. */
  readonly position: Vec3;
  readonly direction: StairDirection;
  /** Across its run, in m. */
  readonly width: number;
  /** Its run, from the first step's front to the last step's back, in m. */
  readonly length: number;
  /** From the floor to the top step's tread, in m. */
  readonly height: number;
  /** Its finish. Not set, a light concrete or stone (`STAIR_FINISH`). */
  readonly finish?: Surface;
}

/** The kinds of things placed in a room. */
export type ItemKind = 'luminaire' | 'furniture' | 'window' | 'wall' | 'zone' | 'stair';

/** A scene item with its kind, e.g. as found by `findItem`. */
export type SceneItem =
  | { readonly kind: 'luminaire'; readonly item: Luminaire }
  | { readonly kind: 'furniture'; readonly item: Furniture }
  | { readonly kind: 'window'; readonly item: RoomWindow }
  | { readonly kind: 'wall'; readonly item: Wall }
  | { readonly kind: 'zone'; readonly item: Zone }
  | { readonly kind: 'stair'; readonly item: Stair };

/** A scene item by kind and id, e.g. as picked in the viewport. */
export type PickTarget =
  | { readonly kind: 'luminaire'; readonly id: string }
  | { readonly kind: 'furniture'; readonly id: string }
  | { readonly kind: 'window'; readonly id: string }
  | { readonly kind: 'wall'; readonly id: string }
  | { readonly kind: 'zone'; readonly id: string }
  | { readonly kind: 'stair'; readonly id: string };

/**
 * The sky outside: overcast, or clear with the sun. Night is a time, not a
 * sky: once the sun is below the horizon there's no daylight.
 */
export type SkyKind = 'overcast' | 'clear';

/**
 * The daylight outside the room's windows (ADR 0079): the sky, when, and
 * where on Earth the room is and which way it faces.
 */
export interface Daylight {
  readonly sky: SkyKind;
  /** Local solar time in hours, 0–24: 12 is solar noon, when the sun is highest. */
  readonly solarHour: number;
  /** The date: month 1–12 and day of the month (years taken as 365 days). */
  readonly month: number;
  readonly day: number;
  /** The site's latitude, in degrees: north positive, south negative. */
  readonly latitudeDeg: number;
  /**
   * Which way north is, in degrees clockwise seen from above from the room's
   * −z (behind the back wall): 0 puts north behind the back wall, 90 behind
   * the right wall (+x).
   */
  readonly northDeg: number;
}

/** The editable document: everything that is saved and undoable. */
export interface Scene {
  readonly room: Room;
  readonly luminaires: readonly Luminaire[];
  readonly furniture: readonly Furniture[];
  readonly windows: readonly RoomWindow[];
  /** Interior walls (ADR 0083). The room's own four walls aren't among them. */
  readonly walls: readonly Wall[];
  /** Zones of the floor plan (ADR 0089), later ones over earlier ones where they overlap. */
  readonly zones: readonly Zone[];
  /** Stairs (ADR 0090). */
  readonly stairs: readonly Stair[];
  readonly daylight: Daylight;
}

/**
 * A luminaire's measured light distribution, from an IES LM-63 file
 * (Type C photometry). Angles follow LM-63: vertical 0° points straight down
 * (nadir) and 180° straight up; horizontal 0° runs along the luminaire's
 * length and increases anticlockwise seen from above. The range of the
 * horizontal angles says which symmetry the file assumes.
 */
export interface Photometry {
  /** Vertical angles in degrees, strictly ascending, within 0–180. */
  readonly verticalDeg: readonly number[];
  /** Horizontal angles in degrees, strictly ascending, as measured. */
  readonly horizontalDeg: readonly number[];
  /**
   * Luminous intensity in cd: one row per horizontal angle, one value per
   * vertical angle. Already scaled by the file's multiplier and ballast factors.
   */
  readonly candela: readonly (readonly number[])[];
  /** Input power in W, as stated in the file. */
  readonly power: number;
  /** The size of the opening the light leaves from, for calculations close to the luminaire. */
  readonly luminousOpening: LuminousOpening;
  /** Header keywords without brackets, e.g. `LUMINAIRE` or `LUMCAT`. */
  readonly keywords: Readonly<Record<string, string>>;
}

/**
 * The size of a luminaire's light-emitting opening, in m, from its IES file.
 * In the luminaire's own frame: width runs along horizontal 90°–270° (x),
 * length along 0°–180° (z) and height up (y). All zero for a point source,
 * which is what most files state.
 */
export interface LuminousOpening {
  readonly widthM: number;
  readonly lengthM: number;
  readonly heightM: number;
  /** A circle or ellipse seen from below, rather than a rectangle. */
  readonly round: boolean;
}

/** Synchronous product lookup supplied by the host. */
export interface Catalog {
  /** The product with this id, or undefined if the catalog doesn't have it. */
  get(productId: string): Product | undefined;
}

/**
 * Supplies products' IES files, e.g. from a backend's download links.
 * Injected by the host; core never fetches anything itself.
 */
export interface PhotometryProvider {
  /**
   * The text of the product's IES LM-63 file, or undefined if it has none.
   * Decoding the bytes is up to the host (IES files are usually ASCII or Latin-1).
   */
  load(productId: string): Promise<string | undefined>;
}

/** A surface texture's image, as a TextureProvider supplies it. */
export interface TextureImage {
  /** A JPEG or PNG file. Only its colours are used: no normal or roughness maps. */
  readonly data: ArrayBuffer;
  /** How much of the surface one copy of the image covers, in m, along its width and height. */
  readonly widthM: number;
  readonly heightM: number;
}

/**
 * Supplies surface textures, e.g. a flooring catalogue's photos. Injected by
 * the host; core never fetches anything itself (ADR 0050).
 */
export interface TextureProvider {
  /** The texture's image, or undefined if there's none with this id. */
  load(textureId: string): Promise<TextureImage | undefined>;
}

/** A scene a link pointed to, as `SceneStorage.open` returns it. */
export interface SharedScene {
  /** The scene file (`serializeScene`), to read with `parseScene`. */
  readonly file: string;
  /**
   * The link without the shared scene. The app puts it in the address bar once
   * the scene is open, so a reload keeps the user's edits instead of opening
   * the link again.
   */
  readonly pageLink: string;
}

/**
 * Keeps scenes and hands out links to them, e.g. the integrator's backend
 * (ADR 0053). It stores scene files, so a scene's version travels with it.
 */
export interface SceneStorage {
  /** Keeps a scene file and returns a link that opens a copy of it. */
  share(file: string): Promise<string>;
  /**
   * The scene `link` points to, or undefined if it points to none. The app
   * calls it once, with the page's own address, when it starts.
   */
  open(link: string): Promise<SharedScene | undefined>;
}

/**
 * Supplies products' 3D models, e.g. from a backend's download links.
 * Injected by the host; core never fetches anything itself. Models follow the
 * conventions in ADR 0043: binary glTF, metres, Y up, origin at the mounting
 * point, front towards +Z.
 */
export interface ModelProvider {
  /** The product's model as a binary glTF (.glb) file, or undefined if it has none. */
  load(productId: string): Promise<ArrayBuffer | undefined>;
}
