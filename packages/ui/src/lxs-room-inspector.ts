import {
  ROOM_WALLS,
  roomWallSurface,
  type RoomWall,
  type Scene,
  type Simulator,
  type SurfaceName,
} from '@luxstudio/core';
import { localized, msg, str } from '@lit/localize';
import { css, html, LitElement } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { Box } from 'lucide';
import {
  EMPTY_DISPLAY_CATALOG,
  type DisplayCatalog,
  type SurfaceMaterial,
} from './display-catalog';
import type { FieldChange } from './field-change';
import { formatNumber } from './format';
import { icon } from './icons';
import './lxs-daylight-inspector';
import './lxs-number-field';
import { surfaceLabel } from './labels';
import './lxs-surface-editor';
import type { SurfaceChangeDetail } from './lxs-surface-editor';
import { chipStyles, sharedStyles, inspectorStyles } from './styles';

/** Room dimensions, in m, offered by the fields. */
const ROOM_SIZE_RANGE = { min: 1, max: 30 };

/**
 * Edits the room: dimensions and surface finishes, a colour or one of the
 * host's materials (ADR 0050), each wall on its own if wanted (ADR 0086), and
 * the daylight outside it (ADR 0079).
 */
@customElement('lxs-room-inspector')
@localized()
export class LxsRoomInspector extends LitElement {
  static override styles = [
    sharedStyles,
    inspectorStyles,
    chipStyles,
    css`
      .reset {
        justify-self: start;
      }
    `,
  ];

  /** Used to apply edits. */
  @property({ attribute: false }) simulator: Simulator | undefined;
  /** What to show; the host passes each new scene so the view updates. */
  @property({ attribute: false }) scene: Scene | undefined;
  /** The host's display data; its `materials` are offered for the surfaces they suit. */
  @property({ attribute: false }) display: DisplayCatalog = EMPTY_DISPLAY_CATALOG;

  /** Which of the walls the Walls section edits: all of them, or one finished on its own (ADR 0086). */
  @state() private wallChoice: 'walls' | RoomWall = 'walls';

  override render() {
    if (!this.scene) return '';
    const { width, depth, height } = this.scene.room;
    const area = formatNumber(width * depth, 1);
    const volume = formatNumber(width * depth * height, 1);
    return html`
      <div class="entity">
        <span class="thumb">${icon(Box)}</span>
        <div>
          <div class="title">${msg('Rectangular room')}</div>
          <div class="sub">${msg(str`Area ${area} m² · Volume ${volume} m³`)}</div>
        </div>
      </div>
      <section>
        <h3>${msg('Dimensions')}</h3>
        <div class="grid-3">
          ${this.#size('width', msg('Width'), width)} ${this.#size('depth', msg('Depth'), depth)}
          ${this.#size('height', msg('Height'), height)}
        </div>
      </section>
      ${this.#surface('floor', msg('Floor'))} ${this.#walls()}
      ${this.#surface('ceiling', msg('Ceiling'))}
      <lxs-daylight-inspector
        .simulator=${this.simulator}
        .scene=${this.scene}
      ></lxs-daylight-inspector>
      <p class="hint">
        ${msg('Select a luminaire or a piece of furniture in the viewport or the Scene list to edit it.')}
      </p>
    `;
  }

  #size(key: 'width' | 'depth' | 'height', label: string, value: number) {
    return html`<lxs-number-field
      label=${label}
      unit="m"
      .value=${value}
      .min=${ROOM_SIZE_RANGE.min}
      .max=${ROOM_SIZE_RANGE.max}
      @lxs-change=${({ detail }: CustomEvent<FieldChange>) =>
        this.simulator?.setRoomSize({ [key]: detail.value }, { mergeKey: detail.mergeKey })}
    ></lxs-number-field>`;
  }

  /** The materials the host offers for a surface. */
  #materialsFor(name: SurfaceName): readonly SurfaceMaterial[] {
    return (this.display.materials ?? []).filter((m) => m.surfaces.includes(name));
  }

  #surface(name: 'floor' | 'ceiling', label: string) {
    return html`<section>
      <h3>${label}</h3>
      <lxs-surface-editor
        label=${label}
        .surface=${this.scene!.room.surfaces[name]}
        .materials=${this.#materialsFor(name)}
        @lxs-surface-change=${({ detail }: CustomEvent<SurfaceChangeDetail>) =>
          this.simulator?.setSurface(name, detail.patch, { mergeKey: detail.mergeKey })}
      ></lxs-surface-editor>
    </section>`;
  }

  /**
   * The walls: all of them, or one picked to be finished on its own, e.g. an
   * accent wall (ADR 0086), which can be set back to match the rest.
   */
  #walls() {
    const { room } = this.scene!;
    const choice = this.wallChoice;
    const label = choice === 'walls' ? msg('Walls') : surfaceLabel(choice);
    const own = choice !== 'walls' && room.wallFinishes?.[choice] !== undefined;
    const choices: ('walls' | RoomWall)[] = ['walls', ...ROOM_WALLS];
    return html`<section>
      <h3>${msg('Walls')}</h3>
      <div class="chips" role="radiogroup" aria-label=${msg('Which walls')}>
        ${choices.map(
          (option) =>
            html`<button
              class="chip"
              type="button"
              role="radio"
              aria-checked=${choice === option}
              @click=${() => (this.wallChoice = option)}
            >
              ${option === 'walls' ? msg('All', { id: 'all-walls' }) : surfaceLabel(option)}${
                option !== 'walls' && room.wallFinishes?.[option] ? ' •' : ''
              }
            </button>`,
        )}
      </div>
      <lxs-surface-editor
        label=${label}
        .surface=${choice === 'walls' ? room.surfaces.walls : roomWallSurface(room, choice)}
        .materials=${this.#materialsFor('walls')}
        @lxs-surface-change=${({ detail }: CustomEvent<SurfaceChangeDetail>) => {
          const options = { mergeKey: detail.mergeKey };
          if (choice === 'walls') this.simulator?.setSurface('walls', detail.patch, options);
          else this.simulator?.setRoomWallFinish(choice, detail.patch, options);
        }}
      ></lxs-surface-editor>
      ${
        own
          ? html`<button
              class="btn reset"
              type="button"
              @click=${() => this.simulator?.setRoomWallFinish(choice, null)}
            >
              ${msg('Like the other walls')}
            </button>`
          : ''
      }
    </section>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'lxs-room-inspector': LxsRoomInspector;
  }
}
