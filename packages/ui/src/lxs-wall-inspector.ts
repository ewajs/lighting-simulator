import {
  acrossAxis,
  DOOR_HEIGHT_M,
  DOOR_WIDTH_M,
  MAX_WALL_THICKNESS_M,
  MIN_DOOR_HEIGHT_M,
  MIN_DOOR_WIDTH_M,
  MIN_WALL_LENGTH_M,
  MIN_WALL_THICKNESS_M,
  roomExtent,
  wallBoxes,
  wallFaceSurface,
  wallSides,
  type Door,
  type Scene,
  type Simulator,
  type Wall,
  type WallAxis,
  type WallFace,
  type WallPatch,
} from '@luxstudio/core';
import { localized, msg, str } from '@lit/localize';
import { css, html, LitElement } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { Copy, Layers, Plus, Trash } from 'lucide';
import type { FieldChange } from './field-change';
import { icon, wallIcon } from './icons';
import { wallAxisLabel, wallNames } from './labels';
import type { SetSelectionDetail } from './lxs-luminaire-inspector';
import { EMPTY_DISPLAY_CATALOG, type DisplayCatalog } from './display-catalog';
import './lxs-number-field';
import './lxs-surface-editor';
import type { SurfaceChangeDetail } from './lxs-surface-editor';
import { chipStyles, inspectorStyles, sharedStyles } from './styles';

/** Step of the length and position fields, in m. */
const LENGTH_STEP = 0.05;
/** Step of the thickness field, in m: a centimetre. */
const THICKNESS_STEP = 0.01;
/** The two ways a wall can run, in the order the chips show them. */
const AXES: readonly WallAxis[] = ['x', 'z'];

/**
 * Edits the selected interior walls (ADR 0083): which way one runs, its
 * length, thickness and place, the spaces either side of it (ADR 0084), its
 * doorways (ADR 0085) and how each face is finished (ADR 0086); duplicate and
 * delete for several. Edits go
 * straight to the Simulator, which keeps each wall inside the room; after
 * duplicating, it asks the host to select the copies.
 *
 * @fires lxs-set-selection - `detail: SetSelectionDetail`
 */
@customElement('lxs-wall-inspector')
@localized()
export class LxsWallInspector extends LitElement {
  static override styles = [
    sharedStyles,
    inspectorStyles,
    chipStyles,
    css`
      .door-head {
        display: flex;
        align-items: center;
        justify-content: space-between;
      }
      .door + .door {
        margin-top: var(--lxs-sp-2);
      }
      .left {
        justify-self: start;
      }
    `,
  ];

