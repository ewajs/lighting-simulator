import { colorReflectance, type Surface } from '@luxstudio/core';
import { localized, msg, str } from '@lit/localize';
import { css, html, LitElement } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import type { SurfaceMaterial } from './display-catalog';
import { newMergeKey, type FieldChange } from './field-change';
import { formatNumber } from './format';
import './lxs-slider-field';
import { sharedStyles } from './styles';
import { surfacePresets } from './surface-presets';

/** Highest reflectance offered; core rejects ρ ≥ 1 (SPEC §6). */
const MAX_REFLECTANCE = 0.95;

/** Detail of `lxs-surface-change`: what to change, and the edit's merge key while a gesture lasts. */
export interface SurfaceChangeDetail {
  readonly patch: Partial<Surface>;
  readonly mergeKey?: string;
}

/**
 * Edits how a surface is finished: a material (paint, or one of the host's
 * textures, ADR 0050), a colour for it, and its reflectance, which follows
 * the colour (ADR 0092). The room's
 * floor, walls and ceiling use it, and each wall finished on its own
 * (ADR 0086). Pure UI: it reports each change for the host to apply.
 *
 * @fires lxs-surface-change - `detail: SurfaceChangeDetail`
 */
@customElement('lxs-surface-editor')
@localized()
export class LxsSurfaceEditor extends LitElement {
  static override styles = [
    sharedStyles,
    css`
      :host {
        display: grid;
        gap: var(--lxs-sp-2);
      }
      .finish {
        display: flex;
        align-items: end;
        gap: var(--lxs-sp-3);
      }
      .finish lxs-slider-field {
        flex: 1;
      }
      .swatch {
        flex: none;
        width: var(--lxs-control-h);
        height: var(--lxs-control-h);
        padding: 0;
        overflow: hidden;
        border: 1px solid var(--lxs-line-strong);
        border-radius: var(--lxs-r-md);
        cursor: pointer;
      }
      .swatch input {
        width: 150%;
        height: 150%;
        margin: -25%;
        border: 0;
        padding: 0;
        cursor: pointer;
      }
      .chips {
        display: flex;
        flex-wrap: wrap;
        gap: var(--lxs-sp-1);
      }
      .chip {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        height: var(--lxs-chip-h);
        padding: 0 var(--lxs-sp-2);
        border: 1px solid var(--lxs-line);
        border-radius: calc(var(--lxs-chip-h) / 2);
        background: transparent;
        color: var(--lxs-text-muted);
        font-size: var(--lxs-fs-xs);
        cursor: pointer;
      }
      .chip:hover {
        color: var(--lxs-text);
        border-color: var(--lxs-line-strong);
      }
      .chip[aria-pressed='true'] {
        border-color: var(--lxs-accent);
        color: var(--lxs-text);
      }
      .dot {
        width: 8px;
        height: 8px;
        border: 1px solid var(--lxs-line-strong);
        border-radius: 50%;
      }
      .chip img {
        width: 14px;
        height: 14px;
        border-radius: 50%;
        object-fit: cover;
      }
      .chips-label {
        color: var(--lxs-text-faint);
        font-size: var(--lxs-fs-xs);
      }
    `,
  ];

  /** The surface as it's finished now. */
  @property({ attribute: false }) surface: Surface | undefined;
  /** The host's materials that suit this surface; without any, colours only. */
  @property({ attribute: false }) materials: readonly SurfaceMaterial[] = [];
  /** The surface's name, for the colour picker's label. */
  @property() label = '';

  /** One merge key per colour-picker session, kept across re-renders. */
  #colorKey: string | undefined;

