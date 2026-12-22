import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const browser = await chromium.launch({ channel: 'chrome', headless: true });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
const errors = [];
page.setDefaultTimeout(7000);
page.on('pageerror', (err) => {
  errors.push(err.message);
  console.error(err.message);
});
page.on('dialog', (d) => d.accept());
const click = (name) => page.getByRole('button', { name, exact: true }).first().click();
const pf = page.locator('.pf');
const shot = (k) => page.screenshot({ path: join(tmpdir(), 'portfolio-' + k + '.png') });
const pause = (ms) => page.waitForTimeout(ms);
async function check() {
  await pause(200);
  const overflow = await pf.evaluate((el) => [
    el.getBoundingClientRect().right > innerWidth + 1,
    document.documentElement.scrollWidth > innerWidth,
    ...Array.from(el.querySelectorAll('nav,header,.kpi,.stats,section,.charts,.pair')).map(
      (n) => n.scrollWidth > n.clientWidth + 2,
    ),
  ]);
  assert.equal(overflow.some(Boolean), false, 'Overflow at ' + page.viewportSize().width);
  assert(
    await pf
      .locator('nav button')
      .evaluateAll((nodes) =>
        nodes.every((x) => x.clientHeight < 50 && x.scrollWidth <= x.clientWidth + 1),
      ),
  );
}
try {
  await page.goto('http://localhost:5173/');
  await click('Portfolio');
  await pf.getByText('Your investments, in one place.').waitFor();
  await pause(300);
  await shot('welcome');
  await click('Import transactions');
  await pf.locator('input[type=file]').setInputFiles('docs/portfolio-fictional.csv');
  await click('Validate & preview');
  await pf.getByText('Stage transactions · 6').waitFor();
  for (const mode of ['Light', 'Dark']) {
    await click('Switch to ' + mode + ' Mode');
    await pause(600);
    for (const width of [360, 390, 1440]) {
      await page.setViewportSize({ width, height: width === 1440 ? 900 : 844 });
      await pf.locator('.import-preview').scrollIntoViewIfNeeded();
      await check();
      if (width < 500)
        assert(
          await pf
            .locator('.import-preview')
            .evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
        );
      await shot('review' + mode + width);
    }
  }
  await pf.getByText('Stage transactions · 6').click();
  await pf.getByText('Confirm import · 1').click();
  await click('Overview');
  await page.waitForFunction(
    () =>
      document.querySelector('.pf .kpi') &&
      !document.querySelector('.pf').innerText.includes('Refreshing'),
    null,
    { timeout: 30000 },
  );
  await pause(500);
  console.log((await pf.innerText()).slice(0, 450));
  await click('Hide values');
  await pf.getByRole('button', { name: 'Show values' }).waitFor();
  assert(!/₹|0\.00001234/.test(await pf.innerText()));
  await click('Show values');
  await pf.getByRole('button', { name: 'Hide values' }).waitFor();
  await page.reload();
  await click('Portfolio');
  await pf.locator('.kpi').waitFor();
  for (const mode of ['Light', 'Dark']) {
    await click('Switch to ' + mode + ' Mode');
    await pause(750);
    for (const width of [1440, 390, 360, 430, 768, 1024, 1366, 1920, 2560]) {
      await page.setViewportSize({ width, height: width < 500 ? 844 : 900 });
      await click('Overview');
      await page.evaluate(() => window.scrollTo(0, 0));
      await check();
      await pf.locator('.kpi b').evaluateAll((nodes) => {
        const examples = ['₹12.50', '₹1,28,540.00', '₹12,45,67,890.00', '$44,956.86'];
        nodes.forEach((n, i) => {
          n.dataset.previous = n.textContent;
          n.textContent = examples[i];
        });
      });
      await check();
      await pf.locator('.kpi b').evaluateAll((nodes) =>
        nodes.forEach((n) => {
          n.textContent = n.dataset.previous;
        }),
      );
      if ([390, 1440].includes(width)) await shot(mode + width);
      await click('Holdings');
      await check();
      if ([390, 1440].includes(width)) {
        await pf.locator('button:visible').filter({ hasText: 'TCS' }).first().click();
        await pf.locator('dialog').waitFor();
        await check();
        await shot('drawer' + mode + width);
        await click('Close');
      }
      for (const name of ['Transactions', 'Performance', 'Import']) {
        await click(name);
        await check();
      }
      await click('Add Transaction');
      await check();
      if ([390, 1440].includes(width)) await shot('entry' + mode + width);
      await click('Close');
    }
  }
  await click('Valuation');
  await click('Portfolio');
  await click('Portfolio options');
  const xlsx = page.waitForEvent('download', { timeout: 14000 });
  await click('Export Excel');
  await xlsx;
  await click('Portfolio options');
  await click('Backup portfolio');
  await pf.locator('input[type=password]').fill('temporary-check');
  const download = page.waitForEvent('download');
  await click('Download encrypted backup');
  const path = await (await download).path();
  await click('Portfolio options');
  await click('Restore backup');
  await pf.locator('input[type=file]:visible').last().setInputFiles(path);
  await pf.locator('input[type=password]').fill('temporary-check');
  await click('Verify & preview');
  await click('Restore portfolio');
  await pf.locator('dialog').waitFor({ state: 'hidden' });
  await click('Add Transaction');
  await pf.getByLabel('Symbol', { exact: true }).fill('INFY');
  await pf.getByLabel('Quantity', { exact: true }).fill('5');
  await pf.getByLabel('Price per unit').fill('12.50');
  await click('Save & add another');
  await pf
    .getByRole('dialog', { name: 'Add transaction' })
    .getByLabel('Quantity', { exact: true })
    .fill('7');
  await click('Save transaction');
  await click('Transactions');
  await pf.getByText('BUY INFY', { exact: false }).nth(1).waitFor();
  await click('Holdings');
  assert.match(await pf.innerText(), /INFY[\s\S]*?\b12\b/);
  await click('Add Transaction');
  await pause(250);
  await page.keyboard.press('Escape');
  await pf.locator('dialog').waitFor({ state: 'hidden' });
  await click('Import');
  await pf.locator('input[type=file]').setInputFiles('docs/portfolio-fictional.csv');
  await click('Validate & preview');
  await pf.getByText('Duplicate 6', { exact: true }).waitFor();
  await click('Change file');
  await click('Undo batch');
  await pf.getByText('BUY INFY', { exact: false }).first().waitFor();
  await page.setViewportSize({ width: 390, height: 844 });
  await click('Expand navigation sidebar');
  await click('Valuation');
  await page.locator('[aria-label="Mobile navigation"]').waitFor({ state: 'hidden' });
  await click('Expand navigation sidebar');
  await click('Portfolio');
  await pf.getByText('BUY INFY', { exact: false }).first().waitFor();
  await click('Add Transaction');
  await pause(300);
  await page.goBack();
  await pf.locator('dialog').waitFor({ state: 'hidden' });
  assert.deepEqual(errors, []);
  console.log('Portfolio browser checks passed');
} catch (e) {
  await shot('failed');
  console.log((await page.locator('body').innerText()).slice(-950));
  throw e;
} finally {
  await browser.close();
}
