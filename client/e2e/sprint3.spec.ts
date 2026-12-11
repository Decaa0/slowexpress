import { test, expect, type Page } from '@playwright/test';
import { PrismaClient } from '../../server/node_modules/@prisma/client/index.js';

// Sprint 3 end-to-end check on the fresh database created by playwright.config.ts.
const tableCode = async (label: string) => {
  const db = new PrismaClient();
  try { return (await db.diningTable.findFirstOrThrow({ where: { label, active: true } })).code; } finally { await db.$disconnect(); }
};

// Every element of the open customizer must lie inside the 360 px screen, and the page must not scroll sideways.
const insideScreen = async (page: Page, name: string) => {
  const r = await page.evaluate(() => {
    const d = document.querySelector('[role="dialog"]')!;
    const vw = document.documentElement.clientWidth;
    const out = [...d.querySelectorAll('*')].filter((el) => {
      const b = el.getBoundingClientRect();
      return b.width > 0 && (b.left < -0.5 || b.right > vw + 0.5);
    }).map((el) => el.tagName + '.' + (el as HTMLElement).className);
    return { sw: document.documentElement.scrollWidth, vw, out };
  });
  expect(r.sw, `${name}: scrollWidth ${r.sw} > ${r.vw}`).toBeLessThanOrEqual(r.vw);
  expect(r.out, `${name}: elements outside the screen`).toEqual([]);
  await page.screenshot({ path: `../evidence/sprint-3/360px-${name}.png`, fullPage: true });
};

test('TEST-70b / AC-70: customizer at 360 px with reduced motion: no horizontal scroll, no animation, all controls usable', async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 360, height: 740 }, deviceScaleFactor: 2, isMobile: true, reducedMotion: 'reduce' });
  const page = await ctx.newPage();
  await page.goto(`/t/${await tableCode('SE-1')}`);
  await page.getByRole('button', { name: 'drink Thai Milk Tea', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  await insideScreen(page, 'customizer-open');

  await dialog.getByRole('button', { name: 'topping Boba Pearls' }).click();
  await expect(dialog.getByTestId('layer-boba')).toBeVisible();
  await dialog.getByRole('button', { name: 'sweetness 50%' }).click();
  await expect(dialog.getByTestId('sweet-value')).toHaveText('50%');
  await insideScreen(page, 'customizer-boba-50');

  // reduced motion: nothing in the cup or the slider is animating
  const running = await page.evaluate(() => document.getAnimations().filter((a) => a.playState === 'running').length);
  expect(running).toBe(0);

  const add = dialog.getByRole('button', { name: 'Add to cart' });
  await add.scrollIntoViewIfNeeded();
  await expect(add).toBeInViewport();
  await add.click();
  await expect(page.getByText('50%').first()).toBeVisible();
  await ctx.close();
});
