import { expect, ready, test, type Page } from './fixtures';

// Interior walls (ADR 0083): adding them from the catalog, editing them in the
// inspector, picking and dragging them, and the Scene list. Screen points are
// for the default view at 1280×800, as in smoke.spec.ts.
/** On the face of the wall the catalog adds side to side, right of the table, clear of its arrows. */
const WALL_FACE = { x: 780, y: 400 };

async function openDemo(page: Page): Promise<void> {
  await page.goto('/');
  await ready(page);
}

/** Opens the catalog's building section and clicks the wall card running this way. */
async function addWall(page: Page, way: 'de lado a lado' | 'de fondo a frente'): Promise<void> {
  await page.getByRole('radio', { name: 'Obra' }).click();
  await wallCard(page, way).click();
}

const wallCard = (page: Page, way: string) =>
  page.locator('lxs-wall-list').getByRole('button', { name: new RegExp(`^Pared ${way}`) });

/** The inspector's number field with this label, as a number (es-AR uses a decimal comma). */
async function field(page: Page, label: 'X' | 'Z' | 'Largo' | 'Espesor'): Promise<number> {
  const value = await page.getByRole('textbox', { name: label, exact: false }).inputValue();
  return Number(value.replace(',', '.'));
}

const selectedCount = (page: Page) => page.getByText(/^Seleccionadas: \d+$/);
const inspectorHeading = (page: Page) => page.locator('lxs-inspector h2');
const subtitle = (page: Page) => page.locator('lxs-wall-inspector .sub');

test(
  'a wall is added from the catalog and edited in the inspector, one undo step each',
  { tag: '@all-browsers' },
  async ({ page }) => {
    await openDemo(page);
    await addWall(page, 'de lado a lado');
    await expect(page.getByText('5 tipos')).toBeVisible();
    await expect(inspectorHeading(page)).toHaveText('Pared');
    await expect(page.getByText('Pared 1', { exact: true })).toBeVisible();
    await expect(subtitle(page)).toHaveText('De lado a lado');
    // Across the whole room, through its centre, 10 cm thick.
    expect(await field(page, 'Largo')).toBe(5);
    expect(await field(page, 'Espesor')).toBe(0.1);
    await expect(page.locator('lxs-viewport')).toHaveScreenshot('wall-added.png');

    await page.getByRole('radio', { name: 'De fondo a frente' }).click();
    await expect(subtitle(page)).toHaveText('De fondo a frente');
    // The room is 4 m deep: the wall is shortened to fit.
    expect(await field(page, 'Largo')).toBe(4);

    await page.keyboard.press('ControlOrMeta+z');
    await expect(subtitle(page)).toHaveText('De lado a lado');
    await page.keyboard.press('ControlOrMeta+z');
    await expect(inspectorHeading(page)).toHaveText('Ambiente');
  },
);

test(
  'clicking a wall selects it; dragging moves it over the floor in one undo step',
  { tag: '@all-browsers' },
  async ({ page }) => {
    await openDemo(page);
    await addWall(page, 'de lado a lado');
    await page.keyboard.press('Escape');
    await expect(inspectorHeading(page)).toHaveText('Ambiente');

    await page.mouse.click(WALL_FACE.x, WALL_FACE.y);
    await expect(inspectorHeading(page)).toHaveText('Pared');
    await page.mouse.move(WALL_FACE.x, WALL_FACE.y);
    await page.mouse.down();
    await page.mouse.move(WALL_FACE.x, WALL_FACE.y + 60, { steps: 10 });
    await page.mouse.up();
    // Towards the camera, the front of the room: z grows, and the wall still spans it.
    expect(await field(page, 'Z')).toBeGreaterThan(0.2);
    expect(await field(page, 'Largo')).toBe(5);
    await page.keyboard.press('ControlOrMeta+z');
    await expect.poll(() => field(page, 'Z')).toBe(0);
  },
);

test('a dropped wall goes through the drop point; walls are listed and deleted', async ({
  page,
}) => {
  await openDemo(page);
  await page.getByRole('radio', { name: 'Obra' }).click();
  // Onto the floor by the right wall.
  await wallCard(page, 'de fondo a frente').dragTo(page.locator('lxs-viewport'), {
    targetPosition: { x: 500, y: 540 },
  });
  await expect(subtitle(page)).toHaveText('De fondo a frente');
  expect(await field(page, 'X')).toBeGreaterThan(0.5);
  await addWall(page, 'de lado a lado');
  await expect(page.getByText('Pared 2', { exact: true })).toBeVisible();

  // Select all picks every wall when a wall is selected.
  await page.keyboard.press('ControlOrMeta+a');
  await expect(selectedCount(page)).toHaveText('Seleccionadas: 2');
  await expect(page.getByText('2 paredes seleccionadas')).toBeVisible();

  await page.getByRole('tab', { name: 'Escena' }).click();
  const walls = page.getByRole('listbox', { name: 'Paredes' });
  await expect(walls.getByRole('option')).toHaveCount(2);
  await walls.getByRole('option', { name: /Pared 1/ }).click();
  await expect(selectedCount(page)).toHaveText('Seleccionadas: 1');
  await page.keyboard.press('Delete');
  await expect(walls.getByRole('option')).toHaveCount(1);
});

test('a wall is part of the calculation: the Analysis panel recalculates with it', async ({
  page,
}) => {
  await openDemo(page);
  await page.getByRole('tab', { name: 'Análisis' }).click();
  const panel = page.locator('lxs-analysis-panel');
  const calculated = panel.getByText(/^Calculado en [\d.]+ ms$/);
  await expect(calculated).toBeVisible();
  const average = async () =>
    Number((await panel.locator('.big').innerText()).replace(/[^\d,]/g, '').replace(',', '.'));
  const open = await average();
  await page.getByRole('tab', { name: 'Catálogo' }).click();
  await addWall(page, 'de lado a lado');
  await page.getByRole('tab', { name: 'Análisis' }).click();
  // Half the room's light no longer reaches the other half.
  await expect.poll(average, { timeout: 30_000 }).not.toBe(open);
  await expect(calculated).toBeVisible();
});
