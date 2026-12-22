import assert from 'node:assert/strict';
import { createServer } from 'vite';
const server = await createServer({
  server: { host: '127.0.0.1', port: 5299, strictPort: true },
});
await server.listen();
import { chromium } from 'playwright-core';
const browser = await chromium.launch({ channel: 'chrome' });
try {
  const page = await browser.newPage();
  page.setDefaultTimeout(4500);
  page.on('dialog', (d) => d.accept());
  page.on('pageerror', (e) => console.log(e.message));
  await page.goto('http://127.0.0.1:5299/scripts/fixtures/imports.html');
  await page
    .locator('input[type=file]')
    .first()
    .setInputFiles(['scripts/fixtures/synthetic-cas.pdf', 'scripts/fixtures/Groww.csv']);
  await page.getByText('synthetic-cas.pdf', { exact: true }).click();
  for (const password of ['wrong', 'synthetic']) {
    await page.locator('input[type=password]').fill(password);
    await page.getByText('Unlock locally').click();
  }
  await page.getByRole('button', { name: 'Validate & preview' }).click();
  await page.getByText('Stage transactions').waitFor();

  for (const width of [390, 1440])
    for (const theme of ['light', 'dark']) {
      await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
      await page.evaluate((t) => (document.documentElement.dataset.theme = t), theme);
      await page.waitForTimeout(450);
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width);
      if (process.env.SCREENSHOTS) await page.screenshot({ path: theme + width + '.png' });
    }
  await page.getByText('Stage transactions').click();
  await page.getByRole('button', { name: 'Validate & preview' }).click();
  await page.getByText('Stage transactions').click();
  await page.getByText('Confirm import').click();
  await page.waitForFunction(() => document.title === '3');
} finally {
  await browser.close();
  await server.close();
}
