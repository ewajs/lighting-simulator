import { localized, msg } from '@lit/localize';
import { html, LitElement } from 'lit';
import { customElement } from 'lit/decorators.js';
import { Plus } from 'lucide';
import { icon, zoneIcon } from './icons';
import { cardListStyles, sharedStyles } from './styles';

/** dataTransfer type carrying whether a zone is open to the sky while a zone card is dragged. */
export const ZONE_DRAG_TYPE = 'application/x-lxs-zone';

/** A zone card: under a ceiling, or open to the sky, as a patio. */
export type ZoneCard = 'room' | 'patio';

/**
 * Zones of the floor plan (ADR 0089): a room, under the ceiling, and a
 * patio, open to the sky. Each fills the space between the walls where it's
 * added: clicking one (or pressing Enter on it) asks to add it at the room's
 * centre; cards can also be dragged onto the floor, into the space it fills.
 *
 * @fires lxs-add-zone - `detail: { open }`
 */
@customElement('lxs-zone-list')
@localized()
export class LxsZoneList extends LitElement {
  static override styles = [sharedStyles, cardListStyles];

  override render() {
    return html`<div class="group-label">${msg('Zones')}</div>
      ${(['room', 'patio'] as const).map((card) => this.#card(card))}`;
  }

  #card(card: ZoneCard) {
    const open = card === 'patio';
    return html`<button
      class="card"
      type="button"
      draggable="true"
      title=${msg('Click to add, or drag into the space it fills')}
      @click=${() => this.#add(open)}
      @dragstart=${(event: DragEvent) => {
        event.dataTransfer?.setData(ZONE_DRAG_TYPE, card);
        if (event.dataTransfer) event.dataTransfer.effectAllowed = 'copy';
      }}
    >
      <span class="thumb">${zoneIcon(open)}</span>
      <span style="min-width: 0">
        <div class="name">${open ? msg('Patio') : msg('Zone')}</div>
        <div class="spec">
          ${open ? msg('Open to the sky, between the walls') : msg('Its own floor, between the walls')}
        </div>
      </span>
      <span class="add">${icon(Plus)}</span>
    </button>`;
  }

  #add(open: boolean): void {
    this.dispatchEvent(
      new CustomEvent('lxs-add-zone', { detail: { open }, bubbles: true, composed: true }),
    );
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'lxs-zone-list': LxsZoneList;
  }
  interface HTMLElementEventMap {
    'lxs-add-zone': CustomEvent<{ open: boolean }>;
  }
}
