import { consoleLogger, Simulator, type Catalog, type PhotometryProvider } from '@luxstudio/core';
import { loadAutosave, type Locale } from '@luxstudio/ui';
import '@luxstudio/ui/theme.css';
import { FurnitureModels } from './furniture-models';
import { ImportedProducts } from './imported-products';
import { linkStorage } from './link-storage';
import { sampleCatalog } from './sample-catalog';
import { sampleDisplay } from './sample-display';
import { sampleModels } from './sample-models';
import { samplePhotometry } from './sample-photometry';
import { localizedTemplates, sampleTemplates } from './sample-templates';
import { sampleTextures } from './sample-textures';

// Visitors can try their own IES files; they join the sample catalog for this visit.
const imported = new ImportedProducts();
const catalog: Catalog = { get: (id) => sampleCatalog.get(id) ?? imported.get(id) };
const photometry: PhotometryProvider = {
  load: (id) => {
    const text = imported.text(id);
    return text === undefined ? samplePhotometry.load(id) : Promise.resolve(text);
  },
};

// Sample furniture models, and the visitor's own, kept in this browser.
const furnitureModels = new FurnitureModels();

// `?debug` in the URL logs every step to the console and shows frame rate and draw counts.
const debug = new URLSearchParams(location.search).has('debug');

// Built once, so their ids stay put; the dining room is also the starter scene.
const templates = sampleTemplates(catalog);

// Where the visitor left off (autosaved in this browser), else the starter
// scene. Either is the starting scene, not edits: undo can't take it apart.
const simulator = new Simulator({
  catalog,
  scene: loadAutosave() ?? templates[0]!.scene,
  photometry,
  models: sampleModels,
  furnitureModels: furnitureModels.provider,
  textures: sampleTextures,
  logger: consoleLogger(debug ? 'debug' : 'warn'),
});

const app = document.createElement('lxs-app');
app.simulator = simulator;
app.iesImport = true;
app.diagnostics = debug;
app.autosave = true;
// Share links carry the scene itself: no backend needed.
app.storage = linkStorage;
// First-time visitors get the getting-started help; it links to the manual,
// which is published next to the demo.
app.helpOnStart = true;
app.manualUrls = {
  'es-AR': new URL('manual/', document.baseURI).href,
  en: new URL('manual/en/', document.baseURI).href,
};
/** Names, materials and templates in the given language, with the visitor's imported files. */
const display = (locale: Locale) => ({
  ...sampleDisplay(locale, imported.items),
  templates: localizedTemplates(templates, locale),
  furnitureModels: furnitureModels.items(locale),
});
app.catalog = display('es-AR'); // Matches the default UI locale.
// Product names come from the host, so swap them when the user changes language.
app.addEventListener('lxs-locale-change', ({ detail }) => (app.catalog = display(detail.locale)));
app.addEventListener('lxs-import-ies', ({ detail }) => {
  imported.add(detail);
  app.catalog = display(app.locale);
});
app.addEventListener('lxs-import-model', ({ detail }) => {
  void furnitureModels.add(detail).then(() => (app.catalog = display(app.locale)));
});
// The visitor's models from earlier visits, once restored.
void furnitureModels.ready.then(() => (app.catalog = display(app.locale)));

const brand = document.createElement('span');
brand.slot = 'brand';
brand.textContent = 'Lux Studio';
app.append(brand);
document.body.append(app);

// index.html shows a plain loader before any script runs; it goes once the
// scene is drawn with everything it needs.
const splash = document.getElementById('splash');
app.addEventListener(
  'lxs-ready',
  () => {
    splash?.classList.add('done');
    setTimeout(() => splash?.remove(), 250);
  },
  { once: true },
);
