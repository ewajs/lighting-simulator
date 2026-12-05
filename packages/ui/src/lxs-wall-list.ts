import { WALL_THICKNESS_M, type WallAxis } from '@luxstudio/core';
import { localized, msg, str } from '@lit/localize';
import { html, LitElement } from 'lit';
import { customElement } from 'lit/decorators.js';
import { Plus } from 'lucide';
import { formatNumber } from './format';
import { icon, wallIcon } from './icons';
import { cardListStyles, sharedStyles } from './styles';

/** dataTransfer type carrying a wall's axis while a wall card is dragged. */
export const WALL_DRAG_TYPE = 'application/x-lxs-wall';

/** The two ways a new wall can run, in the order the list shows them. */
const AXES: readonly WallAxis[] = ['x', 'z'];

/**
 * Interior walls (ADR 0083): one running side to side, one back to front,
 * each across the whole room. Clicking one (or pressing Enter on it) asks to
 * add it through the room's centre; cards can also be dragged into the room,
 * to where the wall should go through.
 *
 * @fires lxs-add-wall - `detail: { axis }`
 */
@customElement('lxs-wall-list')
@localized()
export class LxsWallList extends LitElement {
  static override styles = [sharedStyles, cardListStyles];

  override render() {
    return html`<div class="group-label">${msg('Walls')}</div>
      ${AXES.map((axis) => this.#card(axis))}`;
  }

  #card(axis: WallAxis) {
    const thickness = formatNumber(WALL_THICKNESS_M * 100);
    return html`<button
      class="card"
      type="button"
      draggable="true"
      title=${msg('Click to add, or drag into the room')}
      @click=${() => this.#add(axis)}
      @dragstart=${(event: DragEvent) => {
        event.dataTransfer?.setData(WALL_DRAG_TYPE, axis);
        if (event.dataTransfer) event.dataTransfer.effectAllowed = 'copy';
      }}
    >
      <span class="thumb">${wallIcon()}</span>
      <span style="min-width: 0">
        <div class="name">
          ${axis === 'x' ? msg('Wall side to side') : msg('Wall back to front')}
        </div>
        <div class="spec">${msg(str`Floor to ceiling · ${thickness} cm`)}</div>
      </span>
      <span class="add">${icon(Plus)}</span>
    </button>`;
  }

  #add(axis: WallAxis): void {
    this.dispatchEvent(
      new CustomEvent('lxs-add-wall', { detail: { axis }, bubbles: true, composed: true }),
    );
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'lxs-wall-list': LxsWallList;
  }
  interface HTMLElementEventMap {
    'lxs-add-wall': CustomEvent<{ axis: WallAxis }>;
  }
}