  @property({ attribute: false }) simulator: Simulator | undefined;
  @property({ attribute: false }) scene: Scene | undefined;
  @property({ attribute: false }) selection: readonly string[] = [];
  /** The host's display data; its wall materials are offered for the faces. */
  @property({ attribute: false }) display: DisplayCatalog = EMPTY_DISPLAY_CATALOG;
  /** Which face the Finish section edits (ADR 0086). */
  @state() private face: WallFace = 'before';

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
      ${this.#spaces(wall)} ${this.#doors(wall)} ${this.#finish(wall)}
    `;
  }

  /**
   * How each of the wall's long faces is finished (ADR 0086): like the room's
   * walls unless set, e.g. one side painted for the room it faces.
   */
  #finish(wall: Wall) {
    const { room } = this.scene!;
    const face = this.face;
    const labels: Record<WallFace, string> =
      wall.axis === 'x'
        ? { before: msg('Behind'), after: msg('In front') }
        : { before: msg('Left'), after: msg('Right') };
    const materials = (this.display.materials ?? []).filter((m) => m.surfaces.includes('walls'));
    return html`<section>
      <h3>${msg('Finish')}</h3>
      <div class="chips" role="radiogroup" aria-label=${msg('Which face')}>
        ${(['before', 'after'] as const).map(
          (option) =>
            html`<button
              class="chip"
              type="button"
              role="radio"
              aria-checked=${face === option}
              @click=${() => (this.face = option)}
            >
              ${labels[option]}${wall.finishes?.[option] ? ' •' : ''}
            </button>`,
        )}
      </div>
      <lxs-surface-editor
        label=${labels[face]}
        .surface=${wallFaceSurface(room, wall, face)}
        .materials=${materials}
        @lxs-surface-change=${({ detail }: CustomEvent<SurfaceChangeDetail>) =>
          this.simulator?.setWallFaceFinish(wall.id, face, detail.patch, {
            mergeKey: detail.mergeKey,
          })}
      ></lxs-surface-editor>
      ${
        wall.finishes?.[face]
          ? html`<button
              class="btn left"
              type="button"
              @click=${() => this.simulator?.setWallFaceFinish(wall.id, face, null)}
            >
              ${msg("Like the room's walls")}
            </button>`
          : ''
      }
    </section>`;
  }

  /**
   * The wall's doorways (ADR 0085): each placed by the distance from the
   * wall's start (its left or back end) to the door's near side, as a plan
   * measures it, with its width and height.
   */
  #doors(wall: Wall) {
    const { room } = this.scene!;
    const setDoors = (doors: readonly Door[], mergeKey?: string) =>
      this.simulator?.updateWall(wall.id, { doors }, { mergeKey });
    const change = (k: number, patch: Partial<Door>, mergeKey: string) =>
      setDoors(
        wall.doors.map((door, j) => (j === k ? { ...door, ...patch } : door)),
        mergeKey,
      );
    const field = (
      label: string,
      value: number,
      [min, max]: readonly [number, number],
      set: (v: number, mergeKey: string) => void,
    ) =>
      html`<lxs-number-field
        label=${label}
        unit="m"
        .value=${value}
        .step=${LENGTH_STEP}
        .min=${min}
        .max=${max}
        @lxs-change=${({ detail }: CustomEvent<FieldChange>) => set(detail.value, detail.mergeKey)}
      ></lxs-number-field>`;
    const half = wall.length / 2;
    return html`<section>
      <h3>${msg('Doors')}</h3>
      ${wall.doors.map((door, k) => {
        const name = msg(str`Door ${k + 1}`);
        return html`<div class="door part">
          <div class="door-head">
            <span class="part-label">${name}</span>
            <button
              class="icon-btn danger"
              type="button"
              aria-label=${msg(str`Remove ${name}`)}
              title=${msg(str`Remove ${name}`)}
              @click=${() => setDoors(wall.doors.filter((_, j) => j !== k))}
            >
              ${icon(Trash)}
            </button>
          </div>
          <div class="grid-3">
            ${field(
              msg('From the start'),
              door.offset + half - door.width / 2,
              [0, wall.length],
              (v, key) => change(k, { offset: v - half + door.width / 2 }, key),
            )}
            ${field(msg('Width'), door.width, [MIN_DOOR_WIDTH_M, wall.length], (v, key) =>
              // Wider towards the end, as a plan measures it from the start.
              change(k, { width: v, offset: door.offset + (v - door.width) / 2 }, key),
            )}
            ${field(msg('Height'), door.height, [MIN_DOOR_HEIGHT_M, room.height], (v, key) =>
              change(k, { height: v }, key),
            )}
          </div>
        </div>`;
      })}
      <button
        class="btn left"
        type="button"
        @click=${() => setDoors([...wall.doors, newDoor(wall, room)])}
      >
        ${icon(Plus)} ${msg('Add door')}
      </button>
    </section>`;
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

/**
 * A usual door in the middle of the wall's longest solid stretch: where it
 * doesn't run into another door.
 */
function newDoor(wall: Wall, room: Scene['room']): Door {
  const along = wall.axis;
  const stretches = wallBoxes(wall, room).filter(({ min }) => min.y === 0);
  const longest = stretches.reduce(
    (best, box) =>
      box.max[along] - box.min[along] > best.max[along] - best.min[along] ? box : best,
    stretches[0]!,
  );
  const middle = longest ? (longest.min[along] + longest.max[along]) / 2 : wall.position[along];
  return { offset: middle - wall.position[along], width: DOOR_WIDTH_M, height: DOOR_HEIGHT_M };
}
