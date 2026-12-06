import { msg } from '@lit/localize';
import {
  isDoor,
  type CalcSurfaceName,
  type FinishName,
  type FurnitureKind,
  type GlazingKind,
  type MountType,
  type Scene,
  type WallAxis,
  type WindowCovering,
  type WindowPreset,
} from '@luxstudio/core';

/** Translated name of a mount type. A function so it's evaluated at render time. */
export const mountLabel = (mount: MountType): string =>
  ({
    recessed: msg('Recessed'),
    pendant: msg('Pendant'),
    track: msg('Track'),
    wall: msg('Wall'),
    floor: msg('Floor lamp'),
    table: msg('Table lamp'),
  })[mount];

/** Translated name of a kind of furniture. */
export const furnitureLabel = (kind: FurnitureKind): string =>
  ({
    sofa: msg('Sofa'),
    armchair: msg('Armchair'),
    'coffee-table': msg('Coffee table'),
    'tv-unit': msg('TV unit'),
    plant: msg('Plant'),
    'dining-table': msg('Dining table'),
    chair: msg('Chair'),
    desk: msg('Desk'),
    'office-chair': msg('Office chair'),
    bookcase: msg('Bookcase'),
    bed: msg('Bed'),
    'kitchen-island': msg('Kitchen island'),
    'display-plinth': msg('Display plinth'),
    artwork: msg('Artwork'),
    'kitchen-counter': msg('Kitchen counter'),
    'wall-cabinet': msg('Wall cabinet'),
    fridge: msg('Fridge'),
    cooker: msg('Cooker'),
    sideboard: msg('Sideboard'),
    'display-cabinet': msg('Display cabinet'),
    wardrobe: msg('Wardrobe'),
    'round-table': msg('Round table'),
    toilet: msg('Toilet'),
    vanity: msg('Vanity'),
    bathtub: msg('Bathtub'),
    rug: msg('Rug'),
    car: msg('Car'),
    model: msg('3D model'),
  })[kind];

/** Translated name of a furniture finish. */
export const finishLabel = (finish: FinishName): string =>
  ({
    oak: msg('Oak'),
    walnut: msg('Walnut'),
    white: msg('White'),
    charcoal: msg('Charcoal'),
    metal: msg('Metal'),
    linen: msg('Linen'),
    slate: msg('Slate'),
    concrete: msg('Concrete'),
    terracotta: msg('Terracotta'),
    leaf: msg('Green'),
    leafLight: msg('Light green'),
    soil: msg('Soil'),
    steel: msg('Stainless steel'),
  })[finish];

/** What a piece's main and accent finishes cover, e.g. a sofa's upholstery and legs. */
export const finishPartLabels = (kind: FurnitureKind): { main: string; accent: string } =>
  ({
    sofa: { main: msg('Upholstery'), accent: msg('Legs') },
    armchair: { main: msg('Upholstery'), accent: msg('Legs') },
    'coffee-table': { main: msg('Top'), accent: msg('Shelf') },
    'tv-unit': { main: msg('Cabinet'), accent: msg('Legs') },
    plant: { main: '', accent: msg('Pot') },
    'dining-table': { main: msg('Wood'), accent: '' },
    chair: { main: msg('Wood'), accent: msg('Seat') },
    desk: { main: msg('Top'), accent: msg('Legs') },
    'office-chair': { main: msg('Upholstery'), accent: msg('Base') },
    bookcase: { main: msg('Shelves'), accent: msg('Back') },
    bed: { main: msg('Bedding'), accent: msg('Wood') },
    'kitchen-island': { main: msg('Cabinet'), accent: msg('Worktop') },
    'display-plinth': { main: msg('Plinth'), accent: msg('Sculpture') },
    artwork: { main: msg('Frame'), accent: msg('Canvas') },
    'kitchen-counter': { main: msg('Cabinet'), accent: msg('Worktop') },
    'wall-cabinet': { main: msg('Cabinet'), accent: '' },
    fridge: { main: msg('Body'), accent: msg('Handles') },
    cooker: { main: msg('Body'), accent: '' },
    sideboard: { main: msg('Cabinet'), accent: msg('Legs') },
    'display-cabinet': { main: msg('Cabinet'), accent: msg('Shelves') },
    wardrobe: { main: msg('Doors'), accent: msg('Handles') },
    'round-table': { main: msg('Top'), accent: msg('Base') },
    toilet: { main: msg('Ceramic'), accent: msg('Seat') },
    vanity: { main: msg('Cabinet'), accent: msg('Top') },
    bathtub: { main: msg('Ceramic'), accent: '' },
    rug: { main: msg('Field'), accent: msg('Border') },
    car: { main: msg('Paint'), accent: '' },
    model: { main: '', accent: '' },
  })[kind];

