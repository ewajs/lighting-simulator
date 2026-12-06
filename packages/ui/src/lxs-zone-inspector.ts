import {
  fitZone,
  MIN_ZONE_SIDE_M,
  roomWallSurface,
  zoneRoomWalls,
  type Scene,
  type Simulator,
  type Surface,
  type Zone,
  type ZoneUpdate,
} from '@luxstudio/core';
import { localized, msg, str } from '@lit/localize';
import { css, html, LitElement } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { Copy, Layers, Scan, Trash } from 'lucide';
import { EMPTY_DISPLAY_CATALOG, type DisplayCatalog } from './display-catalog';
import type { FieldChange } from './field-change';
import { icon, zoneIcon } from './icons';
import { zoneNames } from './labels';
import type { SetSelectionDetail } from './lxs-luminaire-inspector';
import './lxs-number-field';
import './lxs-surface-editor';
import type { SurfaceChangeDetail } from './lxs-surface-editor';
import { chipStyles, inspectorStyles, sharedStyles } from './styles';

/** Step of the size and position fields, in m. */
const LENGTH_STEP = 0.05;

/** The parts of the room a zone finishes on its own. */
type Part = 'floor' | 'walls';

/**
 * Edits the selected zones (ADR 0089): one's name, size and place, a button
 * that fits it between the walls around its centre, whether it has a ceiling
 * or is open to the sky, and its floor's and the room's walls' finish along
 * it; duplicate and delete for several. Edits go straight to the Simulator;
 * after duplicating, it asks the host to select the copies.
 *
 * @fires lxs-set-selection - `detail: SetSelectionDetail`
 */
@customElement('lxs-zone-inspector')
@localized()
export class LxsZoneInspector extends LitElement {
  static override styles = [
    sharedStyles,
    inspectorStyles,
    chipStyles,
    css`
      .name {
        width: 100%;
        box-sizing: border-box;
        height: var(--lxs-control-h);
        padding: 0 var(--lxs-sp-2);
        background: var(--lxs-surface-2);
        border: 1px solid var(--lxs-line);
        border-radius: var(--lxs-r-md);
        outline: none;
      }
      .name:hover {
        border-color: var(--lxs-line-strong);
      }
      .name:focus {
        border-color: var(--lxs-accent);
      }
      .left {
        justify-self: start;
      }
    `,
  ];

  @property({ attribute: false }) simulator: Simulator | undefined;
  @property({ attribute: false }) scene: Scene | undefined;
  @property({ attribute: false }) selection: readonly string[] = [];
  /** The host's display data; its floor and wall materials are offered. */
  @property({ attribute: false }) display: DisplayCatalog = EMPTY_DISPLAY_CATALOG;
  /** Which part the Finish section edits. */
  @state() private finishPart: Part = 'floor';

  override render() {
    const selected = this.scene?.zones.filter((z) => this.selection.includes(z.id)) ?? [];
    const [first] = selected;
    if (!first) return '';
    return selected.length === 1 ? this.#single(first) : this.#many(selected);
  }

