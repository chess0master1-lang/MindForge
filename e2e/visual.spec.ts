declare const process: { env: Record<string, string | undefined> };
import { test } from '@playwright/test';
// Visual QA: loads a simulated 8-week history and captures every major page (light & dark). Run: npx playwright test e2e/visual.spec.ts
test.skip(!process.env.VISUAL, 'set VISUAL=1 to capture QA screenshots');
test('capture pages with simulated history', async ({ page }) => {
  page.on('dialog', (d) => d.accept());
  await page.goto('./#/gallery?demo=1&ex=matrix');
  await page.getByRole('button', { name: /Load simulated history/ }).click();
  await page.waitForTimeout(800);
  const name = test.info().project.name;
  for (const scheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme: scheme });
    for (const path of ['today', 'library', 'progress', 'research', 'settings']) {
      await page.goto('./#/' + path); await page.waitForTimeout(900);
      await page.screenshot({ path: `test-results/visual/${name}-${scheme}-${path}.png`, fullPage: path !== 'library', scale: 'css' });
    }
  }
});
