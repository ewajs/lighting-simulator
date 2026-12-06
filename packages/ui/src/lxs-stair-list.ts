import { localized, msg } from '@lit/localize';
import { html, LitElement } from 'lit';
import { customElement } from 'lit/decorators.js';
import { Plus } from 'lucide';
import { icon, stairIcon } from './icons';
import { cardListStyles, sharedStyles } from './styles';

/** dataTransfer type marking a stair card being dragged. */
export const STAIR_DRAG_TYPE = 'application/x-lxs-stair';

/**
 * Stairs (ADR 0090): a straight flight up to the ceiling. Clicking the card
 * (or pressing Enter on it) asks to add one at the room's centre; it can
 * also be dragged onto the floor, where it should stand.
 *
 * @fires lxs-add-stair - `detail: {}`
 */
@customElement('lxs-stair-list')
@localized()
export class LxsStairList extends LitElement {
  static override styles = [sharedStyles, cardListStyles];

  override render() {
    return html`<div class="group-label">${msg('Stairs')}</div>
      <button
        class="card"
        type="button"
        draggable="true"
        title=${msg('Click to add, or drag into the room')}
        @click=${() =>
          this.dispatchEvent(
            new CustomEvent('lxs-add-stair', { detail: {}, bubbles: true, composed: true }),
          )}
        @dragstart=${(event: DragEvent) => {
          event.dataTransfer?.setData(STAIR_DRAG_TYPE, 'straight');
          if (event.dataTransfer) event.dataTransfer.effectAllowed = 'copy';
        }}
      >
        <span class="thumb">${stairIcon()}</span>
        <span style="min-width: 0">
          <div class="name">${msg('Straight stair')}</div>
          <div class="spec">${msg('Up to the ceiling, steps of about 17 cm')}</div>
        </span>
        <span class="add">${icon(Plus)}</span>
      </button>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'lxs-stair-list': LxsStairList;
  }
  interface HTMLElementEventMap {
    'lxs-add-stair': CustomEvent<Record<string, never>>;
  }
}