  #single(zone: Zone) {
    const { room } = this.scene!;
    const update = (patch: ZoneUpdate, mergeKey?: string) =>
      this.simulator?.updateZone(zone.id, patch, { mergeKey });
    const length = (
      label: string,
      value: number,
      [min, max]: readonly [number, number],
      set: (v: number) => ZoneUpdate,
    ) =>
      html`<lxs-number-field
        label=${label}
        unit="m"
        .value=${value}
        .step=${LENGTH_STEP}
        .min=${min}
        .max=${max}
        @lxs-change=${({ detail }: CustomEvent<FieldChange>) =>
          update(set(detail.value), detail.mergeKey)}
      ></lxs-number-field>`;
    const at = (key: 'x' | 'z', extent: number) =>
      length(key.toUpperCase(), zone.position[key], [-extent / 2, extent / 2], (value) => ({
        position: { ...zone.position, [key]: value },
      }));
    return html`
      <div class="entity">
        <span class="thumb">${zoneIcon(zone.open)}</span>
        <div>
          <div class="title">${zoneNames(this.scene!).get(zone.id)}</div>
          <div class="sub">${zone.open ? msg('Open to the sky') : msg('Under the ceiling')}</div>
        </div>
      </div>
      ${this.#actions([zone])}
      <section>
        <h3>${msg('Name')}</h3>
        <input
          class="name"
          aria-label=${msg('Name')}
          placeholder=${zoneNames(this.scene!).get(zone.id) ?? ''}
          .value=${zone.name}
          @change=${(event: Event) => update({ name: (event.target as HTMLInputElement).value })}
        />
      </section>
      <section>
        <h3>${msg('Size')}</h3>
        <div class="grid-3">
          ${length(msg('Width'), zone.width, [MIN_ZONE_SIDE_M, room.width], (v) => ({ width: v }))}
          ${length(msg('Depth'), zone.depth, [MIN_ZONE_SIDE_M, room.depth], (v) => ({ depth: v }))}
        </div>
      </section>
      <section>
        <h3>${msg('Position')}</h3>
        <div class="grid-3">${at('x', room.width)} ${at('z', room.depth)}</div>
        <button
          class="btn left"
          type="button"
          @click=${() => update(fitZone({ x: zone.position.x, z: zone.position.z }, this.scene!))}
        >
          ${icon(Scan)} ${msg('Fit between the walls')}
        </button>
      </section>
      <section>
        <h3>${msg('Ceiling')}</h3>
        <div class="chips" role="radiogroup" aria-label=${msg('Ceiling')}>
          ${([false, true] as const).map(
            (open) =>
              html`<button
                class="chip"
                type="button"
                role="radio"
                aria-checked=${zone.open === open}
                @click=${() => update({ open })}
              >
                ${open ? msg('Open to the sky') : msg('Under the ceiling')}
              </button>`,
          )}
        </div>
      </section>
      ${this.#finish(zone)}
    `;
  }

  /**
   * How the zone's floor, and the room's walls along it, are finished: as
   * the room's unless set, e.g. tiles in a kitchen, or brick round a patio.
   */
  #finish(zone: Zone) {
    const { room } = this.scene!;
    const walls = zoneRoomWalls(zone, room);
    // Only a zone along the room's walls has walls of its own to finish.
    const part: Part = walls.length > 0 ? this.finishPart : 'floor';
    const labels: Record<Part, string> = { floor: msg('Floor'), walls: msg('Outer walls') };
    const own = zone[part];
    const current: Surface =
      own ?? (part === 'floor' ? room.surfaces.floor : roomWallSurface(room, walls[0]!));
    const surfaceName = part === 'floor' ? 'floor' : 'walls';
    const materials = (this.display.materials ?? []).filter((m) =>
      m.surfaces.includes(surfaceName),
    );
    return html`<section>
      <h3>${msg('Finish')}</h3>
      ${
        walls.length > 0
          ? html`<div class="chips" role="radiogroup" aria-label=${msg('Which part')}>
              ${(['floor', 'walls'] as const).map(
                (option) =>
                  html`<button
                    class="chip"
                    type="button"
                    role="radio"
                    aria-checked=${part === option}
                    @click=${() => (this.finishPart = option)}
                  >
                    ${labels[option]}${zone[option] ? ' •' : ''}
                  </button>`,
              )}
            </div>`
          : ''
      }
      <lxs-surface-editor
        label=${labels[part]}
        .surface=${current}
        .materials=${materials}
        @lxs-surface-change=${({ detail }: CustomEvent<SurfaceChangeDetail>) =>
          this.simulator?.updateZone(
            zone.id,
            { [part]: { ...current, ...detail.patch } },
            { mergeKey: detail.mergeKey },
          )}
      ></lxs-surface-editor>
      ${
        own
          ? html`<button
              class="btn left"
              type="button"
              @click=${() => this.simulator?.updateZone(zone.id, { [part]: null })}
            >
              ${msg('Like the rest of the room')}
            </button>`
          : ''
      }
    </section>`;
  }

  #many(selected: readonly Zone[]) {
    return html`
      <div class="entity">
        <span class="thumb">${icon(Layers)}</span>
        <div>
          <div class="title">${msg(str`${selected.length} zones selected`)}</div>
        </div>
      </div>
      ${this.#actions(selected)}
    `;
  }

  /** Duplicate and delete for the given zones; each is one undo step. */
  #actions(zones: readonly Zone[]) {
    const ids = zones.map((zone) => zone.id);
    const button = (label: string, content: unknown, onClick: () => void, danger = false) =>
      html`<button
        class="icon-btn ${danger ? 'danger' : ''}"
        type="button"
        aria-label=${label}
        title=${label}
        @click=${onClick}
      >
        ${content}
      </button>`;
    return html`<div class="actions">
      ${button(msg('Duplicate'), icon(Copy), () => {
        const copies = this.simulator?.duplicate(ids) ?? [];
        this.dispatchEvent(
          new CustomEvent<SetSelectionDetail>('lxs-set-selection', {
            detail: { ids: copies },
            bubbles: true,
            composed: true,
          }),
        );
      })}
      <span class="spacer"></span>
      ${button(msg('Delete'), icon(Trash), () => this.simulator?.remove(ids), true)}
    </div>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'lxs-zone-inspector': LxsZoneInspector;
  }
}
