import {
  LONG_PRESS_MS,
  stairSteps,
  summarizeScene,
  type Catalog,
  type Scene,
} from '@luxstudio/core';
import { localized, msg, str } from '@lit/localize';
import { css, html, LitElement } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import { EMPTY_DISPLAY_CATALOG, luminaireNames, type DisplayCatalog } from './display-catalog';
import { formatNumber } from './format';
import { furnitureIcon } from './furniture-icons';
import { iconPresetFor, mountIcon, stairIcon, wallIcon, windowIcon, zoneIcon } from './icons';
import {
  furnitureNames,
  surfaceLabel,
  wallAxisLabel,
  wallNames,
  windowNames,
  stairNames,
  zoneNames,
} from './labels';
import { sharedStyles } from './styles';

/**
 * Detail of `lxs-select`: a luminaire or piece of furniture chosen in a list;
 * `toggle` for Shift/⌘-click or a long press.
 */
export interface SelectDetail {
  readonly id: string;
  readonly toggle: boolean;
}

/**
 * Scene totals and the lists of luminaires, furniture, windows, walls, zones and stairs. Rows report clicks;
 * the selection itself is owned by the host (ADR 0019).
 *
 * @fires lxs-select - `detail: SelectDetail`
 * @fires lxs-open-catalog - from the empty state's button
 */
@customElement('lxs-scene-panel')
@localized()
export class LxsScenePanel extends LitElement {
  static override styles = [
    sharedStyles,
    css`
      :host {
        display: flex;
        flex-direction: column;
        min-height: 0;
      }
      .stats {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: var(--lxs-sp-2);
        padding: var(--lxs-sp-3);
      }
      .stat {
        padding: var(--lxs-sp-2) var(--lxs-sp-3);
        border: 1px solid var(--lxs-line);
        border-radius: var(--lxs-r-md);
        background: var(--lxs-surface-2);
      }
      .stat-label {
        color: var(--lxs-text-faint);
        font-size: var(--lxs-fs-xs);
      }
      .stat-value {
        font: var(--lxs-fs-lg) var(--lxs-font-mono);
      }
      .stat-value small {
        margin-left: 2px;
        color: var(--lxs-text-muted);
        font-size: var(--lxs-fs-xs);
      }
      .list {
        flex: 1;
        overflow-y: auto;
        padding: 0 var(--lxs-sp-2) var(--lxs-sp-3);
      }
      .row {
        display: flex;
        align-items: center;
        gap: var(--lxs-sp-2);
        width: 100%;
        min-height: var(--lxs-control-h);
        padding: 0 var(--lxs-sp-2) 0 var(--lxs-sp-3);
        border: 0;
        border-radius: var(--lxs-r-sm);
        background: transparent;
        color: var(--lxs-text-muted);
        text-align: left;
        cursor: pointer;
      }
      .row:hover {
        background: var(--lxs-surface-2);
        color: var(--lxs-text);
      }
      .row[aria-selected='true'] {
        background: var(--lxs-accent-soft);
        color: var(--lxs-accent);
      }
      .row-name {
        flex: 1;
        overflow: hidden;
        white-space: nowrap;
        text-overflow: ellipsis;
      }
      .row-meta {
        color: var(--lxs-text-faint);
        font: var(--lxs-fs-xs) var(--lxs-font-mono);
      }
      .row {
        /* Long press is a gesture here: no text selection or callout menu. */
        user-select: none;
        -webkit-user-select: none;
        -webkit-touch-callout: none;
      }
      .off .row-name {
        opacity: 0.45;
      }
    `,
  ];

  @property({ attribute: false }) scene: Scene | undefined;
  @property({ attribute: false }) products: Catalog | undefined;
  @property({ attribute: false }) display: DisplayCatalog = EMPTY_DISPLAY_CATALOG;
  @property({ attribute: false }) selection: readonly string[] = [];

