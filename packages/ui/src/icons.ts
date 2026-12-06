import { html, type TemplateResult } from 'lit';
import { unsafeSVG } from 'lit/directives/unsafe-svg.js';
import type { IconNode } from 'lucide';
import {
  BrickWall,
  ChartNoAxesColumnIncreasing,
  Columns2,
  DoorClosed,
  DoorOpen,
  Grid2x2,
  LampCeiling,
  LampDesk,
  LampFloor,
  LampWallDown,
  Lightbulb,
  PanelTop,
  Spotlight,
  SquareDashed,
  Sun,
  Warehouse,
} from 'lucide';
import { isDoor, type MountType, type RoomWindow, type WindowPreset } from '@luxstudio/core';

const markup = new WeakMap<IconNode, string>();

/**
 * A Lucide icon's shapes as SVG markup for a 24 × 24 viewBox, e.g. to place
 * one inside a larger drawing. Icon data comes from the lucide package, so
 * the markup is safe to render.
 */
export function iconMarkup(node: IconNode): string {
  let inner = markup.get(node);
  if (inner === undefined) {
    inner = node
      .map(([tag, attrs]) => {
        const attributes = Object.entries(attrs)
          .filter(([, value]) => value !== undefined)
          .map(([name, value]) => `${name}="${String(value)}"`)
          .join(' ');
        return `<${tag} ${attributes}/>`;
      })
      .join('');
    markup.set(node, inner);
  }
  return inner;
}

/**
 * Renders a Lucide icon (ADR 0023) inheriting the text colour. Icon data comes
 * from the lucide package, so building SVG markup from it is safe.
 */
export function icon(node: IconNode): TemplateResult {
  const inner = iconMarkup(node);
  return html`<svg
    class="icon"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    stroke-width="1.75"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
  >
    ${unsafeSVG(inner)}
  </svg>`;
}

const MOUNT_ICONS: Record<MountType, IconNode> = {
  recessed: Lightbulb,
  pendant: LampCeiling,
  track: Spotlight,
  wall: LampWallDown,
  floor: LampFloor,
  table: LampDesk,
};

/** Icon for a product's mount type, used when there is no thumbnail. */
export const mountIcon = (mount: MountType | undefined): TemplateResult =>
  icon(mount ? MOUNT_ICONS[mount] : Lightbulb);

const WINDOW_ICONS: Record<WindowPreset, IconNode> = {
  window: Grid2x2,
  'tall-window': Columns2,
  skylight: PanelTop,
  door: DoorClosed,
  'glass-door': DoorOpen,
  'garage-door': Warehouse,
};

/** Icon for a stair (ADR 0090): bars rising like steps. */
export const stairIcon = (): TemplateResult => icon(ChartNoAxesColumnIncreasing);

/** Icon for a zone (ADR 0089): the sun for one open to the sky. */
export const zoneIcon = (open: boolean): TemplateResult => icon(open ? Sun : SquareDashed);

/** Icon for an interior wall (ADR 0083). */
export const wallIcon = (): TemplateResult => icon(BrickWall);

/** Icon for a window preset. A window in the scene shows `windowIcon(iconPresetFor(window))`. */
export const windowIcon = (preset: WindowPreset): TemplateResult => icon(WINDOW_ICONS[preset]);

/**
 * The preset whose icon stands for a window in the scene: a skylight in the
 * ceiling, a door (solid, or glazed) from the floor (ADR 0087), a window elsewhere.
 */
export const iconPresetFor = (window: RoomWindow): WindowPreset =>
  window.surface === 'ceiling'
    ? 'skylight'
    : isDoor(window)
      ? window.glazing === 'opaque'
        ? 'door'
        : 'glass-door'
      : 'window';
