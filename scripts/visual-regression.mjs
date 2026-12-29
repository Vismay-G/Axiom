import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright-core';

const BASE_URL = process.env.AXIOM_BASE_URL || 'http://127.0.0.1:5173/';
const OUT_DIR = process.env.AXIOM_SCREENSHOT_DIR || path.resolve('test-results/visual-regression');
const CHROME_CANDIDATES = [
  process.env.CHROME_PATH,
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
].filter(Boolean);

const executablePath = CHROME_CANDIDATES.find((p) => fs.existsSync(p));
if (!executablePath) {
  console.error('No local Chrome/Edge binary found. Set CHROME_PATH or install Playwright Chromium.');
  process.exit(1);
}

fs.mkdirSync(OUT_DIR, { recursive: true });

const results = {
  baseUrl: BASE_URL,
  outDir: OUT_DIR,
  executablePath,
  assertions: [],
  viewports: [],
  screenshots: [],
  consoleErrors: [],
  failedRequests: [],
};

function record(name, pass, detail) {
  results.assertions.push({ name, pass, detail });
  console.log(`${pass ? 'PASS' : 'FAIL'} | ${name} | ${detail}`);
}

async function shot(page, file) {
  const full = path.join(OUT_DIR, file);
  await page.waitForTimeout(350);
  await page.screenshot({ path: full, fullPage: false });
  results.screenshots.push(full);
}

async function setTheme(page, target) {
  const current = await page.evaluate(() => document.documentElement.dataset.theme || 'light');
  if (current === target) return;
  const btn = page.locator('aside[aria-label="Primary navigation"] button[aria-label*="Switch to"]').first();
  if (await btn.isVisible()) {
    await btn.click();
  } else {
    await page.locator('button[aria-label="More options"]').click();
    await page.locator(`button:has-text("Switch to ${target === 'dark' ? 'Dark' : 'Light'} Mode")`).click();
  }
  await page.mouse.move(0, 0);
  await page.waitForTimeout(250);
}

async function checkOverflowAndHeader(page, label) {
  const info = await page.evaluate(() => {
    const doc = document.documentElement;
    const bodyOverflow = doc.scrollWidth - doc.clientWidth;
    const header = document.querySelector('header');
    let headerClip = 0;
    if (header) {
      const hr = header.getBoundingClientRect();
      for (const el of header.querySelectorAll('button, a')) {
        const r = el.getBoundingClientRect();
        if (r.width === 0 || r.height === 0) continue;
        if (r.right > hr.right + 2) {
          headerClip = Math.max(headerClip, r.right - hr.right);
        }
      }
    }
    const main = document.querySelector('main');
    const mainWidth = main ? Math.round(main.getBoundingClientRect().width) : 0;
    return { bodyOverflow: Math.round(bodyOverflow), headerClip: Math.round(headerClip), mainWidth };
  });
  results.viewports.push({ label, ...info });
  record(`${label} zero body overflow`, info.bodyOverflow <= 1, `overflow=${info.bodyOverflow}px`);
  record(`${label} zero header clipping`, info.headerClip <= 2, `clip=${info.headerClip}px`);
  return info;
}

const browser = await chromium.launch({
  executablePath,
  headless: true,
  args: ['--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage'],
});

