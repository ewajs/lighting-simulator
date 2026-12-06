import {
  MIN_STAIR_HEIGHT_M,
  MIN_STAIR_LENGTH_M,
  MIN_STAIR_WIDTH_M,
  STAIR_DIRECTIONS,
  stairFinish,
  stairSteps,
  type Scene,
  type Simulator,
  type Stair,
  type StairDirection,
  type StairUpdate,
} from '@luxstudio/core';
import { localized, msg, str } from '@lit/localize';
import { css, html, LitElement } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import { Copy, Layers, Trash } from 'lucide';
import { EMPTY_DISPLAY_CATALOG, type DisplayCatalog } from './display-catalog';
import type { FieldChange } from './field-change';
import { formatNumber } from './format';
import { icon, stairIcon } from './icons';
import { stairNames } from './labels';
import type { SetSelectionDetail } from './lxs-luminaire-inspector';
import './lxs-number-field';
import './lxs-surface-editor';
import type { SurfaceChangeDetail } from './lxs-surface-editor';
import { chipStyles, inspectorStyles, sharedStyles } from './styles';

/** Step of the size and position fields, in m. */
const LENGTH_STEP = 0.05;

/** Which way a stair rises, as the inspector names it. */
const directionLabel = (direction: StairDirection): string =>
  ({
    'x+': msg('Up to the right'),
    'x-': msg('Up to the left'),
    'z-': msg('Up to the back'),
    'z+': msg('Up to the front'),
  })[direction];

/**
 * Edits the selected stairs (ADR 0090): which way one rises, its width, run
 * and rise, with the steps they make, its place and its finish; duplicate
 * and delete for several. Edits go straight to the Simulator, which keeps
 * each stair inside the room; after duplicating, it asks the host to select
 * the copies.
 *
 * @fires lxs-set-selection - `detail: SetSelectionDetail`
 */
@customElement('lxs-stair-inspector')
@localized()
export class LxsStairInspector extends LitElement {
  static override styles = [
    sharedStyles,
    inspectorStyles,
    chipStyles,
    css`
      .note {
        margin: var(--lxs-sp-2) 0 0;
        color: var(--lxs-text-faint);
        font-size: var(--lxs-fs-sm);
      }
      .left {
        justify-self: start;
      }
    `,
  ];

  @property({ attribute: false }) simulator: Simulator | undefined;
  @property({ attribute: false }) scene: Scene | undefined;
  @property({ attribute: false }) selection: readonly string[] = [];
  /** The host's display data; its floor materials are offered. */
  @property({ attribute: false }) display: DisplayCatalog = EMPTY_DISPLAY_CATALOG;

  override render() {
    const selected = this.scene?.stairs.filter((s) => this.selection.includes(s.id)) ?? [];
    const [first] = selected;
    if (!first) return '';
    return selected.length === 1 ? this.#single(first) : this.#many(selected);
  }

  #single(stair: Stair) {
    const { room } = this.scene!;
    const update = (patch: StairUpdate, mergeKey?: string) =>
      this.simulator?.updateStair(stair.id, patch, { mergeKey });
    const length = (
      label: string,
      value: number,
      [min, max]: readonly [number, number],
      set: (v: number) => StairUpdate,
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
      length(key.toUpperCase(), stair.position[key], [-extent / 2, extent / 2], (value) => ({
        position: { ...stair.position, [key]: value },
      }));
    const steps = stairSteps(stair);
    const riser = formatNumber((stair.height / steps) * 100, 1);
    const tread = formatNumber((stair.length / steps) * 100, 1);
    const extent = Math.max(room.width, room.depth);
    const materials = (this.display.materials ?? []).filter((m) => m.surfaces.includes('floor'));
    return html`
      <div class="entity">
        <span class="thumb">${stairIcon()}</span>
        <div>
          <div class="title">${stairNames(this.scene!).get(stair.id)}</div>
          <div class="sub">${directionLabel(stair.direction)}</div>
        </div>
      </div>
      ${this.#actions([stair])}
      <section>
        <h3>${msg('Size')}</h3>
        <div class="grid-3">
          ${length(msg('Width'), stair.width, [MIN_STAIR_WIDTH_M, extent], (v) => ({ width: v }))}
          ${length(msg('Run'), stair.length, [MIN_STAIR_LENGTH_M, extent], (v) => ({ length: v }))}
          ${length(msg('Height'), stair.height, [MIN_STAIR_HEIGHT_M, room.height], (v) => ({
            height: v,
          }))}
        </div>
        <p class="note">${msg(str`${steps} steps: ${riser} cm high, ${tread} cm deep`)}</p>
      </section>
      <section>
        <h3>${msg('Position')}</h3>
        <div class="chips" role="radiogroup" aria-label=${msg('Rises')}>
          ${STAIR_DIRECTIONS.map(
            (direction) =>
              html`<button
                class="chip"
                type="button"
                role="radio"
                aria-checked=${stair.direction === direction}
                @click=${() => update({ direction })}
              >
                ${directionLabel(direction)}
              </button>`,
          )}
        </div>
        <div class="grid-3">${at('x', room.width)} ${at('z', room.depth)}</div>
      </section>
      <section>
        <h3>${msg('Finish')}</h3>
        <lxs-surface-editor
          label=${msg('Finish')}
          .surface=${stairFinish(stair)}
          .materials=${materials}
          @lxs-surface-change=${({ detail }: CustomEvent<SurfaceChangeDetail>) =>
            update({ finish: { ...stairFinish(stair), ...detail.patch } }, detail.mergeKey)}
        ></lxs-surface-editor>
        ${
          stair.finish
            ? html`<button class="btn left" type="button" @click=${() => update({ finish: null })}>
                ${msg('Back to the default')}
              </button>`
            : ''
        }
      </section>
    `;
  }

  #many(selected: readonly Stair[]) {
    return html`
      <div class="entity">
        <span class="thumb">${icon(Layers)}</span>
        <div>
          <div class="title">${msg(str`${selected.length} stairs selected`)}</div>
        </div>
      </div>
      ${this.#actions(selected)}
    `;
  }

  /** Duplicate and delete for the given stairs; each is one undo step. */
  #actions(stairs: readonly Stair[]) {
    const ids = stairs.map((stair) => stair.id);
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
    'lxs-stair-inspector': LxsStairInspector;
  }
}
