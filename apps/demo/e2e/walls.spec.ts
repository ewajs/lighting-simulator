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

/** Sets the inspector's number field with this label, as typing a value and pressing Enter. */
async function setField(page: Page, label: string, value: string): Promise<void> {
  // From the start of its name: a face's colour picker is named after the side too.
  const input = page
    .locator('lxs-wall-inspector')
    .getByRole('textbox', { name: new RegExp(`^${label}`) });
  await input.fill(value);
  await input.press('Enter');
}

/** Drags from one screen point to another, in steps, as a mouse would. */
async function dragFrom(page: Page, from: Point, to: Point): Promise<void> {
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move((from.x + to.x) / 2, (from.y + to.y) / 2, { steps: 5 });
  await page.mouse.move(to.x, to.y, { steps: 5 });
  await page.mouse.up();
}

interface Point {
  readonly x: number;
  readonly y: number;
}

// In the Plan view at 1280×800 the floor spans x 446–838 and y 253–565 on
// screen, about 78 px a metre, its centre at (642, 409).
const PLAN = {
  backWallAtX1: { x: 720, y: 256 },
  middleAtX1: { x: 720, y: 409 },
  leftWallAtZ0: { x: 448, y: 409 },
};

const selectedCount = (page: Page) => page.getByText(/^Seleccionadas: \d+$/);
const inspectorHeading = (page: Page) => page.locator('lxs-inspector h2');
const subtitle = (page: Page) => page.locator('lxs-wall-inspector .sub');

