import { expect, ready, test, type Page } from './fixtures';

// Stairs (ADR 0090): added from the catalog, sized and turned in the
// inspector, picked and dragged over the floor, listed in the Scene panel.
// Screen points are for the default view at 1280×800, as in smoke.spec.ts.

async function openDemo(page: Page): Promise<void> {
  await page.goto('/');
  await ready(page);
}

const inspector = (page: Page) => page.locator('lxs-stair-inspector');
const inspectorHeading = (page: Page) => page.locator('lxs-inspector h2');
const number = async (page: Page, label: string) =>
  Number(
    (await inspector(page).getByRole('textbox', { name: label }).inputValue()).replace(',', '.'),
  );

test(
  'a stair is added from the catalog, turned and sized, one undo step each',
  { tag: '@all-browsers' },
  async ({ page }) => {
    await openDemo(page);
    await page.getByRole('radio', { name: 'Obra' }).click();
    await expect(page.getByText('11 tipos')).toBeVisible();
    await page
      .locator('lxs-stair-list')
      .getByRole('button', { name: /^Escalera recta/ })
      .click();
    await expect(inspectorHeading(page)).toHaveText('Escalera');
    // Up to the 2.7 m ceiling: 15 steps of 18 cm; a run of 15 × 28 cm.
    await expect(
      inspector(page).getByText('15 escalones: 18 cm de alto, 28 cm de huella'),
    ).toBeVisible();
    expect(await number(page, 'Largo')).toBe(4.2);
    const height = inspector(page).getByRole('textbox', { name: 'Altura' });
    await height.fill('1,4');
    await height.press('Enter');
    await expect(inspector(page).getByText(/^8 escalones/)).toBeVisible();
    const run = inspector(page).getByRole('textbox', { name: 'Largo' });
    await run.fill('2,2');
    await run.press('Enter');
    await inspector(page).getByRole('radio', { name: 'Sube hacia el fondo' }).click();
    await page.keyboard.press('Escape');
    await expect(page.locator('lxs-viewport')).toHaveScreenshot('stair.png');

    await page.getByRole('tab', { name: 'Escena' }).click();
    const stairs = page.getByRole('listbox', { name: 'Escaleras' });
    await expect(stairs.getByRole('option', { name: /Escalera 1.*8 escalones/ })).toBeVisible();
    await stairs.getByRole('option', { name: /Escalera 1/ }).click();
    await page.keyboard.press('ControlOrMeta+z');
    await expect(inspector(page).locator('.sub')).toHaveText('Sube a la derecha');
  },
);

test('a stair is picked in the view and dragged over the floor', async ({ page }) => {
  await openDemo(page);
  await page.evaluate(() => {
    const sim = document.querySelector('lxs-app')!.simulator!;
    sim.addStair({ direction: 'z-', length: 2.2, height: 1.4 });
  });
  await page.keyboard.press('Escape');
  await expect(inspectorHeading(page)).toHaveText('Ambiente');
  // On the stair's top steps, behind the table, as in the stair.png baseline.
  const onStair = { x: 690, y: 385 };
  await page.mouse.click(onStair.x, onStair.y);
  await expect(inspectorHeading(page)).toHaveText('Escalera');
  const before = await number(page, 'X');
  await page.mouse.move(onStair.x, onStair.y);
  await page.mouse.down();
  await page.mouse.move(onStair.x + 60, onStair.y, { steps: 5 });
  await page.mouse.move(onStair.x + 120, onStair.y, { steps: 5 });
  await page.mouse.up();
  await expect.poll(() => number(page, 'X')).toBeGreaterThan(before + 0.3);
});
