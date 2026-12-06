import type { FurnitureSize, ModelProvider } from '@luxstudio/core';
import type { FurnitureModelItem, ImportModelDetail, Locale } from '@luxstudio/ui';

type Labels = Record<Locale, string>;

/** Sample models served from public/furniture/ (see SOURCES.md there): CC0, from Poly Haven. */
const SAMPLES: readonly { id: string; name: Labels; size: FurnitureSize }[] = [
  {
    id: 'armchair-01',
    name: { 'es-AR': 'Sillón clásico', en: 'Classic armchair' },
    size: { width: 0.848, depth: 0.766, height: 1.065 },
  },
  {
    id: 'dining-chair-02',
    name: { 'es-AR': 'Silla tapizada', en: 'Upholstered chair' },
    size: { width: 0.434, depth: 0.576, height: 0.973 },
  },
  {
    id: 'coffee-table-01',
    name: { 'es-AR': 'Mesa ratona de madera', en: 'Wooden coffee table' },
    size: { width: 1.54, depth: 0.973, height: 0.523 },
  },
];

/** One of the visitor's own models, as kept in this browser. */
interface OwnModel {
  readonly id: string;
  readonly name: string;
  readonly size: FurnitureSize;
  readonly data: ArrayBuffer;
}

const DATABASE = 'lxs-demo-models';
const STORE = 'models';

/**
 * The demo's furniture models (ADR 0094): the samples, and the visitor's own
 * .glb files, kept in this browser (IndexedDB) so saved and autosaved scenes
 * find them again. Without IndexedDB (a private window), they last the visit.
 */
export class FurnitureModels {
  readonly #own = new Map<string, OwnModel>();
  readonly #ready: Promise<void>;

  constructor() {
    this.#ready = this.#restore();
  }

  /** The provider core reads models from: the visitor's own, else a sample. */
  readonly provider: ModelProvider = {
    load: async (id) => {
      await this.#ready;
      const own = this.#own.get(id);
      if (own) return own.data;
      if (!SAMPLES.some((sample) => sample.id === id)) return undefined;
      const response = await fetch(new URL(`furniture/${id}.glb`, document.baseURI));
      if (!response.ok) throw new Error(`HTTP ${response.status} for ${response.url}`);
      return response.arrayBuffer();
    },
  };

  /** Resolves once the visitor's models are restored, e.g. to list them. */
  get ready(): Promise<void> {
    return this.#ready;
  }

  /** The models for the catalog, in the given language: samples, then the visitor's. */
  items(locale: Locale): FurnitureModelItem[] {
    return [
      ...SAMPLES.map(({ id, name, size }) => ({
        modelId: id,
        name: name[locale],
        size,
      })),
      ...[...this.#own.values()].map(({ id, name, size }) => ({ modelId: id, name, size })),
    ];
  }

  /** Keeps a model the visitor loaded, and returns its id. */
  async add({ name, data, size }: ImportModelDetail): Promise<string> {
    const model: OwnModel = { id: `own-${crypto.randomUUID()}`, name, size, data };
    this.#own.set(model.id, model);
    try {
      const db = await open();
      await done(db.transaction(STORE, 'readwrite').objectStore(STORE).put(model));
      db.close();
    } catch {
      // No storage here: it lasts the visit.
    }
    return model.id;
  }

  async #restore(): Promise<void> {
    try {
      const db = await open();
      const all = (await done(db.transaction(STORE).objectStore(STORE).getAll())) as OwnModel[];
      for (const model of all) this.#own.set(model.id, model);
      db.close();
    } catch {
      // No storage here: none kept from earlier visits.
    }
  }
}

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DATABASE, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE, { keyPath: 'id' });
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('IndexedDB failed'));
  });
}

function done<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('IndexedDB failed'));
  });
}
