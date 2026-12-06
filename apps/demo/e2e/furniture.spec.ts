import { expect, ready, test, type Page } from './fixtures';

// Furniture (ADR 0047): adding it, selecting it, editing it in the inspector
// and dragging it over the floor. Screen points are for the default view at
// 1280×800, as in smoke.spec.ts.
const TABLE = { x: 640, y: 455 };
const PENDANT = { x: 642, y: 356 };
/** On the table's +x arrow, which sits at the table's middle height. */
const TABLE_X_ARROW = { x: 686, y: 497 };
/** The front (+z) and right (+x) of the table's rotation ring, on the floor: a quarter turn apart. */
const RING_FRONT = { x: 647, y: 560 };
const RING_RIGHT = { x: 729, y: 510 };

async function openDemo(page: Page): Promise<void> {
  await page.goto('/');
  await ready(page);
}

/** Presses at `from`, moves to `to` in small steps and releases. */
async function drag(page: Page, from: { x: number; y: number }, to: { x: number; y: number }) {
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(to.x, to.y, { steps: 10 });
  await page.mouse.up();
}

/** The inspector's number field with this label, as a number (es-AR uses a decimal comma). */
async function field(page: Page, label: 'X' | 'Z' | 'Rotación'): Promise<number> {
  // From the start of its name: a colour picker's name holds other letters.
  const value = await page.getByRole('textbox', { name: new RegExp(`^${label}`) }).inputValue();
  return Number(value.replace(',', '.'));
}

const selectedCount = (page: Page) => page.getByText(/^Seleccionadas: \d+$/);
const inspectorHeading = (page: Page) => page.locator('lxs-inspector h2');

test(
  'clicking a piece selects it; the inspector resizes and refinishes it, one undo step each',
  { tag: '@all-browsers' },
  async ({ page }) => {
    await openDemo(page);
    await page.mouse.click(TABLE.x, TABLE.y);
    await expect(selectedCount(page)).toHaveText('Seleccionadas: 1');
    await expect(inspectorHeading(page)).toHaveText('Mobiliario');
    await expect(page.getByText('Mesa de comedor 1', { exact: true })).toBeVisible();
    await expect(page.locator('lxs-viewport')).toHaveScreenshot('table-selected.png');

    await page.getByRole('radio', { name: 'Nogal' }).click();
    await expect(page.getByRole('radio', { name: 'Nogal' })).toHaveAttribute(
      'aria-checked',
      'true',
    );
    const width = page.getByRole('textbox', { name: 'Ancho' });
    await width.fill('2');
    await width.press('Enter');
    await expect(width).toHaveValue('2,00');
    await expect(page.locator('lxs-viewport')).toHaveScreenshot('table-walnut-wider.png');

    // Width first, then the finish.
    await page.keyboard.press('ControlOrMeta+z');
    await expect(width).toHaveValue('1,60');
    await page.keyboard.press('ControlOrMeta+z');
    await expect(page.getByRole('radio', { name: 'Roble' })).toHaveAttribute(
      'aria-checked',
      'true',
    );

    // A colour of one's own (ADR 0093), one undo step.
    const colour = page.getByLabel('Color de Madera');
    await colour.fill('#cc3333');
    // Out of the picker, so the shortcuts below reach the app.
    await colour.blur();
    await expect(page.getByRole('radio', { name: 'Otro color' })).toHaveAttribute(
      'aria-checked',
      'true',
    );
    await expect(page.getByRole('radio', { name: 'Roble' })).toHaveAttribute(
      'aria-checked',
      'false',
    );
    await page.keyboard.press('Escape');
    await expect(page.locator('lxs-viewport')).toHaveScreenshot('table-own-colour.png');
    await page.keyboard.press('ControlOrMeta+z');
    await page.mouse.click(TABLE.x, TABLE.y);
    await expect(page.getByRole('radio', { name: 'Roble' })).toHaveAttribute(
      'aria-checked',
      'true',
    );
  },
);