/** A display name per piece of furniture: its kind and a number, e.g. "Chair 2". */
export function furnitureNames(scene: Scene): ReadonlyMap<string, string> {
  const counts = new Map<FurnitureKind, number>();
  const names = new Map<string, string>();
  for (const { id, kind } of scene.furniture) {
    const count = (counts.get(kind) ?? 0) + 1;
    counts.set(kind, count);
    names.set(id, `${furnitureLabel(kind)} ${count}`);
  }
  return names;
}

/** A calculation surface's name (ADR 0064). Seen from above, x runs left to right and z back to front. */
export const surfaceLabel = (surface: CalcSurfaceName): string =>
  ({
    'work-plane': msg('Work plane'),
    floor: msg('Floor'),
    ceiling: msg('Ceiling'),
    'wall-x-': msg('Left wall'),
    'wall-x+': msg('Right wall'),
    'wall-z-': msg('Back wall'),
    'wall-z+': msg('Front wall'),
  })[surface];

/** Translated name of a window preset, as the catalog offers it. */
export const windowPresetLabel = (preset: WindowPreset): string =>
  ({
    window: msg('Window'),
    'tall-window': msg('Tall window'),
    skylight: msg('Skylight'),
    door: msg('Door'),
    'glass-door': msg('Glass door'),
    'garage-door': msg('Garage door'),
  })[preset];

/** Translated name of a kind of glass. */
export const glazingLabel = (glazing: GlazingKind): string =>
  ({
    clear: msg('Clear'),
    tinted: msg('Tinted'),
    frosted: msg('Frosted'),
    none: msg('None (open)', { id: 'glazing-none' }),
    opaque: msg('Solid leaf'),
  })[glazing];

/** Translated name of a window covering. */
export const coveringLabel = (covering: WindowCovering): string =>
  ({
    none: msg('None'),
    sheer: msg('Sheer curtain'),
    blind: msg('Blind'),
  })[covering];

/** Translated name of the way an interior wall runs, as seen from the default camera. */
export const wallAxisLabel = (axis: WallAxis): string =>
  axis === 'x' ? msg('Side to side') : msg('Back to front');

/** A numbered name for each interior wall, in the scene's order: Wall 1, Wall 2… */
export function wallNames(scene: Scene): ReadonlyMap<string, string> {
  return new Map(
    scene.walls.map(({ id }, k) => [id, `${msg('Wall', { id: 'interior-wall' })} ${k + 1}`]),
  );
}

/**
 * A display name per window, numbered like furniture: "Window 2", "Skylight
 * 1" in the ceiling, or "Door 1" from the floor (ADR 0087).
 */
export function windowNames(scene: Scene): ReadonlyMap<string, string> {
  let [windows, skylights, doors] = [0, 0, 0];
  const names = new Map<string, string>();
  for (const window of scene.windows) {
    names.set(
      window.id,
      window.surface === 'ceiling'
        ? `${msg('Skylight')} ${++skylights}`
        : isDoor(window)
          ? `${msg('Door')} ${++doors}`
          : `${msg('Window')} ${++windows}`,
    );
  }
  return names;
}

/**
 * A display name per zone (ADR 0089): its own, or "Zone 2" for one without,
 * numbered among the zones.
 */
export function zoneNames(scene: Scene): ReadonlyMap<string, string> {
  return new Map(
    scene.zones.map(({ id, name }, k) => [id, name.trim() || `${msg('Zone')} ${k + 1}`]),
  );
}

/** A display name per stair (ADR 0090): "Stair 2", numbered among the stairs. */
export function stairNames(scene: Scene): ReadonlyMap<string, string> {
  return new Map(scene.stairs.map(({ id }, k) => [id, `${msg('Stair')} ${k + 1}`]));
}
