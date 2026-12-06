import { measureModel, type FurnitureSize } from '@luxstudio/core';
import { localized, msg, str } from '@lit/localize';
import { css, html, LitElement } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { Box, FileUp, Plus } from 'lucide';
import type { FurnitureModelItem } from './display-catalog';
import { formatNumber } from './format';
import { icon } from './icons';
import { cardListStyles, sharedStyles } from './styles';

/** dataTransfer type carrying a model card (JSON: modelId and size) while it's dragged. */
export const MODEL_DRAG_TYPE = 'application/x-lxs-model';

/** What adding a model piece takes: the model, and the size it starts at. */
export interface ModelChoice {
  readonly modelId: string;
  readonly size: FurnitureSize;
}

/** Detail of `lxs-import-model`: a model file the user chose, measured, for the host to keep. */
export interface ImportModelDetail {
  /** The file's name without its extension. */
  readonly name: string;
  /** The binary glTF file. */
  readonly data: ArrayBuffer;
  /** Its natural size, in m. */
  readonly size: FurnitureSize;
}

/**
 * Furniture models (ADR 0094): the host's, each as a card that adds a piece
 * at the model's size by click or drop, and a button to load one's own
 * binary glTF (.glb) file. The file is measured, then handed to the host,
 * which keeps it and lists it.
 *
 * @fires lxs-add-model - `detail: ModelChoice`
 * @fires lxs-import-model - `detail: ImportModelDetail`
 */
@customElement('lxs-model-list')
@localized()
export class LxsModelList extends LitElement {
  static override styles = [
    sharedStyles,
    cardListStyles,
    css`
      .thumb img {
        width: 100%;
        height: 100%;
        object-fit: cover;
        border-radius: inherit;
      }
      input[type='file'] {
        display: none;
      }
      .error {
        margin: 0 var(--lxs-sp-4) var(--lxs-sp-2);
        color: var(--lxs-danger, #e5484d);
        font-size: var(--lxs-fs-xs);
      }
    `,
  ];

  /** The host's models, in display order. */
  @property({ attribute: false }) models: readonly FurnitureModelItem[] = [];
  /** Why the last file couldn't be loaded, if it couldn't. */
  @state() private error = '';

  override render() {
    return html`<div class="group-label">${msg('3D models')}</div>
      ${this.models.map((model) => this.#card(model))}
      <button class="card" type="button" @click=${this.#browse}>
        <span class="thumb">${icon(FileUp)}</span>
        <span style="min-width: 0">
          <div class="name">${msg('Load a model…')}</div>
          <div class="spec">${msg('Your own .glb file, in metres')}</div>
        </span>
      </button>
      <input
        type="file"
        accept=".glb,model/gltf-binary"
        aria-label=${msg('Model file')}
        @change=${this.#onFile}
      />
      ${this.error ? html`<p class="error" role="alert">${this.error}</p>` : ''}`;
  }

  #card(model: FurnitureModelItem) {
    const { width, depth, height } = model.size;
    const choice: ModelChoice = { modelId: model.modelId, size: model.size };
    return html`<button
      class="card"
      type="button"
      draggable="true"
      title=${msg('Click to add, or drag into the room')}
      @click=${() =>
        this.dispatchEvent(
          new CustomEvent<ModelChoice>('lxs-add-model', {
            detail: choice,
            bubbles: true,
            composed: true,
          }),
        )}
      @dragstart=${(event: DragEvent) => {
        event.dataTransfer?.setData(MODEL_DRAG_TYPE, JSON.stringify(choice));
        if (event.dataTransfer) event.dataTransfer.effectAllowed = 'copy';
      }}
    >
      <span class="thumb">
        ${model.thumbnailUrl ? html`<img src=${model.thumbnailUrl} alt="" />` : icon(Box)}
      </span>
      <span style="min-width: 0">
        <div class="name">${model.name}</div>
        <div class="spec">
          ${formatNumber(width, 2)} × ${formatNumber(depth, 2)} × ${formatNumber(height, 2)} m
        </div>
      </span>
      <span class="add">${icon(Plus)}</span>
    </button>`;
  }

  #browse = (): void => {
    this.renderRoot.querySelector<HTMLInputElement>('input[type=file]')?.click();
  };

  #onFile = async (event: Event): Promise<void> => {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    this.error = '';
    try {
      const data = await file.arrayBuffer();
      const size = await measureModel(data);
      const name = file.name.replace(/\.glb$/i, '');
      this.dispatchEvent(
        new CustomEvent<ImportModelDetail>('lxs-import-model', {
          detail: { name, data, size },
          bubbles: true,
          composed: true,
        }),
      );
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      this.error = msg(str`That file can't be used as a model: ${reason}`);
    }
  };
}

declare global {
  interface HTMLElementTagNameMap {
    'lxs-model-list': LxsModelList;
  }
  interface HTMLElementEventMap {
    'lxs-add-model': CustomEvent<ModelChoice>;
    'lxs-import-model': CustomEvent<ImportModelDetail>;
  }
}