  override render() {
    const surface = this.surface;
    if (!surface) return '';
    const materials = this.materials;
    const current = materials.find((m) => m.textureId === surface.texture);
    // A textured surface's colour is its tint, or its photo's own.
    const shown = surface.texture
      ? (surface.tint ?? current?.color ?? surface.color)
      : surface.color;
    return html`
      <div class="finish">
        ${this.#colorPicker(shown)}
        <lxs-slider-field
          label=${msg('Reflectance ρ')}
          .value=${surface.reflectance}
          .max=${MAX_REFLECTANCE}
          .format=${(value: number) => `${formatNumber(value * 100)}%`}
          @lxs-change=${({ detail }: CustomEvent<FieldChange>) =>
            this.#change({ reflectance: detail.value }, detail.mergeKey)}
        ></lxs-slider-field>
      </div>
      ${materials.length > 0 ? this.#materials(materials, surface.texture) : ''}
      <span class="chips-label">${msg('Colour')}</span>
      <div class="chips">
        ${surfacePresets().map(
          (preset) =>
            html`<button
              class="chip"
              type="button"
              title="ρ ${formatNumber(preset.reflectance * 100)}%"
              @click=${() => this.#recolor(preset.color, preset.reflectance)}
            >
              <span class="dot" style="background: ${preset.color}"></span>${preset.name}
            </button>`,
        )}
        ${
          surface.tint
            ? html`<button
                class="chip"
                type="button"
                @click=${() =>
                  this.#change({
                    tint: undefined,
                    reflectance: current?.reflectance ?? surface.reflectance,
                  })}
              >
                ${msg('Original colours')}
              </button>`
            : ''
        }
      </div>
    `;
  }

  /**
   * Gives the surface a colour (ADR 0092): a plain one its colour, a textured
   * one its tint. The reflectance follows, unless given.
   */
  #recolor(color: string, reflectance = colorReflectance(color), mergeKey?: string): void {
    const patch = this.surface?.texture ? { tint: color } : { color };
    this.#change({ ...patch, reflectance }, mergeKey);
  }

  /** Paint, then the host's materials; picking one sets its texture and typical reflectance, in its own colours. */
  #materials(materials: readonly SurfaceMaterial[], texture?: string) {
    return html`<span class="chips-label">${msg('Material')}</span>
      <div class="chips">
        <button
          class="chip"
          type="button"
          aria-pressed=${!texture}
          @click=${() => this.#change({ texture: undefined, tint: undefined })}
        >
          <span class="dot" style="background: ${this.surface?.color ?? '#ffffff'}"></span
          >${msg('Paint')}
        </button>
        ${materials.map(
          (material) =>
            html`<button
              class="chip"
              type="button"
              aria-pressed=${material.textureId === texture}
              title="ρ ${formatNumber(material.reflectance * 100)}%"
              @click=${() =>
                this.#change({
                  texture: material.textureId,
                  reflectance: material.reflectance,
                  tint: undefined,
                })}
            >
              ${
                material.thumbnailUrl
                  ? html`<img src=${material.thumbnailUrl} alt="" />`
                  : html`<span class="dot"></span>`
              }${material.name}
            </button>`,
        )}
      </div>`;
  }

  /**
   * The surface's colour, always editable: a plain surface's, or a textured
   * one's tint. Its reflectance follows (ADR 0092).
   */
  #colorPicker(color: string) {
    return html`<span class="swatch">
      <input
        type="color"
        .value=${color}
        aria-label=${msg(str`${this.label} colour`)}
        @input=${(event: Event) => {
          this.#colorKey ??= newMergeKey();
          this.#recolor((event.target as HTMLInputElement).value, undefined, this.#colorKey);
        }}
        @change=${() => (this.#colorKey = undefined)}
      />
    </span>`;
  }

  #change(patch: Partial<Surface>, mergeKey?: string): void {
    this.dispatchEvent(
      new CustomEvent<SurfaceChangeDetail>('lxs-surface-change', {
        detail: { patch, mergeKey },
        bubbles: true,
        composed: true,
      }),
    );
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'lxs-surface-editor': LxsSurfaceEditor;
  }
  interface HTMLElementEventMap {
    'lxs-surface-change': CustomEvent<SurfaceChangeDetail>;
  }
}
