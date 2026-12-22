// Run after npm run build. Local preview deliberately has no market data server.
import { chromium } from 'playwright-core';
import { preview } from 'vite';
import assert from 'node:assert/strict';
const server = await preview({ preview: { host: 'localhost', port: 4179, strictPort: true } });
const browser = await chromium.launch({ channel: 'chrome', headless: true });
try {
  const page = await browser.newPage();
  page.setDefaultTimeout(90000);
  page.on('dialog', (d) => d.accept());
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const click = (name) => page.getByRole('button', { name, exact: true }).first().click();
  await page.goto('http://localhost:4179/');
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await page.reload();
  await click('Portfolio');
  await click('Import transactions');
  const rows = ['Date,Symbol,Transaction Type,Quantity,Price,Trade ID'];
  for (let i = 0; i < 100000; i++)
    rows.push('2024-01-01,TCS,' + (i % 2 ? 'SELL' : 'BUY') + ',1,100,' + i);
  console.time('100k to preview');
  await page
    .locator('.pf input[type=file]')
    .setInputFiles({
      name: 'benchmark.csv',
      mimeType: 'text/csv',
      buffer: Buffer.from(rows.join('\n')),
    });
  await click('Validate & preview');
  await page.getByText('Confirm import · 100000').waitFor();
  console.timeEnd('100k to preview');
  console.time('Commit and show transactions');
  await click('Confirm import · 100000');
  await page.locator('.pf .line').first().waitFor();
  console.timeEnd('Commit and show transactions');
  await page.context().setOffline(true);
  await page.reload({ waitUntil: 'domcontentloaded' });
  await click('Portfolio');
  await click('Transactions');
  await page.locator('.pf .line').first().waitFor();
  assert.match(await page.locator('.pf').innerText(), /99999/);
  assert.deepEqual(errors, []);
  console.log('100k offline reload passed');
} finally {
  await browser.close();
  server.httpServer.closeAllConnections();
  server.httpServer.close();
}
