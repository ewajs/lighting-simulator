import {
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
  type Door,
  type Room,
  type Simulator,
  type Wall,
  type WallWindow,
} from '@luxstudio/core';
import { localized, msg, str } from '@lit/localize';
import { css, html, LitElement } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import { Plus, Trash } from 'lucide';
import type { FieldChange } from './field-change';
import { icon } from './icons';
import { glazingLabel } from './labels';
import './lxs-number-field';
import { chipStyles, inspectorStyles, sharedStyles } from './styles';

/** Step of the fields, in m. */
const LENGTH_STEP = 0.05;

/**
 * An interior wall's openings, in the wall inspector: its doorways (ADR
 * 0085) and windows (ADR 0088). Each is placed by the distance from the
 * wall's start (its left or back end) to its near side, as a plan measures
 * it, and sized; a window also has its sill and glass. Edits go straight to
 * the Simulator, which keeps each opening inside its wall.
 */
@customElement('lxs-wall-openings')
@localized()
export class LxsWallOpenings extends LitElement {
  static override styles = [
    sharedStyles,
    inspectorStyles,
    chipStyles,
    css`
      .opening-head {
        display: flex;
        align-items: center;
        justify-content: space-between;
      }
      .opening + .opening {
        margin-top: var(--lxs-sp-2);
      }
      .left {
        justify-self: start;
      }
    `,
  ];

  @property({ attribute: false }) simulator: Simulator | undefined;
  @property({ attribute: false }) room: Room | undefined;
  @property({ attribute: false }) wall: Wall | undefined;

  override render() {
    if (!this.wall || !this.room) return '';
    return html`${this.#doors(this.wall, this.room)} ${this.#windows(this.wall, this.room)}`;
  }

  #doors(wall: Wall, room: Room) {
    const set = (doors: readonly Door[], mergeKey?: string) =>
      this.simulator?.updateWall(wall.id, { doors }, { mergeKey });
    const change = (k: number, patch: Partial<Door>, mergeKey: string) =>
      set(
        wall.doors.map((door, j) => (j === k ? { ...door, ...patch } : door)),
        mergeKey,
      );
    return html`<section>
      <h3>${msg('Doors')}</h3>
      ${wall.doors.map((door, k) =>
        this.#opening(
          'door',
          msg(str`Door ${k + 1}`),
          () => set(wall.doors.filter((_, j) => j !== k)),
          html`<div class="grid-3">
            ${this.#placeAndWidth(wall, door, MIN_DOOR_WIDTH_M, (patch, key) =>
              change(k, patch, key),
            )}
            ${field(msg('Height'), door.height, [MIN_DOOR_HEIGHT_M, room.height], (v, key) =>
              change(k, { height: v }, key),
            )}
          </div>`,
        ),
      )}
      <button
        class="btn left"
        type="button"
        @click=${() =>
          set([
            ...wall.doors,
            { offset: freeOffset(wall), width: DOOR_WIDTH_M, height: DOOR_HEIGHT_M },
          ])}
      >
        ${icon(Plus)} ${msg('Add door')}
      </button>
    </section>`;
  }

  #windows(wall: Wall, room: Room) {
    const set = (windows: readonly WallWindow[], mergeKey?: string) =>
      this.simulator?.updateWall(wall.id, { windows }, { mergeKey });
    const change = (k: number, patch: Partial<WallWindow>, mergeKey?: string) =>
      set(
        wall.windows.map((window, j) => (j === k ? { ...window, ...patch } : window)),
        mergeKey,
      );
    return html`<section>
      <h3>${msg('Windows')}</h3>
      ${wall.windows.map((window, k) => {
        const name = msg(str`Window ${k + 1}`);
        return this.#opening(
          'window',
          name,
          () => set(wall.windows.filter((_, j) => j !== k)),
          html`<div class="grid-3">
              ${this.#placeAndWidth(wall, window, MIN_WALL_WINDOW_SIDE_M, (patch, key) =>
                change(k, patch, key),
              )}
              ${field(msg('Sill'), window.sill, [0, room.height], (v, key) =>
                change(k, { sill: v }, key),
              )}
              ${field(
                msg('Height'),
                window.height,
                [MIN_WALL_WINDOW_SIDE_M, room.height],
                (v, key) => change(k, { height: v }, key),
              )}
            </div>
            <div class="chips" role="radiogroup" aria-label=${msg(str`Glass of ${name}`)}>
              ${WALL_WINDOW_GLAZINGS.map(
                (glazing) =>
                  html`<button
                    class="chip"
                    type="button"
                    role="radio"
                    aria-checked=${window.glazing === glazing}
                    @click=${() => change(k, { glazing })}
                  >
                    ${glazingLabel(glazing)}
                  </button>`,
              )}
            </div>`,
        );
      })}
      <button
        class="btn left"
        type="button"
        @click=${() =>
          set([
            ...wall.windows,
            {
              offset: freeOffset(wall),
              width: WALL_WINDOW_WIDTH_M,
              sill: WALL_WINDOW_SILL_M,
              height: WALL_WINDOW_HEIGHT_M,
              glazing: 'clear',
            },
          ])}
      >
        ${icon(Plus)} ${msg('Add window')}
      </button>
    </section>`;
  }

  /** One opening: its name and remove button over its fields. */
  #opening(kind: 'door' | 'window', name: string, remove: () => void, fields: unknown) {
    return html`<div class="opening ${kind} part">
      <div class="opening-head">
        <span class="part-label">${name}</span>
        <button
          class="icon-btn danger"
          type="button"
          aria-label=${msg(str`Remove ${name}`)}
          title=${msg(str`Remove ${name}`)}
          @click=${remove}
        >
          ${icon(Trash)}
        </button>
      </div>
      ${fields}
    </div>`;
  }

  /** Where an opening starts from the wall's start, and its width, which grows towards the end. */
  #placeAndWidth(
    wall: Wall,
    opening: { readonly offset: number; readonly width: number },
    minWidth: number,
    change: (patch: { offset: number; width?: number }, mergeKey: string) => void,
  ) {
    const half = wall.length / 2;
    return html`${field(
      msg('From the start'),
      opening.offset + half - opening.width / 2,
      [0, wall.length],
      (v, key) => change({ offset: v - half + opening.width / 2 }, key),
    )}
    ${field(msg('Width'), opening.width, [minWidth, wall.length], (v, key) =>
      // Wider towards the end, as a plan measures it from the start.
      change({ width: v, offset: opening.offset + (v - opening.width) / 2 }, key),
    )}`;
  }
}

/** A length field in m, reporting each change with its gesture's merge key. */
function field(
  label: string,
  value: number,
  [min, max]: readonly [number, number],
  set: (v: number, mergeKey: string) => void,
) {
  return html`<lxs-number-field
    label=${label}
    unit="m"
    .value=${value}
    .step=${LENGTH_STEP}
    .min=${min}
    .max=${max}
    @lxs-change=${({ detail }: CustomEvent<FieldChange>) => set(detail.value, detail.mergeKey)}
  ></lxs-number-field>`;
}

declare global {
  interface HTMLElementTagNameMap {
    'lxs-wall-openings': LxsWallOpenings;
  }
}