  override render() {
    const scene = this.scene;
    const count = scene?.luminaires.length ?? 0;
    const pieces = scene?.furniture.length ?? 0;
    const windows = scene?.windows.length ?? 0;
    const walls = scene?.walls.length ?? 0;
    const zones = scene?.zones.length ?? 0;
    const stairs = scene?.stairs.length ?? 0;
    const others = pieces + windows + walls + zones + stairs;
    return html`
      <div class="panel-header" part="header">
        <h2>${msg('Scene')}</h2>
        <span class="meta">${msg(str`${count} luminaires`)}</span>
      </div>
      ${scene && this.products ? this.#stats(scene, this.products) : ''}
      <div class="list">
        ${
          scene && count + others > 0
            ? html`${count > 0 ? this.#luminaireRows(scene, others > 0) : ''}
              ${pieces > 0 ? this.#furnitureRows(scene) : ''}
              ${windows > 0 ? this.#windowRows(scene) : ''}
              ${walls > 0 ? this.#wallRows(scene) : ''} ${zones > 0 ? this.#zoneRows(scene) : ''}
              ${stairs > 0 ? this.#stairRows(scene) : ''}`
            : this.#empty()
        }
      </div>
    `;
  }

  #stats(scene: Scene, products: Catalog) {
    const { fixtures, power, flux, powerDensity } = summarizeScene(scene, products);
    const stat = (label: string, value: string, unit: string) =>
      html`<div class="stat">
        <div class="stat-label">${label}</div>
        <div class="stat-value">${value}<small>${unit}</small></div>
      </div>`;
    return html`<div class="stats">
      ${stat(msg('Fixtures'), formatNumber(fixtures), '')}
      ${stat(msg('Power'), formatNumber(power, 1), 'W')}
      ${stat(msg('Flux'), formatNumber(flux), 'lm')}
      ${stat(msg('Density'), formatNumber(powerDensity, 1), 'W/m²')}
    </div>`;
  }

  /** The luminaires, headed when another list follows. */
  #luminaireRows(scene: Scene, headed: boolean) {
    const names = luminaireNames(scene, this.display);
    return html`${headed ? html`<div class="group-label" aria-hidden="true">${msg('Luminaires')}</div>` : ''}
      <div role="listbox" aria-multiselectable="true" aria-label=${msg('Luminaires')}>
        ${scene.luminaires.map((luminaire) => {
          const product = this.products?.get(luminaire.productId);
          return this.#row(
            luminaire.id,
            mountIcon(product?.mount),
            names.get(luminaire.id),
            luminaire.on ? `${formatNumber(luminaire.dimming * 100)}%` : msg('off'),
            luminaire.on ? '' : 'off',
          );
        })}
      </div>`;
  }

  #furnitureRows(scene: Scene) {
    const names = furnitureNames(scene);
    return html`<div class="group-label" aria-hidden="true">${msg('Furniture')}</div>
      <div role="listbox" aria-multiselectable="true" aria-label=${msg('Furniture')}>
        ${scene.furniture.map((piece) =>
          this.#row(piece.id, furnitureIcon(piece.kind), names.get(piece.id), '', ''),
        )}
      </div>`;
  }

  /** The windows, each with its wall; a skylight's name already says where it is. */
  #windowRows(scene: Scene) {
    const names = windowNames(scene);
    return html`<div class="group-label" aria-hidden="true">${msg('Windows')}</div>
      <div role="listbox" aria-multiselectable="true" aria-label=${msg('Windows')}>
        ${scene.windows.map((window) =>
          this.#row(
            window.id,
            windowIcon(iconPresetFor(window)),
            names.get(window.id),
            window.surface === 'ceiling' ? '' : surfaceLabel(window.surface),
            '',
          ),
        )}
      </div>`;
  }

  /** The interior walls, each with the way it runs. */
  #wallRows(scene: Scene) {
    const names = wallNames(scene);
    return html`<div class="group-label" aria-hidden="true">${msg('Walls')}</div>
      <div role="listbox" aria-multiselectable="true" aria-label=${msg('Walls')}>
        ${scene.walls.map((wall) =>
          this.#row(wall.id, wallIcon(), names.get(wall.id), wallAxisLabel(wall.axis), ''),
        )}
      </div>`;
  }

  /** The zones (ADR 0089), each with its size, or that it's open to the sky. */
  #zoneRows(scene: Scene) {
    const names = zoneNames(scene);
    return html`<div class="group-label" aria-hidden="true">${msg('Zones')}</div>
      <div role="listbox" aria-multiselectable="true" aria-label=${msg('Zones')}>
        ${scene.zones.map((zone) => {
          const size = `${formatNumber(zone.width, 2)} × ${formatNumber(zone.depth, 2)} m`;
          return this.#row(zone.id, zoneIcon(zone.open), names.get(zone.id), size, '');
        })}
      </div>`;
  }

  /** The stairs (ADR 0090), each with its steps. */
  #stairRows(scene: Scene) {
    const names = stairNames(scene);
    return html`<div class="group-label" aria-hidden="true">${msg('Stairs')}</div>
      <div role="listbox" aria-multiselectable="true" aria-label=${msg('Stairs')}>
        ${scene.stairs.map((stair) =>
          this.#row(
            stair.id,
            stairIcon(),
            names.get(stair.id),
            msg(str`${stairSteps(stair)} steps`),
            '',
          ),
        )}
      </div>`;
  }

  #row(id: string, rowIcon: unknown, name: string | undefined, meta: string, state: string) {
    return html`<button
      class="row ${state}"
      type="button"
      role="option"
      aria-selected=${this.selection.includes(id)}
      @pointerdown=${(event: PointerEvent) => this.#startLongPress(event, id)}
      @pointerup=${this.#cancelLongPress}
      @pointercancel=${this.#cancelLongPress}
      @pointerleave=${this.#cancelLongPress}
      @click=${(event: MouseEvent) => {
        // The long press already toggled this row; ignore the click that follows it.
        if (this.#longPressed) this.#longPressed = false;
        else this.#select(id, event.shiftKey || event.metaKey || event.ctrlKey);
      }}
    >
      ${rowIcon}
      <span class="row-name">${name}</span>
      <span class="row-meta">${meta}</span>
    </button>`;
  }

  #empty() {
    return html`<div class="empty">
      <p>
        ${msg('Nothing here yet. Add luminaires, furniture, walls or windows from the catalog.')}
      </p>
      <button
        class="btn"
        type="button"
        @click=${() =>
          this.dispatchEvent(
            new CustomEvent('lxs-open-catalog', { bubbles: true, composed: true }),
          )}
      >
        ${msg('Open catalog')}
      </button>
    </div>`;
  }

  #longPressTimer: number | undefined;
  #longPressed = false;

  /** Touch and pen: holding a row for LONG_PRESS_MS toggles it, like Shift-click. */
  #startLongPress(event: PointerEvent, id: string): void {
    this.#cancelLongPress();
    this.#longPressed = false;
    if (event.pointerType === 'mouse') return;
    this.#longPressTimer = window.setTimeout(() => {
      this.#longPressed = true;
      this.#select(id, true);
    }, LONG_PRESS_MS);
  }

  #cancelLongPress = (): void => {
    window.clearTimeout(this.#longPressTimer);
    this.#longPressTimer = undefined;
  };

  #select(id: string, toggle: boolean): void {
    this.dispatchEvent(
      new CustomEvent<SelectDetail>('lxs-select', {
        detail: { id, toggle },
        bubbles: true,
        composed: true,
      }),
    );
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'lxs-scene-panel': LxsScenePanel;
  }
  interface HTMLElementEventMap {
    'lxs-select': CustomEvent<SelectDetail>;
    'lxs-open-catalog': CustomEvent<undefined>;
  }
}
