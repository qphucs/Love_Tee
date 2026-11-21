import puppeteer from 'puppeteer-core';
import fs from 'fs';
import path from 'path';

const CHROME_PATH = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const BASE_URL = 'http://localhost:5173';
const API_URL = 'http://localhost:8080/api/v1';

const targetDir = process.argv[2] ? path.resolve(process.argv[2]) : path.resolve('../docs/ui/before');

if (!fs.existsSync(targetDir)) {
  fs.mkdirSync(targetDir, { recursive: true });
}

async function loginApi(email, password) {
  const res = await fetch(`${API_URL}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  const data = await res.json();
  if (!data.success) throw new Error(`Login failed for ${email}: ${JSON.stringify(data)}`);
  return data.data;
}

const VIEWPORTS = [
  { name: 'desktop', width: 1440, height: 900, isMobile: false },
  { name: 'mobile', width: 375, height: 812, isMobile: true },
];

async function run() {
  console.log(`Target directory: ${targetDir}`);
  const customerSession = await loginApi('cus1@gmail.com', '123456');
  const adminSession = await loginApi('admin@lovetee.com', '123456');
  const staffSession = await loginApi('pos1@lovetee.com', '123456');

  // ensure customer has an item in cart
  try {
    await fetch(`${API_URL}/cart/items`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${customerSession.accessToken}`,
      },
      body: JSON.stringify({ variantId: 1, quantity: 1 }),
    });
  } catch (e) {
    console.log('Cart item addition notice:', e.message);
  }

  const browser = await puppeteer.launch({
    executablePath: CHROME_PATH,
    headless: true,
    args: ['--no-sandbox', '--disable-setuid-sandbox'],
  });

  const pagesToCapture = [
    // Shop
    { name: 'shop-home', path: '/', role: 'guest' },
    { name: 'shop-products', path: '/products', role: 'guest' },
    { name: 'shop-product-detail', path: '/products/1', role: 'guest' },
    { name: 'shop-cart', path: '/cart', role: 'customer' },
    { name: 'shop-checkout', path: '/checkout', role: 'customer' },
    { name: 'shop-loveday', path: '/loveday', role: 'customer' },
    { name: 'shop-orders', path: '/orders', role: 'customer' },
    // Admin
    { name: 'admin-dashboard', path: '/admin', role: 'admin' },
    { name: 'admin-invoices', path: '/admin/invoices', role: 'admin' },
    { name: 'admin-products', path: '/admin/products', role: 'admin' },
    { name: 'admin-product-form', path: '/admin/products/add', role: 'admin' },
    { name: 'admin-inventory', path: '/admin/inventory', role: 'admin' },
    { name: 'admin-customers', path: '/admin/customers', role: 'admin' },
    { name: 'admin-vouchers', path: '/admin/vouchers', role: 'admin' },
    { name: 'admin-milestones', path: '/admin/milestones', role: 'admin' },
    // Staff
    { name: 'staff-pos', path: '/staff/pos', role: 'staff' },
    { name: 'staff-invoices', path: '/staff/invoices', role: 'staff' },
  ];

  for (const vp of VIEWPORTS) {
    console.log(`\n=== Capturing for ${vp.name} (${vp.width}x${vp.height}) ===`);
    const page = await browser.newPage();
    await page.setViewport({
      width: vp.width,
      height: vp.height,
      deviceScaleFactor: vp.isMobile ? 2 : 1,
      isMobile: vp.isMobile,
      hasTouch: vp.isMobile,
    });

    for (const item of pagesToCapture) {
      // Setup session
      let session = null;
      if (item.role === 'customer') session = customerSession;
      else if (item.role === 'admin') session = adminSession;
      else if (item.role === 'staff') session = staffSession;

      // Navigate to blank to set storage
      await page.goto(`${BASE_URL}/`, { waitUntil: 'domcontentloaded' });
      await page.evaluate((sess) => {
        if (sess) {
          localStorage.setItem('lovetee_access_token', sess.accessToken);
          localStorage.setItem('lovetee_refresh_token', sess.refreshToken);
          localStorage.setItem('lovetee_user', JSON.stringify(sess.user));
        } else {
          localStorage.removeItem('lovetee_access_token');
          localStorage.removeItem('lovetee_refresh_token');
          localStorage.removeItem('lovetee_user');
        }
      }, session);

      const targetUrl = `${BASE_URL}${item.path}`;
      process.stdout.write(`Capturing ${item.name}-${vp.name}... `);

      try {
        await page.goto(targetUrl, { waitUntil: 'networkidle2', timeout: 15000 });
      } catch {
        // networkidle2 might timeout if there are long polls or animations, wait 2s instead
      }
      await new Promise(r => setTimeout(r, 1500));

      const filename = path.join(targetDir, `${item.name}-${vp.name}.png`);
      await page.screenshot({ path: filename, fullPage: false });
      console.log(`Done -> ${path.basename(filename)}`);
    }

    await page.close();
  }

  await browser.close();
  console.log('\nAll screenshots captured successfully!');
}

run().catch((err) => {
  console.error('Screenshot error:', err);
  process.exit(1);
});
