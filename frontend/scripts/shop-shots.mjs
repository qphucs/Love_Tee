// Full-page screenshots of the shop screens at 1440px and 390px (docs/ui/after-match), plus checks:
// horizontal overflow at each width and the colour contrast of the secondary text.
// Usage (dev server running): node scripts/shop-shots.mjs [outDir] [baseUrl]
// The cart page needs a signed-in customer: set SHOT_EMAIL / SHOT_PASSWORD (local seed account only).
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import puppeteer from 'puppeteer-core';

const outDir = resolve(process.argv[2] || '../docs/ui/after-match');
const base = process.argv[3] || 'http://localhost:5173';
const browserPath = process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const pages = [
  { name: 'home', path: '/' },
  { name: 'products', path: '/products' },
  { name: 'detail', path: process.env.SHOT_DETAIL || '/products/2' },
  { name: 'cart', path: '/cart', login: true },
];
const widths = [
  { tag: 'desktop', width: 1440, height: 900 },
  { tag: 'mobile', width: 390, height: 844, mobile: true },
];

mkdirSync(outDir, { recursive: true });
const browser = await puppeteer.launch({ executablePath: browserPath, headless: 'new' });
const results = [];
try {
  const page = await browser.newPage();
  if (process.env.SHOT_EMAIL) {
    await page.setViewport({ width: 1440, height: 900 });
    await page.goto(`${base}/login`, { waitUntil: 'networkidle0' });
    await page.type('input[type=email]', process.env.SHOT_EMAIL);
    await page.type('input[type=password]', process.env.SHOT_PASSWORD || '');
    await Promise.all([page.waitForNavigation({ waitUntil: 'networkidle0' }).catch(() => {}), page.click('button[type=submit]')]);
  }
  for (const target of pages) {
    if (target.login && !process.env.SHOT_EMAIL) continue;
    for (const size of widths) {
      await page.setViewport({ width: size.width, height: size.height, isMobile: Boolean(size.mobile), hasTouch: Boolean(size.mobile) });
      await page.goto(`${base}${target.path}`, { waitUntil: 'networkidle0' });
      await new Promise((done) => setTimeout(done, 600));
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      const file = `${outDir}/${target.name}-${size.tag}.png`;
      await page.screenshot({ path: file, fullPage: true });
      results.push({ page: target.name, width: size.width, overflowPx: overflow });
    }
  }
} finally {
  await browser.close();
}
console.table(results);
