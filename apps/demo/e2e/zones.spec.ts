import { expect, ready, test, type Page } from './fixtures';

// Zones (ADR 0089): dropped into the space between the walls, named, opened
// to the sky as a patio, finished on their own, listed in the Scene panel,
// and part of the calculation. Screen points are for the default view at
// 1280×800, as in smoke.spec.ts.

/** On the floor right of a wall back to front at x = 0.5, inside the viewport. */
const RIGHT_FLOOR = { x: 446, y: 552 };

async function openDemo(page: Page): Promise<void> {
  await page.goto('/');
  await ready(page);
}

/** A wall back to front at x = 0.5 m, from the back wall to the front: the room in two. */
async function splitRoom(page: Page): Promise<void> {
  await page.evaluate(() => {
    document.querySelector('lxs-app')!.simulator!.addWall('z', { at: { x: 0.5, z: 0 } });
  });
}

const zoneCard = (page: Page, name: 'Zona' | 'Patio') =>
  page.locator('lxs-zone-list').getByRole('button', { name: new RegExp(`^${name} `) });

const inspectorHeading = (page: Page) => page.locator('lxs-inspector h2');
const inspector = (page: Page) => page.locator('lxs-zone-inspector');
const number = async (page: Page, label: string) =>
  Number(
    (await inspector(page).getByRole('textbox', { name: label }).inputValue()).replace(',', '.'),
  );

test(
  'a patio dropped beside a wall fills that side, open to the sky, one undo step',
  { tag: '@all-browsers' },
  async ({ page }) => {
    await openDemo(page);
    await splitRoom(page);
    await page.getByRole('radio', { name: 'Obra' }).click();
    await expect(page.getByText('11 tipos')).toBeVisible();
    await zoneCard(page, 'Patio').dragTo(page.locator('lxs-viewport'), {
      targetPosition: RIGHT_FLOOR,
    });
    await expect(inspectorHeading(page)).toHaveText('Zona');
    await expect(inspector(page).locator('.sub')).toHaveText('Abierta al cielo');
    // From the wall's face at 0.55 m to the right wall at 2.5 m, the room's whole depth.
    expect(await number(page, 'Ancho')).toBe(1.95);
    expect(await number(page, 'Profundidad')).toBe(4);
    await page.evaluate(() => {
      const sim = document.querySelector('lxs-app')!.simulator!;
      sim.setDaylight({ sky: 'clear', solarHour: 11 });
    });
    await page.keyboard.press('Escape');
    await expect(page.locator('lxs-viewport')).toHaveScreenshot('patio.png');
    await page.keyboard.press('ControlOrMeta+z');
    await page.keyboard.press('ControlOrMeta+z');
    await page.getByRole('tab', { name: 'Escena' }).click();
    await expect(page.getByRole('listbox', { name: 'Zonas' })).toHaveCount(0);
  },
);

test('a zone is named, given a ceiling, and listed in the Scene panel', async ({ page }) => {
  await openDemo(page);
  await splitRoom(page);
  await page.getByRole('radio', { name: 'Obra' }).click();
  await zoneCard(page, 'Zona').click();
  // At the room's centre, which is left of the wall: from the left wall to its face at 0.45 m.
  expect(await number(page, 'Ancho')).toBe(2.95);
  await expect(inspector(page).locator('.title')).toHaveText('Zona 1');
  const name = inspector(page).getByRole('textbox', { name: 'Nombre' });
  await name.fill('Cocina');
  await name.press('Enter');
  await expect(inspector(page).locator('.title')).toHaveText('Cocina');
  await inspector(page).getByRole('radio', { name: 'Abierta al cielo' }).click();
  await expect(inspector(page).locator('.sub')).toHaveText('Abierta al cielo');
  await page.keyboard.press('ControlOrMeta+z');
  await expect(inspector(page).locator('.sub')).toHaveText('Bajo techo');

  await page.getByRole('tab', { name: 'Escena' }).click();
  const zones = page.getByRole('listbox', { name: 'Zonas' });
  await expect(zones.getByRole('option')).toHaveCount(1);
  await expect(zones.getByRole('option', { name: /Cocina/ })).toBeVisible();
});

test('a zone’s floor is finished on its own, and set back', async ({ page }) => {
  await openDemo(page);
  await page.getByRole('radio', { name: 'Obra' }).click();
  await zoneCard(page, 'Zona').click();
  // The whole room, along its walls: the floor and the walls can be finished.
  const parts = inspector(page).getByRole('radiogroup', { name: 'Qué parte' });
  await expect(parts.getByRole('radio')).toHaveCount(2);
  await inspector(page)
    .getByRole('button', { name: /Carbón/ })
    .first()
    .click();
  await expect(parts.getByRole('radio', { name: 'Piso •' })).toBeVisible();
  await inspector(page).getByRole('button', { name: 'Como el resto del ambiente' }).click();
  await expect(parts.getByRole('radio', { name: 'Piso', exact: true })).toBeVisible();
});

test('a patio is part of the calculation: daylight comes in through it', async ({ page }) => {
  await openDemo(page);
  await page.evaluate(() => {
    const sim = document.querySelector('lxs-app')!.simulator!;
    sim.setDaylight({ sky: 'clear', solarHour: 12 });
  });
  await page.getByRole('tab', { name: 'Análisis' }).click();
  const panel = page.locator('lxs-analysis-panel');
  const calculated = panel.getByText(/^Calculado en [\d.]+ ms$/);
  await expect(calculated).toBeVisible();
  const average = async () =>
    Number((await panel.locator('.big').innerText()).replace(/[^\d,]/g, '').replace(',', '.'));
  const roofed = await average();
  await page.evaluate(() => {
    document.querySelector('lxs-app')!.simulator!.addZone({ at: { x: 1.5, z: 0 }, open: true });
  });
  // The whole room open to the sky at noon: far more light than the lamps give.
  await expect.poll(average, { timeout: 30_000 }).toBeGreaterThan(roofed * 5);
});