test(
  'dragging a piece moves it over the floor in one undo step',
  { tag: '@all-browsers' },
  async ({ page }) => {
    await openDemo(page);
    // Towards the camera: +z.
    await drag(page, TABLE, { x: TABLE.x, y: TABLE.y + 80 });
    await expect(selectedCount(page)).toHaveText('Seleccionadas: 1');
    await expect(page.getByText('Mesa de comedor 1', { exact: true })).toBeVisible();
    expect(await field(page, 'Z')).toBeGreaterThan(0.3);
    await expect(page.locator('lxs-viewport')).toHaveScreenshot('table-dragged.png');

    await page.keyboard.press('ControlOrMeta+z');
    await expect.poll(() => field(page, 'Z')).toBe(0);
  },
);

test(
  'furniture is added from the catalog by click and by drag and drop',
  { tag: '@all-browsers' },
  async ({ page }) => {
    await openDemo(page);
    await page.getByRole('radio', { name: 'Mobiliario' }).click();
    await expect(page.getByText('30 muebles')).toBeVisible();
    await expect(page.locator('lxs-catalog-panel')).toHaveScreenshot('furniture-catalog.png');

    const list = page.locator('lxs-furniture-list');
    await list.getByRole('button', { name: /Sofá/ }).click();
    await expect(selectedCount(page)).toHaveText('Seleccionadas: 1');
    await expect(page.getByText('Sofá 1', { exact: true })).toBeVisible();
    // The table and chairs fill the centre: the sofa goes to the nearest free spot.
    expect(Math.abs(await field(page, 'Z'))).toBeGreaterThan(1);

    // Onto the floor in front of the table, a little left: not the room centre.
    await list
      .getByRole('button', { name: /Planta/ })
      .dragTo(page.locator('lxs-viewport'), { targetPosition: { x: 300, y: 470 } });
    await expect(page.getByText('Planta 2', { exact: true })).toBeVisible();
    expect(await field(page, 'X')).toBeLessThan(0);
    expect(await field(page, 'Z')).toBeGreaterThan(0);

    await page.getByRole('tab', { name: 'Escena' }).click();
    const furniture = page.getByRole('listbox', { name: 'Mobiliario' });
    await expect(furniture.getByRole('option')).toHaveCount(9);
    await expect(furniture.getByRole('option', { name: /Planta 2/ })).toHaveAttribute(
      'aria-selected',
      'true',
    );
  },
);

test('duplicate and delete act on the selected furniture; selections never mix kinds', async ({
  page,
}) => {
  await openDemo(page);
  await page.mouse.click(TABLE.x, TABLE.y);
  await page.keyboard.press('ControlOrMeta+d');
  await expect(page.getByText('Mesa de comedor 2', { exact: true })).toBeVisible();
  await page.keyboard.press('Delete');
  await expect(inspectorHeading(page)).toHaveText('Ambiente');
  await expect(page.getByText('Luminarias: 5')).toBeVisible();

  // Shift-clicking a luminaire while furniture is selected starts over with it.
  await page.mouse.click(TABLE.x, TABLE.y);
  await page.keyboard.down('Shift');
  await page.mouse.click(PENDANT.x, PENDANT.y);
  await page.keyboard.up('Shift');
  await expect(selectedCount(page)).toHaveText('Seleccionadas: 1');
  await expect(inspectorHeading(page)).toHaveText('Luminaria');
});

test(
  'the move arrows slide a piece along one axis, and the floor ring turns it',
  { tag: '@all-browsers' },
  async ({ page }) => {
    await openDemo(page);
    await page.mouse.click(TABLE.x, TABLE.y);
    await drag(page, TABLE_X_ARROW, { x: TABLE_X_ARROW.x + 60, y: TABLE_X_ARROW.y + 23 });
    expect(await field(page, 'X')).toBeGreaterThan(0.3);
    expect(await field(page, 'Z')).toBe(0);
    await page.keyboard.press('ControlOrMeta+z');
    await expect.poll(() => field(page, 'X')).toBe(0);

    // A quarter turn around the ring, snapped to 15° steps.
    await drag(page, RING_FRONT, RING_RIGHT);
    expect(await field(page, 'Rotación')).toBe(90);
    expect(await field(page, 'X')).toBe(0);
    await expect(page.locator('lxs-viewport')).toHaveScreenshot('table-turned.png');
    await page.keyboard.press('ControlOrMeta+z');
    await expect.poll(() => field(page, 'Rotación')).toBe(0);
  },
);

