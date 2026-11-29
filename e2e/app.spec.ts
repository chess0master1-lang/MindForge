import { test, expect, type Page } from '@playwright/test';

const shot = async (page: Page, name: string) => { await page.waitForTimeout(700); await page.screenshot({ path: `test-results/shots/${test.info().project.name}-${name}.png`, fullPage: false }); };
async function noHorizontalOverflow(page: Page) {
  const o = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(o, 'horizontal overflow (px)').toBeLessThanOrEqual(1);
}

async function passIntro(page: Page) {
  const b = page.locator('.stage.intro .btn.primary');
  for (let i = 0; i < 2; i++) { try { await b.first().waitFor({ state: 'visible', timeout: 2500 }); await b.first().click(); await page.waitForTimeout(200); } catch { break; } }
}

test.beforeEach(async ({ page }) => {
  page.on('pageerror', (e) => { throw new Error('page error: ' + e.message); });
});

test('home shows today’s routine with a prominent Start button', async ({ page }) => {
  await page.goto('./#/today');
  await expect(page.getByRole('button', { name: /Start training|Resume training|Train again/ })).toBeVisible();
  await expect(page.getByText('Today’s training')).toBeVisible();
  await noHorizontalOverflow(page);
  await shot(page, 'today');
});

test('navigation between the four tabs and settings', async ({ page }) => {
  await page.goto('./#/today');
  for (const [name, heading] of [['Library', 'Exercise Library'], ['Progress', 'Progress'], ['Research', 'Research'], ['Today', /Good (morning|afternoon|evening|night)/]] as const) {
    await page.getByRole('link', { name }).filter({ visible: true }).first().click();
    await expect(page.getByRole('heading', { level: 1, name: heading })).toBeVisible();
    await noHorizontalOverflow(page);
    await shot(page, String(name).toLowerCase());
  }
  await page.goto('./#/settings');
  await expect(page.getByRole('heading', { name: 'Settings' })).toBeVisible();
  await noHorizontalOverflow(page);
  await shot(page, 'settings');
});

test('library search, filter, detail sheet and unlimited practice with feedback', async ({ page }) => {
  await page.goto('./#/library');
  await page.getByLabel('Search exercises').fill('number series');
  await expect(page.locator('.excard', { hasText: 'Number Series' })).toBeVisible();
  await page.locator('.excard', { hasText: 'Number Series' }).click();
  await expect(page.getByRole('dialog', { name: 'Number Series' })).toBeVisible();
  await shot(page, 'detail-sheet');
  await page.getByRole('button', { name: /Start/ }).last().click();
  await expect(page.locator('.player')).toBeVisible();
  await passIntro(page);
  await page.getByLabel('Your answer').fill('123456');
  await page.getByRole('button', { name: 'Check' }).click();
  await expect(page.locator('.fb')).toBeVisible();
  await expect(page.locator('.fb .principle')).toBeVisible();
  await shot(page, 'feedback');
  await page.getByRole('button', { name: /Continue/ }).click();
  await expect(page.getByLabel('Your answer')).toBeVisible();
  // pause and end session → summary
  await page.getByRole('button', { name: 'Pause' }).click();
  await page.getByRole('button', { name: /End session/ }).click();
  await expect(page.getByText(/items/).first()).toBeVisible();
  await shot(page, 'summary');
  await page.getByRole('button', { name: 'Done' }).click();
});

test('progress persists across reloads (IndexedDB)', async ({ page }) => {
  await page.goto('./#/library');
  await page.getByLabel('Search exercises').fill('vocabulary');
  await page.locator('.excard', { hasText: /^.*Vocabulary/ }).first().click();
  await page.getByRole('button', { name: /Start/ }).last().click();
  await passIntro(page);
  await page.locator('.choice').first().click();
  await expect(page.locator('.fb')).toBeVisible();
  await page.waitForTimeout(600);
  await page.reload();
  await page.goto('./#/progress');
  await expect(page.locator('.kpi', { hasText: 'items solved' }).locator('b')).toHaveText(/^[1-9]/);
});

test('daily routine starts, can skip an item, and records progress', async ({ page }) => {
  await page.goto('./#/today');
  await page.getByRole('button', { name: /Start training|Resume training|Train again/ }).click();
  await expect(page.locator('.player')).toBeVisible();
  await shot(page, 'routine-intro');
  await passIntro(page);
  await expect(page.locator('.lvltag')).toBeVisible();
  await shot(page, 'routine-item');
  await page.getByRole('button', { name: 'Skip this item' }).click();
  await passIntro(page);
  await expect(page.locator('.lvltag')).toBeVisible();
  await page.getByRole('button', { name: 'Pause' }).click();
  await shot(page, 'paused');
  await page.getByRole('button', { name: 'Resume' }).click();
  await page.getByRole('button', { name: 'Pause' }).click();
  await page.getByRole('button', { name: /Leave without summary/ }).click();
  await expect(page.locator('.player')).toHaveCount(0);
});

test('dark mode renders with dark surfaces', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.goto('./#/today');
  const bg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  expect(bg).toMatch(/rgb\((1[0-9]|[0-9]), (1[0-9]|[0-9]), (2[0-9]|1[0-9])\)/);
  await shot(page, 'today-dark');
  await page.goto('./#/library'); await shot(page, 'library-dark');
  await page.goto('./#/progress'); await shot(page, 'progress-dark');
});

test('PWA: manifest, icons and service worker are served', async ({ page, request }) => {
  const m = await (await request.get('manifest.webmanifest')).json();
  expect(m.display).toBe('standalone');
  for (const ic of m.icons) expect((await request.get(ic.src.replace('./', ''))).ok()).toBe(true);
  expect((await request.get('sw.js')).ok()).toBe(true);
  expect((await request.get('icons/apple-touch-icon.png')).ok()).toBe(true);
  await page.goto('./#/today');
  const reg = await page.evaluate(async () => { const r = await navigator.serviceWorker.ready; return !!r.active; });
  expect(reg).toBe(true);
});

test('offline: after first load the app and exercise generation work without network', async ({ page, context }) => {
  await page.goto('./#/today');
  await page.evaluate(async () => { await navigator.serviceWorker.ready; });
  await page.reload(); // ensure the page is controlled by the SW
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);
  await context.setOffline(true);
  await page.reload();
  await expect(page.getByRole('button', { name: /Start training|Resume training|Train again/ })).toBeVisible();
  await page.goto('./#/library');
  await page.getByLabel('Search exercises').fill('matrix');
  await page.locator('.excard', { hasText: 'Matrix Reasoning' }).click();
  await page.getByRole('button', { name: /Start/ }).last().click();
  await passIntro(page);
  await expect(page.locator('svg.matrix')).toBeVisible();
  await context.setOffline(false);
});
