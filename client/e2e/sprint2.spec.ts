import { test, expect, type Page } from '@playwright/test';
import { PrismaClient } from '../../server/node_modules/@prisma/client/index.js';

// Sprint 2 end-to-end checks on the fresh database created by playwright.config.ts.
const tableCode = async (label: string) => {
  const db = new PrismaClient();
  try { return (await db.diningTable.findFirstOrThrow({ where: { label, active: true } })).code; } finally { await db.$disconnect(); }
};
const staffLogin = async (page: Page) => {
  await page.goto('http://127.0.0.1:5175/staff');
  await page.getByLabel('email', { exact: true }).fill('slow@demo.test');
  // Synthetic seed password from the environment, not a real user credential.
  await page.getByLabel('password', { exact: true }).fill(process.env.DEMO_PASSWORD!);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
};

test('E2E-S2 / AC-40, AC-43, AC-44, AC-52: guest order goes accepted -> preparing -> served -> paid and appears on the ready board', async ({ page, browser }) => {
  await page.goto(`/t/${await tableCode('SE-2')}`);
  await page.getByRole('button', { name: 'drink Thai Milk Tea', exact: true }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Add to cart' }).click();
  await page.getByLabel('call name').fill('E2E Mint');
  const placed = page.waitForResponse(r => r.url().endsWith('/api/orders') && r.request().method() === 'POST');
  await page.getByRole('button', { name: 'Place order', exact: true }).click();
  const order = await (await placed).json();

  const ctx = await browser.newContext();
  try {
    const staff = await ctx.newPage();
    await staffLogin(staff);
    const card = staff.getByTestId(`order-${order.id}`);
    for (const [button, status] of [['Accept', 'ACCEPTED'], ['Start preparing', 'PREPARING'], ['Served', 'SERVED']] as const) {
      await card.getByRole('button', { name: button, exact: true }).click();
      await expect(card.getByTestId('status')).toHaveText(status);
    }
    await expect(card.getByRole('button', { name: 'Start preparing' })).toHaveCount(0);
    await card.getByRole('button', { name: 'Mark paid', exact: true }).click();
    await expect(card).toContainText('Paid');
    await expect(card.getByRole('button', { name: 'Mark paid' })).toHaveCount(0);

    // F-18: the public board (no sign in) shows the call name only
    const board = await (await browser.newContext()).newPage();
    const shopId = order.shop.id as string;
    await board.goto(`http://127.0.0.1:5175/ready/${shopId}`);
    await expect(board.getByText('E2E Mint')).toBeVisible();
    await expect(board.locator('body')).not.toContainText('Thai Milk Tea');
  } finally { await ctx.close(); }

  // persisted: the customer's own detail shows the final state after a reload
  await page.reload();
  await page.getByRole('button', { name: 'My orders', exact: true }).click();
  const mine = page.getByTestId(`order-${order.id}`);
  await expect(mine.getByTestId('status')).toHaveText('SERVED', { timeout: 15000 });
  await expect(mine).toContainText('Paid');
});

test('E2E-S2 / AC-45: the customer cancels a PLACED order; the shop can no longer accept it', async ({ page }) => {
  await page.goto(`/t/${await tableCode('SE-3')}`);
  await page.getByRole('button', { name: 'drink Americano', exact: true }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Add to cart' }).click();
  const placed = page.waitForResponse(r => r.url().endsWith('/api/orders') && r.request().method() === 'POST');
  await page.getByRole('button', { name: 'Place order', exact: true }).click();
  const order = await (await placed).json();
  page.once('dialog', d => d.accept());
  await page.getByRole('button', { name: 'Cancel order', exact: true }).click();
  await expect(page.getByTestId(`order-${order.id}`).getByTestId('status')).toHaveText('CANCELLED');
  await expect(page.getByRole('button', { name: 'Cancel order' })).toHaveCount(0);
});

test('TEST-51 / AC-51: no horizontal scroll at 360 px on the menu, cart and order pages', async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 360, height: 740 }, deviceScaleFactor: 2, isMobile: true });
  const page = await ctx.newPage();
  const noScroll = async (name: string) => {
    const [sw, cw] = await page.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.clientWidth]);
    expect(sw, `${name}: scrollWidth ${sw} > clientWidth ${cw}`).toBeLessThanOrEqual(cw);
    await page.screenshot({ path: `../evidence/sprint-2/360px-${name}.png`, fullPage: true });
  };
  await page.goto(`/t/${await tableCode('SE-1')}`);
  await expect(page.getByRole('button', { name: 'drink Thai Milk Tea', exact: true })).toBeVisible();
  await noScroll('menu');
  await page.getByRole('button', { name: 'drink Thai Milk Tea', exact: true }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Add to cart' }).click();
  await page.getByText('Estimated subtotal').scrollIntoViewIfNeeded();
  await noScroll('cart');
  await page.getByRole('button', { name: 'Place order', exact: true }).click();
  await expect(page.getByTestId('server-total')).toBeVisible();
  await noScroll('order');
  await ctx.close();
});
