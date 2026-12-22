import assert from 'node:assert/strict';
import { createServer } from 'vite';
import { chromium } from 'playwright-core';
import { join } from 'node:path';
const dir = process.env.AXIOM_FIXTURES;
const secret = process.env.AXIOM_TEST_PASSWORD;
if (!dir || !secret) throw Error('Set AXIOM_FIXTURES and AXIOM_TEST_PASSWORD locally');
const server = await createServer({ server: { host: '127.0.0.1', port: 5298, strictPort: true } });
await server.listen();
const browser = await chromium.launch({ channel: 'chrome' });
try {
  const pdf = 'AXIOM_CAS.pdf',
    xls = 'Zerodha_TEST01.xlsx';
  for (const files of [[pdf], [xls], [xls, pdf], [pdf, xls]]) {
    const page = await browser.newPage();
    page.setDefaultTimeout(6000);
    page.on('dialog', (d) => d.accept());
    page.on('pageerror', (e) => {
      throw e;
    });
    await page.goto('http://127.0.0.1:5298/scripts/fixtures/imports.html');
    await page
      .locator('input[type=file]')
      .first()
      .setInputFiles(files.map((f) => join(dir, f)));
    for (const file of files) {
      if (file === pdf) {
        for (const password of ['incorrect', secret]) {
          await page.locator('input[type=password]').fill(password);
          await page.getByText('Unlock locally').click();
        }
        await page
          .getByText(/Detailed CAS · 6 transactions · 3 holdings/)
          .first()
          .waitFor();
        assert.equal(await page.getByText(/lines need review/).count(), 0);
      }
      await page.getByRole('button', { name: 'Validate & preview' }).click();
      const stage = page.getByRole('button', { name: /Stage transactions/ });
      await stage.waitFor();
      const body = await page.locator('body').innerText();
      if (!(await stage.isEnabled())) throw Error(body.slice(-1300));
      if (file === pdf) {
        for (const pattern of [
          /HDFCBANK\s+8\s+9\s+\+1\s+Quantity Mismatch/,
          /ITC\s+20\s+20\s+0\s+Matched/,
          /122639\s+77.5\s+77.500\s+0\s+Matched/,
        ])
          assert.match(body, pattern);
      }
      if (file === files[1]) assert.match(body, /3 duplicates prevented/);
      await stage.click();
    }
    await page.getByText('Confirm import').click();
    await page.waitForFunction((n) => document.title === String(n), files.includes(pdf) ? 6 : 3);
    const saved = await page.evaluate(() => window.saved);
    assert.equal(saved.pending.length, 0);
    const normalized = saved.rows
      .map((t) => [t.date, t.symbol, t.type, Number(t.qty), Number(t.price)])
      .sort();
    const equity = [
      ['2026-06-02', 'HDFCBANK', 'BUY', 10, 700],
      ['2026-06-04', 'ITC', 'BUY', 20, 300],
      ['2026-06-12', 'HDFCBANK', 'SELL', 2, 720],
    ];
    const fund = [
      ['2026-06-03', '122639', 'BUY', 62.5, 80],
      ['2026-06-10', '122639', 'SIP', 25, 82],
      ['2026-06-22', '122639', 'REDEMPTION', 10, 85],
    ];
    assert.deepEqual(normalized, equity.concat(files.includes(pdf) ? fund : []).sort());
    await page.locator('input[type=file]').first().setInputFiles(join(dir, files[0]));
    if (files[0] === pdf) {
      await page.locator('input[type=password]').fill(secret);
      await page.getByText('Unlock locally').click();
    }
    await page.getByText(/worksheet was already imported/).waitFor();
    assert.ok(await page.getByRole('button', { name: 'Validate & preview' }).isDisabled());
    console.log(files.join(' + '), 'passed');
    await page.close();
  }
} finally {
  await browser.close();
  await server.close();
}