test(
  'a wall is added from the catalog and edited in the inspector, one undo step each',
  { tag: '@all-browsers' },
  async ({ page }) => {
    await openDemo(page);
    await addWall(page, 'de lado a lado');
    await expect(page.getByText('11 tipos')).toBeVisible();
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

test(
  'walls are drawn in the plan; a room is sized by typing, and the walls joined to it follow',
  { tag: '@all-browsers' },
  async ({ page }) => {
    await openDemo(page);
    await page.getByRole('button', { name: 'Planta' }).click();
    // The camera flies to the plan in 450 ms (VIEW_TRANSITION_MS); screen points need it there.
    await page.waitForTimeout(600);
    await page.keyboard.press('d');
    await expect(page.getByRole('radio', { name: 'Dibujar' })).toHaveAttribute(
      'aria-checked',
      'true',
    );
    // From the back wall to the middle of the room, at x = 1.
    await dragFrom(page, PLAN.backWallAtX1, PLAN.middleAtX1);
    await expect(page.getByText('Pared 1', { exact: true })).toBeVisible();
    await expect(subtitle(page)).toHaveText('De fondo a frente');
    expect(await field(page, 'Largo')).toBe(2);
    // From the left wall to the first wall: it reaches the first wall's far face.
    await dragFrom(page, PLAN.leftWallAtZ0, PLAN.middleAtX1);
    await expect(page.getByText('Pared 2', { exact: true })).toBeVisible();
    expect(await field(page, 'Largo')).toBe(3.55);
    await expect(page.locator('lxs-viewport')).toHaveScreenshot('walls-drawn.png');

    // The room behind the second wall made 1.5 m deep: the wall moves, the first follows.
    await setField(page, 'Detrás', '1,5');
    await expect.poll(() => field(page, 'Z')).toBe(-0.45);
    await page.getByRole('tab', { name: 'Escena' }).click();
    await page.getByRole('option', { name: /Pared 1/ }).click();
    expect(await field(page, 'Largo')).toBe(1.55);

    // One undo step each: the move, then each wall drawn.
    await page.keyboard.press('ControlOrMeta+z');
    await expect.poll(() => field(page, 'Largo')).toBe(2);
    await page.keyboard.press('ControlOrMeta+z');
    await page.keyboard.press('ControlOrMeta+z');
    await expect(page.getByRole('listbox', { name: 'Paredes' })).toHaveCount(0);
  },
);

test(
  'a door is added to a wall, sized and placed in the inspector, and removed',
  { tag: '@all-browsers' },
  async ({ page }) => {
    await openDemo(page);
    await addWall(page, 'de lado a lado');
    await page.getByRole('button', { name: 'Agregar puerta' }).click();
    const door = page.locator('lxs-wall-openings .door');
    await expect(door).toHaveCount(1);
    const doorField = async (label: string) =>
      Number((await door.getByRole('textbox', { name: label }).inputValue()).replace(',', '.'));
    // A usual door in the middle of the 5 m wall: 2.1 m from its left end.
    expect(await doorField('Desde el inicio')).toBe(2.1);
    expect(await doorField('Ancho')).toBe(0.8);
    expect(await doorField('Altura')).toBe(2);

    const input = door.getByRole('textbox', { name: 'Desde el inicio' });
    await input.fill('3');
    await input.press('Enter');
    await expect.poll(() => doorField('Desde el inicio')).toBe(3);
    await page.keyboard.press('Escape');
    await expect(page.locator('lxs-viewport')).toHaveScreenshot('wall-with-door.png');

    await page.getByRole('tab', { name: 'Escena' }).click();
    await page.getByRole('option', { name: /Pared 1/ }).click();
    await page.getByRole('button', { name: 'Quitar Puerta 1' }).click();
    await expect(door).toHaveCount(0);
    await page.keyboard.press('ControlOrMeta+z');
    await expect(door).toHaveCount(1);
  },
);

test(
  'a window is added to a wall over a sill, its glass chosen, and seen through (ADR 0088)',
  { tag: '@all-browsers' },
  async ({ page }) => {
    await openDemo(page);
    await addWall(page, 'de lado a lado');
    await page.getByRole('button', { name: 'Agregar ventana' }).click();
    const window = page.locator('lxs-wall-openings .window');
    await expect(window).toHaveCount(1);
    const windowField = async (label: string) =>
      Number((await window.getByRole('textbox', { name: label }).inputValue()).replace(',', '.'));
    // In the middle of the 5 m wall, 1.2 m wide over a 1 m sill.
    expect(await windowField('Desde el inicio')).toBe(1.9);
    expect(await windowField('Antepecho')).toBe(1);
    expect(await windowField('Altura')).toBe(1);
    const glass = page.getByRole('radiogroup', { name: 'Vidrio de Ventana 1' });
    await expect(glass.getByRole('radio', { name: 'Transparente' })).toHaveAttribute(
      'aria-checked',
      'true',
    );
    // Its face painted dark, so the opening shows against it.
    await page.evaluate(() => {
      const sim = document.querySelector('lxs-app')!.simulator!;
      sim.setWallFaceFinish(sim.scene.walls[0]!.id, 'after', {
        color: '#334455',
        reflectance: 0.1,
      });
    });
    await page.keyboard.press('Escape');
    await expect(page.locator('lxs-viewport')).toHaveScreenshot('wall-with-window.png');
    await page.getByRole('tab', { name: 'Escena' }).click();
    await page.getByRole('option', { name: /Pared 1/ }).click();
    await glass.getByRole('radio', { name: 'Esmerilado' }).click();
    await expect(glass.getByRole('radio', { name: 'Esmerilado' })).toHaveAttribute(
      'aria-checked',
      'true',
    );
    await page.keyboard.press('ControlOrMeta+z');
    await page.keyboard.press('ControlOrMeta+z');
    await page.keyboard.press('ControlOrMeta+z');
    await expect(window).toHaveCount(0);
  },
);

test(
  "one of the room's walls and a face of an interior wall are painted on their own, and set back",
  { tag: '@all-browsers' },
  async ({ page }) => {
    await openDemo(page);
    // The Walls section: the floor and the ceiling offer the same colours.
    const room = page
      .locator('lxs-room-inspector section')
      .filter({ has: page.getByRole('radiogroup', { name: 'Qué paredes' }) });
    await room.getByRole('radio', { name: 'Pared del fondo' }).click();
    await room.getByRole('button', { name: 'Carbón' }).click();
    await expect(room.getByRole('radio', { name: 'Pared del fondo •' })).toBeVisible();
    await expect(room.getByRole('button', { name: 'Como las demás paredes' })).toBeVisible();

    await addWall(page, 'de lado a lado');
    const wall = page.locator('lxs-wall-inspector');
    await wall.getByRole('radio', { name: 'Delante' }).click();
    await wall.getByRole('button', { name: 'Gris cálido' }).click();
    await expect(wall.getByRole('radio', { name: 'Delante •' })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.locator('lxs-viewport')).toHaveScreenshot('walls-painted.png');

    // Undo takes the face's paint off; the back wall's goes with its own button.
    await page.keyboard.press('ControlOrMeta+z');
    await room.getByRole('radio', { name: 'Pared del fondo •' }).click();
    await room.getByRole('button', { name: 'Como las demás paredes' }).click();
    await expect(room.getByRole('radio', { name: 'Pared del fondo', exact: true })).toBeVisible();
  },
);
