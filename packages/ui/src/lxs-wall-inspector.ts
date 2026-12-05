import {
  acrossAxis,
  MAX_WALL_THICKNESS_M,
  MIN_WALL_LENGTH_M,
  MIN_WALL_THICKNESS_M,
  roomExtent,
  wallSides,
  type Scene,
  type Simulator,
  type Wall,
  type WallAxis,
  type WallPatch,
} from '@luxstudio/core';
import { localized, msg, str } from '@lit/localize';
import { html, LitElement } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import { Copy, Layers, Trash } from 'lucide';
import type { FieldChange } from './field-change';
import { icon, wallIcon } from './icons';
import { wallAxisLabel, wallNames } from './labels';
import type { SetSelectionDetail } from './lxs-luminaire-inspector';
import './lxs-number-field';
import { chipStyles, inspectorStyles, sharedStyles } from './styles';

/** Step of the length and position fields, in m. */
const LENGTH_STEP = 0.05;
/** Step of the thickness field, in m: a centimetre. */
const THICKNESS_STEP = 0.01;
/** The two ways a wall can run, in the order the chips show them. */
const AXES: readonly WallAxis[] = ['x', 'z'];

/**
 * Edits the selected interior walls (ADR 0083): which way one runs, its
 * length, thickness and place, and the spaces either side of it (ADR 0084);
 * duplicate and delete for several. Edits go
 * straight to the Simulator, which keeps each wall inside the room; after
 * duplicating, it asks the host to select the copies.
 *
 * @fires lxs-set-selection - `detail: SetSelectionDetail`
 */
@customElement('lxs-wall-inspector')
@localized()
export class LxsWallInspector extends LitElement {
  static override styles = [sharedStyles, inspectorStyles, chipStyles];

  @property({ attribute: false }) simulator: Simulator | undefined;
  @property({ attribute: false }) scene: Scene | undefined;
  @property({ attribute: false }) selection: readonly string[] = [];

  override render() {
    const selected = this.scene?.walls.filter((w) => this.selection.includes(w.id)) ?? [];
    const [first] = selected;
    if (!first) return '';
    return selected.length === 1 ? this.#single(first) : this.#many(selected);
  }

  #single(wall: Wall) {
    const { room } = this.scene!;
    const length = (
      label: string,
      value: number,
      step: number,
      [min, max]: readonly [number, number],
      set: (v: number) => WallPatch,
    ) =>
      html`<lxs-number-field
        label=${label}
        unit="m"
        .value=${value}
        .step=${step}
        .min=${min}
        .max=${max}
        @lxs-change=${({ detail }: CustomEvent<FieldChange>) =>
          this.simulator?.updateWall(wall.id, set(detail.value), { mergeKey: detail.mergeKey })}
      ></lxs-number-field>`;
    const at = (key: 'x' | 'z') => {
      const half = roomExtent(room, key) / 2;
      return length(key.toUpperCase(), wall.position[key], LENGTH_STEP, [-half, half], (value) => ({
        position: { ...wall.position, [key]: value },
      }));
    };
    // Its place across is what sets the spaces either side, so it comes first.
    const across = acrossAxis(wall.axis);

    return html`
      <div class="entity">
        <span class="thumb">${wallIcon()}</span>
        <div>
          <div class="title">${wallNames(this.scene!).get(wall.id)}</div>
          <div class="sub">${wallAxisLabel(wall.axis)}</div>
        </div>
      </div>
      ${this.#actions([wall])}
      <section>
        <h3>${msg('Size')}</h3>
        <div class="grid-3">
          ${length(
            msg('Length'),
            wall.length,
            LENGTH_STEP,
            [MIN_WALL_LENGTH_M, roomExtent(room, wall.axis)],
            (value) => ({ length: value }),
          )}
          ${length(
            msg('Thickness'),
            wall.thickness,
            THICKNESS_STEP,
            [MIN_WALL_THICKNESS_M, MAX_WALL_THICKNESS_M],
            (value) => ({ thickness: value }),
          )}
        </div>
      </section>
      <section>
        <h3>${msg('Position')}</h3>
        <div class="part">
          <span class="part-label" id="part-axis">${msg('Direction')}</span>
          <div class="chips" role="radiogroup" aria-labelledby="part-axis">
            ${AXES.map(
              (axis) =>
                html`<button
                  class="chip"
                  type="button"
                  role="radio"
                  aria-checked=${wall.axis === axis}
                  @click=${() => this.simulator?.updateWall(wall.id, { axis })}
                >
                  ${wallAxisLabel(axis)}
                </button>`,
            )}
          </div>
        </div>
        <div class="grid-3">${at(across)} ${at(wall.axis)}</div>
      </section>
      ${this.#spaces(wall)}
    `;
  }

  /**
   * The spaces either side of the wall, at its middle, to the next wall
   * across (ADR 0084): typing one moves the wall, and the walls joined to it
   * follow, so a room is sized by its measurement.
   */
  #spaces(wall: Wall) {
    const { room, walls } = this.scene!;
    const across = acrossAxis(wall.axis);
    const { before, after } = wallSides(wall, walls, room);
    const half = wall.thickness / 2;
    const extent = roomExtent(room, across);
    const space = (label: string, value: number, place: (v: number) => number) =>
      html`<lxs-number-field
        label=${label}
        unit="m"
        .value=${value}
        .step=${LENGTH_STEP}
        .min=${0}
        .max=${extent}
        @lxs-change=${({ detail }: CustomEvent<FieldChange>) =>
          this.simulator?.updateWall(
            wall.id,
            { position: { ...wall.position, [across]: place(detail.value) } },
            { mergeKey: detail.mergeKey },
          )}
      ></lxs-number-field>`;
    const [beforeLabel, afterLabel] =
      wall.axis === 'x' ? [msg('Behind'), msg('In front')] : [msg('Left'), msg('Right')];
    return html`<section>
      <h3>${msg('Space either side')}</h3>
      <div class="grid-3">
        ${space(beforeLabel, before.face - before.stop, (v) => before.stop + v + half)}
        ${space(afterLabel, after.stop - after.face, (v) => after.stop - v - half)}
      </div>
    </section>`;
  }

  #many(selected: readonly Wall[]) {
    return html`
      <div class="entity">
        <span class="thumb">${icon(Layers)}</span>
        <div>
          <div class="title">${msg(str`${selected.length} walls selected`)}</div>
        </div>
      </div>
      ${this.#actions(selected)}
    `;
  }

  /** Duplicate and delete for the given walls; each is one undo step. */
  #actions(walls: readonly Wall[]) {
    const ids = walls.map((wall) => wall.id);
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
    'lxs-wall-inspector': LxsWallInspector;
  }
}