try {
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    deviceScaleFactor: 1,
  });
  const page = await context.newPage();

  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      const text = msg.text();
      if (!/favicon/i.test(text)) results.consoleErrors.push(text);
    }
  });
  page.on('response', (res) => {
    if (res.status() >= 400 && !/favicon/i.test(res.url())) {
      results.failedRequests.push(`${res.status()} ${res.url()}`);
    }
  });

  // Load app and switch directly into Terminal mode on TCS.NS
  await page.goto(BASE_URL, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('header', { timeout: 15000 });
  await page.waitForTimeout(400);
  await page.evaluate(() => {
    localStorage.setItem(
      'axiom_global_prefs_v1',
      JSON.stringify({
        theme: 'light',
        activeWorkspace: 'indian_stocks',
        experienceMode: 'terminal',
        snapshotHasSelection: true,
        sidebarExpanded: true,
        assumptionsCollapsed: false,
        watchlistPinned: false,
      }),
    );
  });
  await page.goto(BASE_URL, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('header', { timeout: 15000 });
  await page.waitForTimeout(1800);

  // Open Terminal if still in Snapshot
  const terminalTab = page.locator('header [role="tablist"][aria-label="Experience Mode"] button:has-text("Terminal")');
  if (await terminalTab.isVisible()) {
    await terminalTab.click();
    await page.waitForTimeout(600);
  }

  // Select TCS.NS via Command Palette if not already active
  const searchBtn = page.locator('button:has-text("Search or jump to")').first();
  if (await searchBtn.isVisible()) {
    await searchBtn.click();
    await page.waitForTimeout(300);
    await page.keyboard.type('TCS.NS');
    await page.waitForTimeout(900);
    const tcsHit = page.locator('[role="dialog"][aria-label="Global command palette"] button:has-text("TCS.NS")').first();
    if (await tcsHit.count()) await tcsHit.click();
    else await page.keyboard.press('Enter');
    await page.waitForTimeout(2800);
  } else {
    await page.keyboard.press('Control+k');
    await page.waitForTimeout(300);
    await page.keyboard.type('TCS.NS');
    await page.waitForTimeout(900);
    await page.keyboard.press('Enter');
    await page.waitForTimeout(2800);
  }

  // 1. Desktop 1440x900 Light & Dark Overview
  await setTheme(page, 'light');
  await checkOverflowAndHeader(page, '1440x900-light-overview');
  await shot(page, 'after_1440_light_overview_tcs.png');

  // Assert single global theme toggle
  const themeToggleCount = await page.evaluate(() => {
    const btns = Array.from(document.querySelectorAll('button')).filter((b) => {
      const al = b.getAttribute('aria-label') || '';
      const r = b.getBoundingClientRect();
      return /Switch to (Light|Dark) Mode/i.test(al) && r.width > 0 && r.height > 0;
    });
    return btns.length;
  });
  record('Single visible global theme toggle (1440px)', themeToggleCount === 1, `count=${themeToggleCount}`);

  // Assert platform shortcut label (Windows -> Ctrl K, not ⌘K)
  const shortcutInfo = await page.evaluate(() => {
    const kbds = Array.from(document.querySelectorAll('kbd'))
      .map((k) => k.textContent?.trim() || '')
      .filter(Boolean);
    const hasMacGlyph = kbds.some((t) => t.includes('⌘'));
    const hasCtrlK = kbds.some((t) => /Ctrl\s*K/i.test(t));
    return { kbds, hasMacGlyph, hasCtrlK };
  });
  record(
    'Platform-aware shortcut label (Windows)',
    !shortcutInfo.hasMacGlyph && shortcutInfo.hasCtrlK,
    `kbds=${JSON.stringify(shortcutInfo.kbds)}`,
  );

  // Assert asset class tab spacing & equal height
  const tabMetrics = await page.evaluate(() => {
    const list = document.querySelector('[role="tablist"][aria-label="Select Asset Class"]');
    if (!list) return null;
    const btns = Array.from(list.querySelectorAll('button'));
    const rects = btns.map((b) => {
      const r = b.getBoundingClientRect();
      return { text: b.textContent?.trim() || '', x: r.x, right: r.right, h: r.height, w: r.width };
    });
    const gaps = [];
    for (let i = 1; i < rects.length; i++) gaps.push(Math.round(rects[i].x - rects[i - 1].right));
    const maxGap = Math.max(...gaps);
    const minGap = Math.min(...gaps);
    const maxH = Math.max(...rects.map((r) => r.h));
    const minH = Math.min(...rects.map((r) => r.h));
    return { rects, gaps, gapSpread: maxGap - minGap, heightSpread: maxH - minH };
  });
  record(
    'Asset class tabs uniform spacing & height',
    Boolean(tabMetrics && tabMetrics.gapSpread <= 3 && tabMetrics.heightSpread <= 2),
    tabMetrics ? `gaps=${JSON.stringify(tabMetrics.gaps)} spread=${tabMetrics.gapSpread}px hSpread=${tabMetrics.heightSpread}px` : 'missing',
  );

  // Assert TCS Inspector data quality
  const inspectorText = await page.locator('aside[aria-label="Asset Inspector"]').innerText().catch(() => '');
  record(
    'TCS full legal name in Inspector',
    inspectorText.includes('Tata Consultancy Services Limited') && !inspectorText.includes('TATA CONSULTANCY SERV LT'),
    inspectorText.slice(0, 140).replace(/\n/g, ' | '),
  );
  record(
    'TCS market cap not double-divided',
    !inspectorText.includes('₹0.1 Cr') && /₹\d[\d,.]*\s*(Cr|Lakh Cr)/.test(inspectorText),
    (inspectorText.match(/Market cap[\s\S]{0,40}/i) || ['not found'])[0].replace(/\n/g, ' '),
  );
  record(
    'Honest P/E (TTM) & EPS (TTM) labels',
    inspectorText.includes('P/E (TTM)') && inspectorText.includes('EPS (TTM)'),
    `peTTM=${inspectorText.includes('P/E (TTM)')} epsTTM=${inspectorText.includes('EPS (TTM)')}`,
  );
  record(
    'No arrow clutter in Inspector price change',
    !inspectorText.includes('↗') && !inspectorText.includes('↘'),
    'checked arrows',
  );

  // Assert no duplicate Quick Access primary nav inside Research Desk sidebar
  const sidebarText = await page.locator('aside[aria-label="Workspace contextual sidebar"]').innerText().catch(() => '');
  record(
    'No duplicate Portfolio/Calendar/Ticker quick links in Research Desk sidebar',
    !(/\bPortfolio\b/.test(sidebarText) && /\bCalendar\b/.test(sidebarText) && /\bTicker\b/.test(sidebarText)),
    'checked sidebar',
  );

  // Header search hidden when sidebar search visible on desktop
  const headerSearchVisible = await page.evaluate(() => {
    const btn = document.querySelector('header button[aria-label="Search or run command"]');
    if (!btn) return false;
    const r = btn.getBoundingClientRect();
    return r.width > 0 && r.height > 0;
  });
  record('Header search hidden while sidebar search visible', !headerSearchVisible, `visible=${headerSearchVisible}`);

  // Verify More tabs dropdown is NOT vertically clipped below 2xl (1440x900)
  const moreBtn = page.locator('button[aria-haspopup="menu"]:has-text("More")').first();
  if (await moreBtn.isVisible()) {
    await moreBtn.click();
    await page.waitForTimeout(200);
    const menuCheck = await page.evaluate(() => {
      const menu = document.querySelector('[role="menu"]');
      if (!menu) return { ok: false, reason: 'no menu rendered' };
      const mr = menu.getBoundingClientRect();
      const visBtns = Array.from(menu.querySelectorAll('button')).filter(
        (b) => b.getBoundingClientRect().height >= 20,
      );
      return {
        ok: mr.height > 80 && visBtns.length >= 4 && visBtns.every((b) => b.getBoundingClientRect().bottom <= window.innerHeight),
        menuH: Math.round(mr.height),
        bottom: Math.round(mr.bottom),
        visibleItems: visBtns.length,
      };
    });
    record('More tabs dropdown unclipped at 1440px', menuCheck.ok, JSON.stringify(menuCheck));
    await page.keyboard.press('Escape');
    await page.waitForTimeout(150);
  }

  await setTheme(page, 'dark');
  await shot(page, 'after_1440_dark_overview_tcs.png');
  await setTheme(page, 'light');

  // 2. Forecast tab at 1600x900 (all 10Y fit) AND overflowing sync-scroll test at 1024x768
  await page.setViewportSize({ width: 1600, height: 900 });
  await page.waitForTimeout(350);
  const info1600 = await checkOverflowAndHeader(page, '1600x900-light-overview');
  record('Main workspace width >= 1000px at 1600px', info1600.mainWidth >= 1000, `mainWidth=${info1600.mainWidth}px`);

  await page.locator('[role="tab"]:has-text("Forecast")').first().click();
  await page.waitForTimeout(500);
  await shot(page, 'after_1600_light_forecast_tcs.png');

  await page.setViewportSize({ width: 1024, height: 768 });
  await page.waitForTimeout(350);
  const syncRes = await page.evaluate(async () => {
    const scrollers = Array.from(document.querySelectorAll('main .axiom-table-scroll'));
    if (scrollers.length < 2) return { ok: false, count: scrollers.length, max: 0 };
    const max = scrollers[0].scrollWidth - scrollers[0].clientWidth;
    if (max <= 5) return { ok: true, fitsAll: true, count: scrollers.length, max };
    const waitFrame = () => new Promise((r) => requestAnimationFrame(() => setTimeout(r, 70)));
    scrollers[0].scrollLeft = Math.min(180, max);
    scrollers[0].dispatchEvent(new Event('scroll'));
    await waitFrame();
    const fwdOk = Math.abs(scrollers[0].scrollLeft - scrollers[1].scrollLeft) <= 2 && scrollers[1].scrollLeft > 0;
    const fwd = [Math.round(scrollers[0].scrollLeft), Math.round(scrollers[1].scrollLeft)];
    scrollers[1].scrollLeft = Math.min(60, max);
    scrollers[1].dispatchEvent(new Event('scroll'));
    await waitFrame();
    const revOk = Math.abs(scrollers[0].scrollLeft - scrollers[1].scrollLeft) <= 2;
    const rev = [Math.round(scrollers[0].scrollLeft), Math.round(scrollers[1].scrollLeft)];
    return { ok: fwdOk && revOk, max: Math.round(max), fwd, rev };
  });
  record('Synchronized Forecast table scroll (bidirectional)', syncRes.ok, JSON.stringify(syncRes));

  await page.setViewportSize({ width: 1600, height: 900 });
  await page.waitForTimeout(250);
  await setTheme(page, 'dark');
  await shot(page, 'after_1600_dark_forecast_tcs.png');
  await setTheme(page, 'light');

  // 3. Prices, Notes, Portfolio, Ticker, Calendar, Mutual Funds, Crypto at 1440x900
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.locator('[role="tab"]:has-text("Prices")').first().click();
  await page.waitForTimeout(800);
  await shot(page, 'after_1440_light_prices_tcs.png');

  await page.locator('[role="tablist"][aria-label="Select Asset Class"] button:has-text("Mutual Funds")').click();
  await page.waitForTimeout(1000);
  await checkOverflowAndHeader(page, '1440x900-light-mf');
  await shot(page, 'after_1440_light_mf.png');

  await page.locator('[role="tablist"][aria-label="Select Asset Class"] button:has-text("Crypto")').click();
  await page.waitForTimeout(1000);
  await checkOverflowAndHeader(page, '1440x900-light-crypto');
  await shot(page, 'after_1440_light_crypto.png');

  // Return to Indian Stocks
  await page.locator('[role="tablist"][aria-label="Select Asset Class"] button:has-text("Indian Stocks")').click();
  await page.waitForTimeout(500);

  // Notes, Portfolio, Ticker, Calendar
  for (const [label, file] of [
    ['Notes', 'after_1440_light_notes.png'],
    ['Portfolio', 'after_1440_light_portfolio.png'],
    ['Ticker', 'after_1440_light_ticker.png'],
    ['Calendar', 'after_1440_light_calendar.png'],
  ]) {
    const btn = page.locator(`aside[aria-label="Primary navigation"] button[aria-label="${label}"]`).first();
    if (await btn.count()) {
      await btn.click();
      await page.waitForTimeout(800);
      await checkOverflowAndHeader(page, `1440x900-${label}`);
      await shot(page, file);
    }
  }

  // Return to Terminal Overview for viewport matrix
  await page.locator('aside[aria-label="Primary navigation"] button[aria-label="Terminal"], aside[aria-label="Primary navigation"] button[aria-label="Research Terminal"]').first().click();
  await page.waitForTimeout(500);
  await page.locator('[role="tab"]:has-text("Overview")').first().click().catch(() => {});

  for (const [w, h, file] of [
    [1920, 1080, 'after_1920_light_overview.png'],
    [1366, 768, 'after_1366_light_overview.png'],
    [1280, 720, 'after_1280_light_overview.png'],
    [1024, 768, 'after_1024_light_overview.png'],
  ]) {
    await page.setViewportSize({ width: w, height: h });
    await page.waitForTimeout(350);
    await checkOverflowAndHeader(page, `${w}x${h}-light`);
    await shot(page, file);
  }

  // Zoom checks at 1440x900
  await page.setViewportSize({ width: 1440, height: 900 });
  for (const z of [0.9, 1, 1.25, 1.5]) {
    await page.evaluate((zoom) => {
      document.documentElement.style.zoom = String(zoom);
    }, z);
    await page.waitForTimeout(200);
    await checkOverflowAndHeader(page, `1440x900-zoom-${Math.round(z * 100)}`);
  }
  await page.evaluate(() => {
    document.documentElement.style.zoom = '1';
  });

  // Sidebar collapse persistence across reload
  await page.locator('aside[aria-label="Primary navigation"] button[aria-label="Collapse sidebar"]').click();
  await page.waitForTimeout(300);
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForSelector('header', { timeout: 15000 });
  await page.waitForTimeout(1000);
  const stillCollapsed = (await page.locator('aside[aria-label="Workspace contextual sidebar"]').count()) === 0;
  record('Sidebar collapse persists after reload', stillCollapsed, `collapsed=${stillCollapsed}`);
  // Restore sidebar expanded for clean default state
  const expandBtn = page.locator('aside[aria-label="Primary navigation"] button[aria-label="Expand sidebar"]');
  if (await expandBtn.count()) await expandBtn.click();

  // Mobile 390x844 Light & Dark
  const mobileCtx = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
  });
  const mPage = await mobileCtx.newPage();
  mPage.on('console', (msg) => {
    if (msg.type() === 'error') {
      const text = msg.text();
      if (!/favicon/i.test(text)) results.consoleErrors.push(`[mobile] ${text}`);
    }
  });
  mPage.on('response', (res) => {
    if (res.status() >= 400 && !/favicon/i.test(res.url())) {
      results.failedRequests.push(`[mobile] ${res.status()} ${res.url()}`);
    }
  });
  await mPage.goto(BASE_URL, { waitUntil: 'domcontentloaded' });
  await mPage.waitForSelector('header', { timeout: 15000 });
  await mPage.waitForTimeout(400);
  await mPage.evaluate(() => {
    localStorage.setItem(
      'axiom_global_prefs_v1',
      JSON.stringify({
        theme: 'light',
        activeWorkspace: 'indian_stocks',
        experienceMode: 'terminal',
        snapshotHasSelection: true,
        sidebarExpanded: true,
        assumptionsCollapsed: false,
        watchlistPinned: false,
      }),
    );
  });
  await mPage.goto(BASE_URL, { waitUntil: 'domcontentloaded' });
  await mPage.waitForSelector('header', { timeout: 15000 });
  await mPage.waitForTimeout(1500);
  const mTermBtn = mPage.locator('button:has-text("Open full Terminal instead")');
  if (await mTermBtn.isVisible()) {
    await mTermBtn.click();
    await mPage.waitForTimeout(800);
  }
  await checkOverflowAndHeader(mPage, '390x844-light-mobile');
  await shot(mPage, 'after_390_light_mobile.png');
  await setTheme(mPage, 'dark');
  await checkOverflowAndHeader(mPage, '390x844-dark-mobile');
  await shot(mPage, 'after_390_dark_mobile.png');
  await mobileCtx.close();

  fs.writeFileSync(path.join(OUT_DIR, 'report.json'), JSON.stringify(results, null, 2));
  const failed = results.assertions.filter((a) => !a.pass);
  console.log(`\nSUMMARY: ${results.assertions.length - failed.length}/${results.assertions.length} assertions passed, ${results.consoleErrors.length} console errors, ${results.failedRequests.length} failed requests.`);
  if (results.consoleErrors.length) console.log('CONSOLE ERRORS:', results.consoleErrors);
  if (results.failedRequests.length) console.log('FAILED REQUESTS:', results.failedRequests);
  process.exitCode = failed.length > 0 ? 1 : 0;
} finally {
  await browser.close();
}
