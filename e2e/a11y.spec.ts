import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

for (const scheme of ['light', 'dark'] as const) for (const path of ['/#/today', '/#/library', '/#/progress', '/#/research', '/#/settings']) {
  test(`accessibility (${scheme}): ${path}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: scheme });
    await page.goto('.' + path);
    await page.waitForTimeout(700);
    const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze();
    const serious = r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
    if (serious.length) console.log(path, JSON.stringify(serious.map((v) => ({ id: v.id, n: v.nodes.length, ex: v.nodes.slice(0, 3).map((x) => x.target.join(' ') + ' :: ' + (x.failureSummary || '').slice(0, 160)) })), null, 1));
    expect(serious.map((v) => v.id)).toEqual([]);
  });
}

test('accessibility: training screen with feedback', async ({ page }) => {
  await page.goto('./#/library?ex=matrix');
  await page.getByRole('button', { name: /Start/ }).last().click();
  const intro = page.locator('.stage.intro .btn.primary');
  try { await intro.waitFor({ state: 'visible', timeout: 2500 }); await intro.click(); } catch { /* no intro */ }
  await page.locator('.choice').first().click();
  await page.waitForTimeout(700);
  const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze();
  const serious = r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
  if (serious.length) console.log(JSON.stringify(serious.map((v) => ({ id: v.id, ex: v.nodes.slice(0, 3).map((x) => x.target.join(' ') + ' :: ' + (x.failureSummary || '').slice(0, 160)) })), null, 1));
  expect(serious.map((v) => v.id)).toEqual([]);
});
