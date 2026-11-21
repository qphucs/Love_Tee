// Cart screenshot with items: signs in (local seed customer), adds two products from their detail pages, takes the
// 1440px and 390px shots, then empties the cart again so the account is left as it was found (only if it was empty).
// Usage: SHOT_EMAIL=... SHOT_PASSWORD=... node scripts/cart-shot.mjs outDir [baseUrl] [productId,productId]
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import puppeteer from 'puppeteer-core';

const outDir = resolve(process.argv[2] || '../docs/ui/after-match');
const base = process.argv[3] || 'http://localhost:5173';
const productIds = (process.argv[4] || '2,1').split(',');
mkdirSync(outDir, { recursive: true });

const clickByText = (page, text) => page.evaluate((label) => {
  const button = [...document.querySelectorAll('button, a')].find((el) => el.textContent.trim().startsWith(label) && !el.disabled);
  if (button) button.click();
  return Boolean(button);
}, text);
const pause = (ms) => new Promise((done) => setTimeout(done, ms));

const browser = await puppeteer.launch({ executablePath: process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: 'new' });
try {
  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 900 });
  await page.goto(`${base}/login`, { waitUntil: 'networkidle0' });
  await page.type('input[type=email]', process.env.SHOT_EMAIL);
  await page.type('input[type=password]', process.env.SHOT_PASSWORD || '');
  await Promise.all([page.waitForNavigation({ waitUntil: 'networkidle0' }).catch(() => {}), page.click('button[type=submit]')]);

  await page.goto(`${base}/cart`, { waitUntil: 'networkidle0' });
  const wasEmpty = await page.evaluate(() => document.body.innerText.includes('Giỏ hàng của bạn đang trống'));
  for (const id of productIds) {
    await page.goto(`${base}/products/${id}`, { waitUntil: 'networkidle0' });
    console.log(`add product ${id}:`, await clickByText(page, 'Thêm vào giỏ'));
    await pause(1200);
  }
  for (const size of [{ tag: 'desktop', width: 1440, height: 900 }, { tag: 'mobile', width: 390, height: 844, mobile: true }]) {
    await page.setViewport({ width: size.width, height: size.height, isMobile: Boolean(size.mobile), hasTouch: Boolean(size.mobile) });
    await page.goto(`${base}/cart`, { waitUntil: 'networkidle0' });
    await pause(1500);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    await page.screenshot({ path: `${outDir}/cart-${size.tag}.png`, fullPage: true });
    console.log(`cart ${size.width}px overflow: ${overflow}px`);
  }
  if (wasEmpty) {
    await page.setViewport({ width: 1440, height: 900 });
    await page.goto(`${base}/cart`, { waitUntil: 'networkidle0' });
    await clickByText(page, 'Xóa tất cả');
    await pause(600);
    console.log('confirm clear:', await clickByText(page, 'Xoá giỏ hàng'));
    await pause(1500);
    await page.goto(`${base}/cart`, { waitUntil: 'networkidle0' });
    console.log('cart empty again:', await page.evaluate(() => document.body.innerText.includes('Giỏ hàng của bạn đang trống')));
  }
} finally {
  await browser.close();
}