test('select all picks every piece when furniture is selected', async ({ page }) => {
  await openDemo(page);
  await page.mouse.click(TABLE.x, TABLE.y);
  await page.keyboard.press('ControlOrMeta+a');
  await expect(selectedCount(page)).toHaveText('Seleccionadas: 7');
  await expect(inspectorHeading(page)).toHaveText('Mobiliario');
});

test(
  'moving a piece shows the gaps from its edges to the walls, gone on release',
  { tag: '@all-browsers' },
  async ({ page }) => {
    await openDemo(page);
    await page.mouse.move(TABLE.x, TABLE.y);
    await page.mouse.down();
    await page.mouse.move(TABLE.x + 40, TABLE.y + 60, { steps: 10 });
    await expect(page.locator('lxs-viewport .measure')).toHaveCount(2);
    const texts = await page.locator('lxs-viewport .measure').allInnerTexts();
    const during = texts.map((text) => Number(text.replace(' m', '').replace(',', '.')));
    await expect(page.locator('lxs-viewport')).toHaveScreenshot('table-distances.png');
    await page.mouse.up();
    await expect(page.locator('lxs-viewport .measure')).toHaveCount(0);

    // The table is 1.6 × 0.9 m: from its right edge to x = 2.5, its front edge to z = 2.
    const x = await field(page, 'X');
    const z = await field(page, 'Z');
    const gaps = [2.5 - (x + 0.8), 2 - (z + 0.45)].map((d) => Math.round(d * 100) / 100);
    expect(during.sort()).toEqual(gaps.sort());
  },
);

test(
  'a 3D model is added from the catalog, drawn from its file at its size (ADR 0094)',
  { tag: '@all-browsers' },
  async ({ page }) => {
    await openDemo(page);
    await page.getByRole('radio', { name: 'Mobiliario' }).click();
    const models = page.locator('lxs-model-list');
    await models.getByRole('button', { name: /^Sillón clásico/ }).click();
    await expect(inspectorHeading(page)).toHaveText('Mobiliario');
    await expect(page.getByText('Modelo 3D 1', { exact: true })).toBeVisible();
    await expect(page.getByRole('textbox', { name: /^Altura/ })).toHaveValue('1,07');
    await ready(page);
    await page.keyboard.press('Escape');
    await expect(page.locator('lxs-viewport')).toHaveScreenshot('model-armchair.png');
  },
);

test('a .glb file of one’s own joins the models, and stays after a reload', async ({ page }) => {
  await openDemo(page);
  await page.getByRole('radio', { name: 'Mobiliario' }).click();
  const models = page.locator('lxs-model-list');
  await models
    .getByLabel('Archivo de modelo')
    .setInputFiles(new URL('../public/furniture/dining-chair-02.glb', import.meta.url).pathname);
  const own = models.getByRole('button', { name: /^dining-chair-02/ });
  await expect(own).toBeVisible();
  await own.click();
  await expect(page.getByText('Modelo 3D 1', { exact: true })).toBeVisible();

  await page.reload();
  await ready(page);
  await page.getByRole('radio', { name: 'Mobiliario' }).click();
  await expect(models.getByRole('button', { name: /^dining-chair-02/ })).toBeVisible();
});

test('a file that isn’t a model is refused, with the reason', async ({ page }) => {
  await openDemo(page);
  await page.getByRole('radio', { name: 'Mobiliario' }).click();
  const models = page.locator('lxs-model-list');
  // A text file: not a model, whatever it's called.
  await models
    .getByLabel('Archivo de modelo')
    .setInputFiles(new URL('../public/furniture/SOURCES.md', import.meta.url).pathname);
  await expect(models.getByRole('alert')).toContainText('Ese archivo no sirve como modelo');
});
