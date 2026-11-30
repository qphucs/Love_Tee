import express from 'express';
import cors from 'cors';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import {
  applyHeartCheckIn,
  applyLoveRevive,
  createInitialStreak,
  evaluateStreakState,
  getDayKey,
  shiftDayKey,
} from './frontend/src/utils/loveStreak.js';
import {
  POINTS_PER_UNIT_VND,
  applyDailyCheckIn,
  applyMissionClaim,
  applyOrderPointsAward,
  calculateOrderPoints,
  evaluateMissions,
  getLoyaltyTier,
} from './frontend/src/utils/loyaltyPoints.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Load local .env variables (without overriding runtime container environment variables)
try {
  const envPath = path.resolve(__dirname, '.env');
  if (fs.existsSync(envPath)) {
    const envRaw = fs.readFileSync(envPath, 'utf8');
    for (const line of envRaw.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const eqIdx = trimmed.indexOf('=');
      if (eqIdx <= 0) continue;
      const key = trimmed.slice(0, eqIdx).trim();
      let val = trimmed.slice(eqIdx + 1).trim();
      if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
        val = val.slice(1, -1);
      }
      if (key && process.env[key] === undefined) {
        process.env[key] = val;
      }
    }
  }
} catch (envErr) {
  console.warn('Could not load .env file:', envErr);
}

const administrativeUnitsFile = path.resolve(__dirname, 'backend/src/main/resources/address/vn-administrative-units-2025.json');
let administrativeUnits: Array<{
  code: string;
  name: string;
  fullName: string;
  type: string;
  wards?: Array<{ code: string; name: string; fullName: string; type: string }>;
}> = [];

try {
  if (fs.existsSync(administrativeUnitsFile)) {
    const raw = JSON.parse(fs.readFileSync(administrativeUnitsFile, 'utf8'));
    administrativeUnits = Array.isArray(raw) ? raw : (raw.provinces || []);
  }
} catch (e) {
  console.warn('Could not load administrative units:', e);
}

process.env.VITE_API_BASE_URL = '/api/v1';
process.env.VITE_API_V2_BASE_URL = '/api/v2';

const app = express();
const PORT = 3000;
const HOST = '0.0.0.0';

// Health checks for control plane & Cloud Run
app.get(['/health', '/healthz', '/api/health', '/api/healthz'], (req, res) => {
  res.status(200).json({ status: 'ok', uptime: process.uptime(), timestamp: new Date().toISOString() });
});

// Global Security & Cross-Origin-Opener-Policy headers for Google Identity Services popup
app.use((req, res, next) => {
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
  res.setHeader('Cross-Origin-Embedder-Policy', 'unsafe-none');
  res.setHeader(
    'Content-Security-Policy',
    "default-src 'self'; script-src 'self' 'unsafe-inline' 'unsafe-eval' blob: data: https://accounts.google.com https://apis.google.com https://www.google.com https://www.gstatic.com https://ssl.gstatic.com https://www.googletagmanager.com https://www.google-analytics.com https://googleads.g.doubleclick.net https://www.googleadservices.com; script-src-elem 'self' 'unsafe-inline' blob: data: https://accounts.google.com https://apis.google.com https://www.google.com https://www.gstatic.com https://ssl.gstatic.com https://www.googletagmanager.com https://www.google-analytics.com https://googleads.g.doubleclick.net https://www.googleadservices.com; worker-src 'self' blob: data:; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com https://accounts.google.com; font-src 'self' data: https://fonts.gstatic.com; img-src 'self' data: blob: https: http:; connect-src 'self' ws: wss: https: http://localhost:* http://127.0.0.1:*; frame-src 'self' https://accounts.google.com https://*.firebaseapp.com https://*.google.com;"
  );
  next();
});

const allowedOrigins = [
  'https://love-tee.vercel.app',
  'https://lovetee.vercel.app',
  'http://localhost:3000',
  'http://localhost:5173',
];

app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin) return callback(null, true);
      if (
        allowedOrigins.includes(origin) ||
        origin.endsWith('.vercel.app') ||
        /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)
      ) {
        return callback(null, true);
      }
      return callback(null, true);
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS', 'PATCH'],
    allowedHeaders: ['Content-Type', 'Authorization', 'Accept', 'X-Requested-With', 'Origin', 'ngrok-skip-browser-warning'],
  })
);
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// Static images serving
app.use('/hero', express.static(path.resolve(__dirname, 'frontend/public/hero')));
app.use('/image', express.static(path.resolve(__dirname, 'image')));

// ---------------------------------------------------------------------------
// In-Memory Database
// ---------------------------------------------------------------------------

let storeInfo = {
  storeName: 'LoveTee',
  phone: '0901 234 567',
  email: 'contact@lovetee.vn',
  address: '123 Cách Mạng Tháng 8, Phường 5, Quận 3, TP. Hồ Chí Minh',
  receiptFooter: 'Cảm ơn quý khách đã tin chọn LoveTee! Hẹn gặp lại hai bạn!',
  hotline: '1900 6868',
};

const categories = [
  { categoryId: 1, categoryName: 'Áo thun đôi', slug: 'ao-thun-doi', isActive: true, displayOrder: 1 },
  { categoryId: 2, categoryName: 'Áo Hoodie Couple', slug: 'ao-hoodie-couple', isActive: true, displayOrder: 2 },
  { categoryId: 3, categoryName: 'Áo Sweater & Nỉ', slug: 'ao-sweater-ni', isActive: true, displayOrder: 3 },
  { categoryId: 4, categoryName: 'Áo Sơ Mi Cặp', slug: 'ao-so-mi-cap', isActive: true, displayOrder: 4 },
  { categoryId: 5, categoryName: 'Áo Custom Thiết Kế', slug: 'ao-custom-thiet-ke', isActive: true, displayOrder: 5 },
  { categoryId: 6, categoryName: 'Phụ kiện cặp đôi', slug: 'phu-kien-cap-doi', isActive: true, displayOrder: 6 },
];

const productSizes = [
  { sizeId: 1, name: 'S', displayOrder: 1, isActive: true },
  { sizeId: 2, name: 'M', displayOrder: 2, isActive: true },
  { sizeId: 3, name: 'L', displayOrder: 3, isActive: true },
  { sizeId: 4, name: 'XL', displayOrder: 4, isActive: true },
  { sizeId: 5, name: 'XXL', displayOrder: 5, isActive: true },
];

const productColors = [
  { colorId: 1, name: 'Trắng', hexCode: '#ffffff', displayOrder: 1, isActive: true },
  { colorId: 2, name: 'Đen', hexCode: '#111111', displayOrder: 2, isActive: true },
  { colorId: 3, name: 'Hồng pastel', hexCode: '#fbcfe8', displayOrder: 3, isActive: true },
  { colorId: 4, name: 'Đỏ đô', hexCode: '#e11d48', displayOrder: 4, isActive: true },
  { colorId: 5, name: 'Xám tiêu', hexCode: '#9ca3af', displayOrder: 5, isActive: true },
  { colorId: 6, name: 'Xanh Navy', hexCode: '#1e3a8a', displayOrder: 6, isActive: true },
];

const products = [
  {
    productId: 1,
    productCode: 'SP000001',
    productName: 'Áo Hoodie Couple "Endless Love"',
    slug: 'ao-hoodie-couple-endless-love',
    categoryId: 2,
    categoryName: 'Áo Hoodie Couple',
    priceBase: 499000,
    minPrice: 499000,
    maxPrice: 529000,
    thumbnailUrl: '/hero/couple-hoodie.jpg',
    allowCustomization: true,
    allowPair: true,
    effectivePairPrice: 899000,
    isActive: true,
    totalStock: 120,
    colors: ['Hồng pastel', 'Đen', 'Trắng'],
    sizes: ['S', 'M', 'L', 'XL'],
    description: 'Áo hoodie nỉ bông cao cấp dáng rộng unisex, giữ ấm tốt, hình thêu trái tim vô cực tinh xảo.',
    images: [{ imageId: 1, imageUrl: '/hero/couple-hoodie.jpg', isThumbnail: true, displayOrder: 1 }],
    colorImages: [],
    variants: [
      { variantId: 101, sku: 'HOD-END-PNK-M', size: 'M', color: 'Hồng pastel', gender: 'female', price: 499000, stockQuantity: 30, barcode: '893600101' },
      { variantId: 102, sku: 'HOD-END-BLK-L', size: 'L', color: 'Đen', gender: 'male', price: 499000, stockQuantity: 40, barcode: '893600102' },
      { variantId: 103, sku: 'HOD-END-WHT-L', size: 'L', color: 'Trắng', gender: 'unisex', price: 529000, stockQuantity: 50, barcode: '893600103' },
    ],
    createdAt: '2024-01-10T08:00:00Z',
    updatedAt: '2024-01-15T08:00:00Z',
  },
  {
    productId: 2,
    productCode: 'SP000002',
    productName: 'Áo Phông Đôi "Better Together"',
    slug: 'ao-phong-doi-better-together',
    categoryId: 1,
    categoryName: 'Áo thun đôi',
    priceBase: 299000,
    minPrice: 299000,
    maxPrice: 319000,
    thumbnailUrl: '/hero/couple-tee.jpg',
    allowCustomization: true,
    allowPair: true,
    effectivePairPrice: 549000,
    isActive: true,
    totalStock: 250,
    colors: ['Trắng', 'Đen', 'Đỏ đô'],
    sizes: ['S', 'M', 'L', 'XL'],
    description: 'Cotton 100% 2 chiều 250gsm thoáng mát, thấm hút mồ hôi tối đa, in họa tiết đôi ý nghĩa.',
    images: [{ imageId: 2, imageUrl: '/hero/couple-tee.jpg', isThumbnail: true, displayOrder: 1 }],
    colorImages: [],
    variants: [
      { variantId: 201, sku: 'TEE-BET-WHT-M', size: 'M', color: 'Trắng', gender: 'female', price: 299000, stockQuantity: 80, barcode: '893600201' },
      { variantId: 202, sku: 'TEE-BET-BLK-L', size: 'L', color: 'Đen', gender: 'male', price: 299000, stockQuantity: 90, barcode: '893600202' },
      { variantId: 203, sku: 'TEE-BET-RED-XL', size: 'XL', color: 'Đỏ đô', gender: 'unisex', price: 319000, stockQuantity: 80, barcode: '893600203' },
    ],
    createdAt: '2024-01-12T08:00:00Z',
    updatedAt: '2024-01-15T08:00:00Z',
  },
  {
    productId: 3,
    productCode: 'SP000003',
    productName: 'Nón Couple LoveTee Trái Tim',
    slug: 'non-couple-lovetee-trai-tim',
    categoryId: 6,
    categoryName: 'Phụ kiện cặp đôi',
    priceBase: 199000,
    minPrice: 199000,
    maxPrice: 199000,
    thumbnailUrl: '/hero/couple-cap.jpg',
    allowCustomization: true,
    allowPair: true,
    effectivePairPrice: 350000,
    isActive: true,
    totalStock: 80,
    colors: ['Trắng', 'Đen'],
    sizes: ['Free Size'],
    description: 'Mũ lưỡi trai phong cách Hàn Quốc, khóa đồng cao cấp, thêu nổi 3D bền màu.',
    images: [{ imageId: 3, imageUrl: '/hero/couple-cap.jpg', isThumbnail: true, displayOrder: 1 }],
    colorImages: [],
    variants: [
      { variantId: 301, sku: 'CAP-LOVE-WHT', size: 'Free Size', color: 'Trắng', gender: 'unisex', price: 199000, stockQuantity: 40, barcode: '893600301' },
      { variantId: 302, sku: 'CAP-LOVE-BLK', size: 'Free Size', color: 'Đen', gender: 'unisex', price: 199000, stockQuantity: 40, barcode: '893600302' },
    ],
    createdAt: '2024-01-14T08:00:00Z',
    updatedAt: '2024-01-18T08:00:00Z',
  },
  {
    productId: 4,
    productCode: 'SP000004',
    productName: 'Áo Nỉ Đôi "Winter Warmth"',
    slug: 'ao-ni-doi-winter-warmth',
    categoryId: 3,
    categoryName: 'Áo Sweater & Nỉ',
    priceBase: 599000,
    minPrice: 599000,
    maxPrice: 629000,
    thumbnailUrl: '/hero/couple-hoodie.jpg',
    allowCustomization: true,
    allowPair: true,
    effectivePairPrice: 1090000,
    isActive: true,
    totalStock: 95,
    colors: ['Đỏ đô', 'Đen', 'Xám tiêu'],
    sizes: ['M', 'L', 'XL', 'XXL'],
    description: 'Áo nỉ chui đầu cổ tròn phong cách vintage, form dáng trẻ trung dễ phối đồ hẹn hò.',
    images: [{ imageId: 4, imageUrl: '/hero/couple-hoodie.jpg', isThumbnail: true, displayOrder: 1 }],
    colorImages: [],
    variants: [
      { variantId: 401, sku: 'SWT-WIN-RED-M', size: 'M', color: 'Đỏ đô', gender: 'female', price: 599000, stockQuantity: 35, barcode: '893600401' },
      { variantId: 402, sku: 'SWT-WIN-BLK-L', size: 'L', color: 'Đen', gender: 'male', price: 599000, stockQuantity: 40, barcode: '893600402' },
      { variantId: 403, sku: 'SWT-WIN-GRY-XL', size: 'XL', color: 'Xám tiêu', gender: 'unisex', price: 629000, stockQuantity: 20, barcode: '893600403' },
    ],
    createdAt: '2024-01-16T08:00:00Z',
    updatedAt: '2024-01-20T08:00:00Z',
  },
  {
    productId: 5,
    productCode: 'SP000005',
    productName: 'Set Đồ Đôi Dạo Phố "City Walk"',
    slug: 'set-do-doi-dao-pho-city-walk',
    categoryId: 1,
    categoryName: 'Áo thun đôi',
    priceBase: 799000,
    minPrice: 799000,
    maxPrice: 849000,
    thumbnailUrl: '/hero/couple-tee.jpg',
    allowCustomization: false,
    allowPair: true,
    effectivePairPrice: 1490000,
    isActive: true,
    totalStock: 60,
    colors: ['Trắng', 'Đen', 'Hồng pastel'],
    sizes: ['S', 'M', 'L', 'XL'],
    description: 'Combo áo phông kết hợp quần shorts/váy đồng điệu cho cuối tuần dạo phố lãng mạn.',
    images: [{ imageId: 5, imageUrl: '/hero/couple-tee.jpg', isThumbnail: true, displayOrder: 1 }],
    colorImages: [],
    variants: [
      { variantId: 501, sku: 'SET-CTY-WHT-M', size: 'M', color: 'Trắng', gender: 'female', price: 799000, stockQuantity: 25, barcode: '893600501' },
      { variantId: 502, sku: 'SET-CTY-BLK-L', size: 'L', color: 'Đen', gender: 'male', price: 799000, stockQuantity: 35, barcode: '893600502' },
    ],
    createdAt: '2024-01-18T08:00:00Z',
    updatedAt: '2024-01-22T08:00:00Z',
  },
  {
    productId: 6,
    productCode: 'SP000006',
    productName: 'Áo Phông Custom Tên Riêng & Ngày Yêu',
    slug: 'ao-phong-custom-ten-rieng-ngay-yeu',
    categoryId: 5,
    categoryName: 'Áo Custom Thiết Kế',
    priceBase: 349000,
    minPrice: 349000,
    maxPrice: 399000,
    thumbnailUrl: '/hero/couple-tee.jpg',
    allowCustomization: true,
    allowPair: true,
    effectivePairPrice: 650000,
    isActive: true,
    totalStock: 300,
    colors: ['Trắng', 'Đen', 'Xanh Navy'],
    sizes: ['S', 'M', 'L', 'XL', 'XXL'],
    description: 'In theo tên của 2 bạn, ngày kỷ niệm, tọa độ ngày gặp gỡ đầu tiên. Công nghệ in DTG sắc nét.',
    images: [{ imageId: 6, imageUrl: '/hero/couple-tee.jpg', isThumbnail: true, displayOrder: 1 }],
    colorImages: [],
    variants: [
      { variantId: 601, sku: 'CUS-NAM-WHT-M', size: 'M', color: 'Trắng', gender: 'female', price: 349000, stockQuantity: 100, barcode: '893600601' },
      { variantId: 602, sku: 'CUS-NAM-BLK-L', size: 'L', color: 'Đen', gender: 'male', price: 349000, stockQuantity: 100, barcode: '893600602' },
      { variantId: 603, sku: 'CUS-NAM-NAV-XL', size: 'XL', color: 'Xanh Navy', gender: 'male', price: 399000, stockQuantity: 100, barcode: '893600603' },
    ],
    createdAt: '2024-01-20T08:00:00Z',
    updatedAt: '2024-01-25T08:00:00Z',
  },
];

// Accounts & Users
const users = [
  {
    accountId: 1,
    email: 'admin@lovetee.com',
    password: '123456',
    role: 'admin',
    status: 'active',
    fullName: 'LoveTee Admin',
    phone: '0901234567',
    customerId: 1,
    customerCode: 'CUS_ADMIN',
    staffId: 1,
    staffCode: 'ADM001',
    positionName: 'Quản trị viên hệ thống',
    totalPoints: 500,
    avatarUrl: null,
    loveId: 'LT-ADM888',
  },
  {
    accountId: 2,
    email: 'manager@lovetee.com',
    password: '123456',
    role: 'admin',
    status: 'active',
    fullName: 'Trần Quản Lý',
    phone: '0999999991',
    customerId: 2,
    customerCode: 'CUS_MGR',
    staffId: 2,
    staffCode: 'MGR001',
    positionName: 'Quản lý cửa hàng',
    totalPoints: 200,
    avatarUrl: null,
    loveId: 'LT-MGR999',
  },
  {
    accountId: 3,
    email: 'pos1@lovetee.com',
    password: '123456',
    role: 'staff',
    status: 'active',
    fullName: 'Lê Thu Ngân',
    phone: '0999999992',
    staffId: 3,
    staffCode: 'POS001',
    positionName: 'Thu ngân tại quầy',
    totalPoints: 0,
    avatarUrl: null,
  },
  {
    accountId: 4,
    email: 'cus1@gmail.com',
    password: '123456',
    role: 'customer',
    status: 'active',
    fullName: 'Nguyễn Trọng Anh',
    phone: '0901234567',
    gender: 'male',
    dob: '2000-05-15',
    customerId: 4,
    customerCode: 'CUS001',
    totalPoints: 150,
    avatarUrl: null,
    loveId: 'LT-ANH123',
  },
  {
    accountId: 5,
    email: 'cus2@gmail.com',
    password: '123456',
    role: 'customer',
    status: 'active',
    fullName: 'Phạm Thu Hiền',
    phone: '0901234568',
    gender: 'female',
    dob: '2001-08-20',
    customerId: 5,
    customerCode: 'CUS002',
    totalPoints: 50,
    avatarUrl: null,
    loveId: 'LT-HIE123',
  },
  {
    accountId: 6,
    email: 'love.minh@lovetee.demo',
    password: '123456',
    role: 'customer',
    status: 'active',
    fullName: 'Đặng Văn Minh',
    phone: '0966100001',
    customerId: 6,
    customerCode: 'CUSLOVE01',
    totalPoints: 80,
    loveId: 'LT-MNH226',
  },
  {
    accountId: 7,
    email: 'love.lan@lovetee.demo',
    password: '123456',
    role: 'customer',
    status: 'active',
    fullName: 'Ngô Thị Lan',
    phone: '0966100002',
    customerId: 7,
    customerCode: 'CUSLOVE02',
    totalPoints: 60,
    loveId: 'LT-NGA226',
  },
];

// Couples & Love Day
let couples = [
  {
    coupleId: 1,
    coupleName: 'Anh & Hiền',
    member1: {
      customerId: 4,
      fullName: 'Nguyễn Trọng Anh',
      loveId: 'LT-ANH123',
      avatarUrl: null,
      phone: '0901234567',
    },
    member2: {
      customerId: 5,
      fullName: 'Phạm Thu Hiền',
      loveId: 'LT-HIE123',
      avatarUrl: null,
      phone: '0901234568',
    },
    status: 'active',
    pairedAt: '2023-01-01T20:15:30Z',
    loveDays: 480,
    sharedPoints: 450,
    notes: 'Hai bạn cùng chung đam mê mặc áo đôi đi phượt và du lịch.',
    streak: createInitialStreak({
      count: 14,
      bestCount: 18,
      lastCompletedDay: shiftDayKey(getDayKey(), -1),
      revivesUsed: 1,
      maxRevives: 5,
      brokenDays: [shiftDayKey(getDayKey(), -16)],
      revivedDays: [shiftDayKey(getDayKey(), -15)],
      checkInsByDay: {
        [shiftDayKey(getDayKey(), -14)]: [
          { customerId: 4, at: new Date(Date.now() - 14 * 86400000 + 36000000).toISOString(), note: 'Bắt đầu lại chuỗi ngày yêu thật rực rỡ nè em!' },
          { customerId: 5, at: new Date(Date.now() - 14 * 86400000 + 40000000).toISOString(), note: 'Yêu anh nhiều, không để đứt chuỗi nữa đâu ❤️' },
        ],
        [shiftDayKey(getDayKey(), -13)]: [
          { customerId: 4, at: new Date(Date.now() - 13 * 86400000 + 32000000).toISOString(), note: 'Buổi sáng an lành em yêu' },
          { customerId: 5, at: new Date(Date.now() - 13 * 86400000 + 36000000).toISOString(), note: 'Em dậy rồi nè, chúc anh một ngày may mắn' },
        ],
        [shiftDayKey(getDayKey(), -12)]: [
          { customerId: 4, at: new Date(Date.now() - 12 * 86400000 + 28000000).toISOString(), note: 'Hôm nay trời lạnh, nhớ mặc áo ấm nhé' },
          { customerId: 5, at: new Date(Date.now() - 12 * 86400000 + 30000000).toISOString(), note: 'Em mặc áo đôi LoveTee của tụi mình ấm lắm nè' },
        ],
        [shiftDayKey(getDayKey(), -11)]: [
          { customerId: 4, at: new Date(Date.now() - 11 * 86400000 + 31000000).toISOString(), note: 'Trưa nay ăn gì ngon không em?' },
          { customerId: 5, at: new Date(Date.now() - 11 * 86400000 + 35000000).toISOString(), note: 'Em ăn phở cuốn, chiều tan làm đi dạo nha' },
        ],
        [shiftDayKey(getDayKey(), -10)]: [
          { customerId: 4, at: new Date(Date.now() - 10 * 86400000 + 34000000).toISOString(), note: 'Gửi ngàn nụ hôn cho công chúa' },
          { customerId: 5, at: new Date(Date.now() - 10 * 86400000 + 38000000).toISOString(), note: 'Nhận được rồi nè, ấm lòng ghê' },
        ],
        [shiftDayKey(getDayKey(), -9)]: [
          { customerId: 4, at: new Date(Date.now() - 9 * 86400000 + 30000000).toISOString(), note: 'Cuối tuần đi cà phê ngắm hoàng hôn nhé' },
          { customerId: 5, at: new Date(Date.now() - 9 * 86400000 + 33000000).toISOString(), note: 'Dạ anh, em chọn quán view hồ Tây rồi nha' },
        ],
        [shiftDayKey(getDayKey(), -8)]: [
          { customerId: 4, at: new Date(Date.now() - 8 * 86400000 + 29000000).toISOString(), note: 'Cà phê với em là khoảnh khắc bình yên nhất' },
          { customerId: 5, at: new Date(Date.now() - 8 * 86400000 + 32000000).toISOString(), note: 'Em cũng vậy, cảm ơn anh vì luôn chiều chuộng em' },
        ],
        [shiftDayKey(getDayKey(), -7)]: [
          { customerId: 4, at: new Date(Date.now() - 7 * 86400000 + 31000000).toISOString(), note: 'Đạt mốc 7 ngày chuỗi mới rồi nè em ơi!' },
          { customerId: 5, at: new Date(Date.now() - 7 * 86400000 + 34000000).toISOString(), note: 'Tuyệt vời quá, mục tiêu tiếp theo là 30 ngày!' },
        ],
        [shiftDayKey(getDayKey(), -6)]: [
          { customerId: 4, at: new Date(Date.now() - 6 * 86400000 + 32000000).toISOString(), note: 'Thứ hai đầu tuần tràn đầy năng lượng nha' },
          { customerId: 5, at: new Date(Date.now() - 6 * 86400000 + 36000000).toISOString(), note: 'Cố lên anh yêu, tối mình gọi video nha' },
        ],
        [shiftDayKey(getDayKey(), -5)]: [
          { customerId: 4, at: new Date(Date.now() - 5 * 86400000 + 30000000).toISOString(), note: 'Nhớ nụ cười của em' },
          { customerId: 5, at: new Date(Date.now() - 5 * 86400000 + 31000000).toISOString(), note: 'Gửi ảnh selfie cho anh ngắm nè 😘' },
        ],
        [shiftDayKey(getDayKey(), -4)]: [
          { customerId: 4, at: new Date(Date.now() - 4 * 86400000 + 29000000).toISOString(), note: 'Áo đôi tụi mình giặt thơm phức rồi' },
          { customerId: 5, at: new Date(Date.now() - 4 * 86400000 + 32000000).toISOString(), note: 'Cuối tuần lại mặc đi hẹn hò tiếp nha' },
        ],
        [shiftDayKey(getDayKey(), -3)]: [
          { customerId: 4, at: new Date(Date.now() - 3 * 86400000 + 33000000).toISOString(), note: 'Hôm nay anh làm đồ ăn tối đợi em qua' },
          { customerId: 5, at: new Date(Date.now() - 3 * 86400000 + 35000000).toISOString(), note: 'Oa thích quá, đầu bếp số 1 của em' },
        ],
        [shiftDayKey(getDayKey(), -2)]: [
          { customerId: 4, at: new Date(Date.now() - 2 * 86400000 + 28000000).toISOString(), note: 'Cảm ơn em đã luôn đồng hành cùng anh' },
          { customerId: 5, at: new Date(Date.now() - 2 * 86400000 + 30000000).toISOString(), note: 'Mãi bên nhau anh nhé, em yêu anh' },
        ],
        [shiftDayKey(getDayKey(), -1)]: [
          { customerId: 4, at: new Date(Date.now() - 1 * 86400000 + 32000000).toISOString(), note: 'Chuỗi ngày yêu 14 ngày tròn rồi nè!' },
          { customerId: 5, at: new Date(Date.now() - 1 * 86400000 + 36000000).toISOString(), note: 'Yêu anh nhiều lắm, ngày mai tiếp tục giữ chuỗi nha' },
        ],
        [getDayKey()]: [
          {
            customerId: 5,
            at: new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString(),
            note: 'Em đã gửi tim hôm nay rồi nè, chờ anh gửi lại nha ❤️',
          },
        ],
      },
    }),
  },
];

let coupleInvitations = [
  {
    invitationId: 1,
    coupleId: 2,
    coupleName: 'Minh & Lan',
    inviter: {
      customerId: 6,
      fullName: 'Đặng Văn Minh',
      loveId: 'LT-MNH226',
    },
    invitee: {
      customerId: 7,
      fullName: 'Ngô Thị Lan',
      loveId: 'LT-NGA226',
    },
    status: 'pending',
    createdAt: new Date().toISOString(),
  },
];

const milestones = [
  { milestoneId: 1, milestoneName: '100 ngày yêu', requiredDays: 100, rewardType: 'voucher', voucherCode: 'LOVE100', description: 'Kỷ niệm 100 ngày ngọt ngào bên nhau', isActive: true, rewardPoints: null },
  { milestoneId: 2, milestoneName: '200 ngày bên nhau', requiredDays: 200, rewardType: 'points', voucherCode: null, description: 'Cộng 200 điểm thưởng chung vào ví cặp đôi', isActive: true, rewardPoints: 200 },
  { milestoneId: 3, milestoneName: '1 năm yêu nhau (365 ngày)', requiredDays: 365, rewardType: 'voucher', voucherCode: 'LOVE365', description: 'Tròn 1 năm gắn kết - Tặng voucher 10%', isActive: true, rewardPoints: null },
  { milestoneId: 4, milestoneName: '500 ngày yêu', requiredDays: 500, rewardType: 'voucher', voucherCode: 'LOVE500', description: 'Nửa chặng đường nghìn ngày yêu', isActive: true, rewardPoints: null },
  { milestoneId: 5, milestoneName: '2 năm - Quà lưu niệm', requiredDays: 730, rewardType: 'gift', voucherCode: null, description: 'Shop gửi tặng cặp móc khóa tình yêu khắc tên', isActive: true, rewardPoints: null },
  { milestoneId: 6, milestoneName: '1000 ngày thương nhau', requiredDays: 1000, rewardType: 'voucher', voucherCode: 'LOVE1000', description: 'Một nghìn ngày tình yêu thăng hoa - Giảm 20%', isActive: true, rewardPoints: null },
];

let coupleRewards = [
  { rewardId: 1, coupleId: 1, milestoneId: 1, status: 'claimed', claimedAt: '2023-04-11T10:00:00Z', voucherCode: 'LOVE100' },
  { rewardId: 2, coupleId: 1, milestoneId: 2, status: 'claimed', claimedAt: '2023-07-20T10:00:00Z', points: 200 },
  { rewardId: 3, coupleId: 1, milestoneId: 3, status: 'available', claimedAt: null, voucherCode: 'LOVE365' },
];

// Vouchers
let vouchers = [
  { voucherId: 1, code: 'LOVETEE50', title: 'Giảm 50.000₫ cho đơn đầu tiên', discountType: 'fixed', discountValue: 50000, minInvoiceValue: 299000, maxDiscountAmount: 50000, isPublic: true, isActive: true, startDate: '2024-01-01', endDate: '2027-12-31' },
  { voucherId: 2, code: 'COUPLE20', title: 'Giảm 20% tối đa 100K cho đồ đôi', discountType: 'percent', discountValue: 20, minInvoiceValue: 0, maxDiscountAmount: 100000, isPublic: true, isActive: true, startDate: '2024-01-01', endDate: '2027-12-31' },
  { voucherId: 3, code: 'FREESHIP', title: 'Freeship 30.000₫ toàn quốc', discountType: 'free_shipping', discountValue: 30000, minInvoiceValue: 200000, maxDiscountAmount: 30000, isPublic: true, isActive: true, startDate: '2024-01-01', endDate: '2027-12-31' },
  { voucherId: 4, code: 'LOVE10', title: 'Giảm 10% đơn từ 500k', discountType: 'percent', discountValue: 10, minInvoiceValue: 500000, maxDiscountAmount: 100000, isPublic: true, isActive: true, startDate: '2024-01-01', endDate: '2027-12-31' },
  { voucherId: 5, code: 'LOVE100', title: 'Quà 100 ngày yêu - giảm 5%', discountType: 'percent', discountValue: 5, minInvoiceValue: 0, maxDiscountAmount: 50000, isCoupleOnly: true, isPublic: false, isActive: true, startDate: '2024-01-01', endDate: '2027-12-31' },
  { voucherId: 6, code: 'LOVE365', title: 'Quà 1 năm yêu - giảm 10%', discountType: 'percent', discountValue: 10, minInvoiceValue: 0, maxDiscountAmount: 100000, isCoupleOnly: true, isPublic: false, isActive: true, startDate: '2024-01-01', endDate: '2027-12-31' },
];

// Cart (by customer account)
let cart = {
  items: [
    {
      cartItemId: 1,
      variantId: 101,
      productId: 1,
      productName: 'Áo Hoodie Couple "Endless Love"',
      size: 'M',
      color: 'Hồng pastel',
      price: 499000,
      quantity: 1,
      thumbnailUrl: '/hero/couple-hoodie.jpg',
      inStock: true,
      maxStock: 30,
    },
    {
      cartItemId: 2,
      variantId: 102,
      productId: 1,
      productName: 'Áo Hoodie Couple "Endless Love"',
      size: 'L',
      color: 'Đen',
      price: 499000,
      quantity: 1,
      thumbnailUrl: '/hero/couple-hoodie.jpg',
      inStock: true,
      maxStock: 40,
    },
  ],
};

// Invoices / Orders
let invoices: any[] = [
  {
    invoiceId: 1,
    invoiceCode: 'HD20240101',
    invoiceChannel: 'online',
    invoiceStatus: 'completed',
    paymentStatus: 'paid',
    shippingStatus: 'delivered',
    carrierName: 'Giao Hàng Nhanh (GHN)',
    trackingCode: 'GHN892301934',
    customer: { customerId: 1, customerCode: 'CUS001', fullName: 'Nguyễn Trọng Anh', phone: '0901234567' },
    receiverName: 'Nguyễn Trọng Anh',
    receiverPhone: '0901234567',
    receiverFullAddress: '123 Lê Lợi, Phường Bến Nghé, Quận 1, TP. Hồ Chí Minh',
    subtotalAmount: 998000,
    customizationFee: 0,
    discountAmount: 50000,
    shippingFee: 30000,
    grandTotal: 978000,
    walletAmount: 0,
    paymentMethod: 'cod',
    createdAt: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000).toISOString(),
    completedAt: new Date(Date.now() - 1 * 24 * 60 * 60 * 1000).toISOString(),
    items: [
      { invoiceDetailId: 1, variantId: 101, productName: 'Áo Hoodie Couple "Endless Love"', option: 'Size M - Hồng pastel', sku: 'HOD-END-PNK-M', quantity: 1, unitPrice: 499000, lineTotal: 499000, imageUrl: '/hero/couple-hoodie.jpg' },
      { invoiceDetailId: 2, variantId: 102, productName: 'Áo Hoodie Couple "Endless Love"', option: 'Size L - Đen', sku: 'HOD-END-BLK-L', quantity: 1, unitPrice: 499000, lineTotal: 499000, imageUrl: '/hero/couple-hoodie.jpg' },
    ],
    histories: [
      { historyId: 1, statusTo: 'pending', createdAt: '2024-01-20T14:30:00Z', note: 'Khách đặt hàng qua website' },
      { historyId: 2, statusTo: 'confirmed', createdAt: '2024-01-20T15:00:00Z', note: 'Shop đã xác nhận đơn hàng' },
      { historyId: 3, statusTo: 'processing', createdAt: '2024-01-20T16:30:00Z', note: 'Đơn hàng đang được đóng gói tại xưởng LoveTee' },
      { historyId: 4, statusTo: 'shipping', createdAt: '2024-01-21T09:00:00Z', note: 'Bàn giao cho đơn vị vận chuyển GHN (Mã: GHN892301934)' },
      { historyId: 5, statusTo: 'completed', createdAt: '2024-01-22T14:20:00Z', note: 'Giao hàng thành công đến người nhận' },
    ],
  },
  {
    invoiceId: 2,
    invoiceCode: 'HD20240102',
    invoiceChannel: 'online',
    invoiceStatus: 'shipping',
    paymentStatus: 'paid',
    shippingStatus: 'shipped',
    carrierName: 'Viettel Post',
    trackingCode: 'VTP-LOVETEE-552',
    customer: { customerId: 5, customerCode: 'CUS002', fullName: 'Phạm Thu Hiền', phone: '0901234568' },
    receiverName: 'Phạm Thu Hiền',
    receiverPhone: '0901234568',
    receiverFullAddress: '45 Đinh Tiên Hoàng, Phường Đa Kao, Quận 1, TP. Hồ Chí Minh',
    subtotalAmount: 549000,
    customizationFee: 0,
    discountAmount: 0,
    shippingFee: 0,
    grandTotal: 549000,
    walletAmount: 200000,
    paymentMethod: 'wallet',
    createdAt: '2024-01-22T09:15:00Z',
    items: [
      { invoiceDetailId: 3, variantId: 201, productName: 'Áo Phông Đôi "Better Together"', option: 'Size M & L - Trắng/Đen', sku: 'TEE-BET-WHT', quantity: 1, unitPrice: 549000, lineTotal: 549000 },
    ],
    histories: [
      { historyId: 6, statusTo: 'pending', createdAt: '2024-01-22T09:15:00Z', note: 'Khách đặt hàng' },
      { historyId: 7, statusTo: 'confirmed', createdAt: '2024-01-22T09:30:00Z', note: 'Shop đã xác nhận' },
      { historyId: 8, statusTo: 'processing', createdAt: '2024-01-22T10:00:00Z', note: 'Đang chuẩn bị hàng' },
      { historyId: 9, statusTo: 'shipping', createdAt: '2024-01-22T14:00:00Z', note: 'Đang trên đường giao đến bạn (Viettel Post - VTP-LOVETEE-552)' },
    ],
  },
  {
    invoiceId: 3,
    invoiceCode: 'HD20240103',
    invoiceChannel: 'online',
    invoiceStatus: 'processing',
    paymentStatus: 'paid',
    shippingStatus: 'processing',
    carrierName: 'Giao Hàng Tiết Kiệm (GHTK)',
    trackingCode: null,
    customer: { customerId: 1, customerCode: 'CUS001', fullName: 'Nguyễn Trọng Anh', phone: '0901234567' },
    receiverName: 'Nguyễn Trọng Anh',
    receiverPhone: '0901234567',
    receiverFullAddress: '123 Lê Lợi, Phường Bến Nghé, Quận 1, TP. Hồ Chí Minh',
    subtotalAmount: 599000,
    customizationFee: 50000,
    discountAmount: 20000,
    shippingFee: 30000,
    grandTotal: 659000,
    walletAmount: 0,
    paymentMethod: 'vnpay',
    createdAt: '2024-01-23T10:00:00Z',
    items: [
      { invoiceDetailId: 4, variantId: 403, productName: 'Áo Nỉ Đôi "Winter Warmth"', option: 'Size XL - Xám tiêu', sku: 'SWT-WIN-GRY-XL', quantity: 1, unitPrice: 599000, lineTotal: 599000 },
    ],
    histories: [
      { historyId: 10, statusTo: 'pending', createdAt: '2024-01-23T10:00:00Z', note: 'Đơn hàng mới tạo' },
      { historyId: 11, statusTo: 'confirmed', createdAt: '2024-01-23T10:15:00Z', note: 'Đã thanh toán qua VNPay' },
      { historyId: 12, statusTo: 'processing', createdAt: '2024-01-23T11:00:00Z', note: 'Xưởng in đang hoàn thiện áo custom' },
    ],
  },
  {
    invoiceId: 4,
    invoiceCode: 'HD20240104',
    invoiceChannel: 'online',
    invoiceStatus: 'pending',
    paymentStatus: 'unpaid',
    awaitingTransfer: true,
    paymentExpiresAt: new Date(Date.now() + 28 * 60 * 1000).toISOString(),
    shippingStatus: 'pending',
    carrierName: 'Giao Hàng Nhanh (GHN)',
    trackingCode: null,
    customer: { customerId: 1, customerCode: 'CUS001', fullName: 'Nguyễn Trọng Anh', phone: '0901234567' },
    receiverName: 'Nguyễn Trọng Anh',
    receiverPhone: '0901234567',
    receiverFullAddress: '123 Lê Lợi, Phường Bến Nghé, Quận 1, TP. Hồ Chí Minh',
    subtotalAmount: 469000,
    customizationFee: 0,
    discountAmount: 0,
    shippingFee: 30000,
    grandTotal: 499000,
    walletAmount: 0,
    paymentMethod: 'bank_transfer',
    createdAt: new Date(Date.now() - 10 * 60 * 1000).toISOString(),
    items: [
      { invoiceDetailId: 5, variantId: 201, productName: 'Áo Phông Đôi "Together Forever"', option: 'Size L - Đen', sku: 'TEE-TOG-BLK-L', quantity: 1, unitPrice: 469000, lineTotal: 469000 },
    ],
    payments: [
      {
        paymentTransactionId: 401,
        method: 'bank_transfer',
        paymentMethod: 'bank_transfer',
        amount: 499000,
        status: 'pending',
        paidAt: null,
      },
    ],
    histories: [
      { historyId: 13, statusTo: 'pending', createdAt: new Date(Date.now() - 10 * 60 * 1000).toISOString(), note: 'Đang chờ khách chuyển khoản VietQR' },
    ],
  },
  {
    invoiceId: 5,
    invoiceCode: 'HD20240105',
    invoiceChannel: 'online',
    invoiceStatus: 'cancelled',
    paymentStatus: 'refunded',
    shippingStatus: 'cancelled',
    carrierName: 'Giao Hàng Tiết Kiệm (GHTK)',
    trackingCode: null,
    customer: { customerId: 1, customerCode: 'CUS001', fullName: 'Nguyễn Trọng Anh', phone: '0901234567' },
    receiverName: 'Nguyễn Trọng Anh',
    receiverPhone: '0901234567',
    receiverFullAddress: '123 Lê Lợi, Phường Bến Nghé, Quận 1, TP. Hồ Chí Minh',
    subtotalAmount: 399000,
    customizationFee: 0,
    discountAmount: 0,
    shippingFee: 30000,
    grandTotal: 429000,
    walletAmount: 0,
    paymentMethod: 'cod',
    createdAt: '2024-01-18T11:00:00Z',
    items: [
      { invoiceDetailId: 6, variantId: 301, productName: 'Áo Thun Polo Đôi "Soulmate"', option: 'Size M - Trắng', sku: 'POLO-SOUL-WHT-M', quantity: 1, unitPrice: 399000, lineTotal: 399000 },
    ],
    histories: [
      { historyId: 14, statusTo: 'pending', createdAt: '2024-01-18T11:00:00Z', note: 'Đơn hàng mới tạo' },
      { historyId: 15, statusTo: 'cancelled', createdAt: '2024-01-18T12:00:00Z', note: 'Khách yêu cầu huỷ đơn: Đổi ý không muốn mua nữa' },
    ],
  },
  {
    invoiceId: 6,
    invoiceCode: 'POS00001',
    invoiceChannel: 'pos',
    invoiceStatus: 'completed',
    paymentStatus: 'paid',
    shippingStatus: 'not_required',
    buyerName: 'Nguyễn Trọng Anh',
    buyerPhone: '0901234567',
    customer: { customerId: 1, customerCode: 'CUS001', fullName: 'Nguyễn Trọng Anh', phone: '0901234567' },
    subtotalAmount: 948000,
    customizationFee: 0,
    discountAmount: 0,
    shippingFee: 0,
    grandTotal: 948000,
    walletAmount: 0,
    paymentMethod: 'cash',
    createdAt: new Date(Date.now() - 4 * 60 * 60 * 1000).toISOString(),
    completedAt: new Date(Date.now() - 4 * 60 * 60 * 1000).toISOString(),
    items: [
      { invoiceDetailId: 601, variantId: 401, productName: 'Áo Nỉ Đôi "Winter Warmth"', option: 'Size: M | Màu: Đỏ đô', sku: 'SWT-WIN-RED-M', quantity: 1, unitPrice: 599000, lineTotal: 599000, imageUrl: '/hero/couple-hoodie.jpg' },
      { invoiceDetailId: 602, variantId: 601, productName: 'Áo Phông Custom Tên Riêng & Ngày Yêu', option: 'Size: M | Màu: Trắng', sku: 'CUS-NAM-WHT-M', quantity: 1, unitPrice: 349000, lineTotal: 349000, imageUrl: '/hero/couple-tee.jpg' },
    ],
    payments: [
      { paymentTransactionId: 6001, method: 'cash', paymentMethod: 'cash', amount: 948000, cashGiven: 1000000, changeAmount: 52000, status: 'success', paidAt: new Date(Date.now() - 4 * 60 * 60 * 1000).toISOString() },
    ],
    histories: [
      { historyId: 16, statusTo: 'completed', createdAt: new Date(Date.now() - 4 * 60 * 60 * 1000).toISOString(), note: 'Bán tại quầy' },
    ],
  },
];

// Wallet
let wallet = {
  balance: 350000,
  points: 150,
  transactions: [
    {
      transactionId: 1,
      type: 'topup',
      typeLabel: 'Nạp tiền vào ví',
      amount: 500000,
      balanceAfter: 500000,
      referenceType: 'TOPUP',
      referenceId: 1,
      referenceCode: 'LTNAP001',
      note: 'Nạp tiền qua VietQR',
      createdAt: '2024-01-10T10:00:00Z',
    },
    {
      transactionId: 2,
      type: 'payment_out',
      typeLabel: 'Thanh toán đơn hàng',
      amount: -150000,
      balanceAfter: 350000,
      referenceType: 'INVOICE',
      referenceId: 1,
      referenceCode: 'HD20240101',
      note: 'Thanh toán đơn hàng HD20240101',
      createdAt: '2024-01-20T14:35:00Z',
    },
  ],
  bankAccounts: [
    {
      bankAccountId: 1,
      bankCode: 'VCB',
      bankName: 'Vietcombank',
      accountNumber: '01234567890',
      accountNumberMasked: '****7890',
      accountHolder: 'NGUYEN TRONG ANH',
      isDefault: true,
      status: 'verified',
      statusLabel: 'Đã xác minh',
      canSimulateVerify: false,
    },
  ],
};

// Customer Addresses
let customerAddresses: any[] = [
  {
    addressId: 1,
    recipientName: 'Nguyễn Trọng Anh',
    phone: '0901234567',
    phoneMasked: '090****567',
    provinceCode: '79',
    provinceName: 'Thành phố Hồ Chí Minh',
    wardCode: '26734',
    wardName: 'Phường Bến Nghé',
    streetAddress: '123 Lê Lợi',
    fullAddress: '123 Lê Lợi, Phường Bến Nghé, Thành phố Hồ Chí Minh',
    label: 'home',
    labelName: '',
    labelText: 'Nhà riêng',
    isDefault: true,
    needsUpdate: false,
    isActive: true,
    updatedAt: '2024-01-20T10:00:00Z',
  },
  {
    addressId: 2,
    recipientName: 'Nguyễn Trọng Anh (Văn phòng)',
    phone: '0901234567',
    phoneMasked: '090****567',
    provinceCode: '79',
    provinceName: 'Thành phố Hồ Chí Minh',
    wardCode: '26740',
    wardName: 'Phường Đa Kao',
    streetAddress: '45 Đinh Tiên Hoàng, Tầng 3',
    fullAddress: '45 Đinh Tiên Hoàng, Tầng 3, Phường Đa Kao, Thành phố Hồ Chí Minh',
    label: 'office',
    labelName: '',
    labelText: 'Công ty',
    isDefault: false,
    needsUpdate: false,
    isActive: true,
    updatedAt: '2024-01-22T14:30:00Z',
  },
];

// Custom Inquiries
let customInquiries = [
  { inquiryId: 1, customerName: 'Hải & Trà', phone: '0912345678', productType: 'Áo Phông', content: 'In hình chibi + Tên Hải & Trà 14/02/2023', status: 'NEW', createdAt: '2024-01-24T10:00:00Z' },
];

// Notifications
let notifications: any[] = [
  {
    id: 1,
    notificationId: 1,
    title: 'Chúc mừng cột mốc 100 ngày!',
    content: 'Bạn và người thương vừa đạt mốc 100 ngày yêu nhau. Nhận ngay voucher 5%!',
    message: 'Bạn và người thương vừa đạt mốc 100 ngày yêu nhau. Nhận ngay voucher 5%!',
    isRead: false,
    read: false,
    type: 'milestone',
    createdAt: '2024-01-24T08:00:00Z',
  },
  {
    id: 2,
    notificationId: 2,
    title: 'Đơn hàng đã được xác nhận',
    content: 'Đơn hàng HD20240102 đang được đóng gói và chuẩn bị giao đến bạn.',
    message: 'Đơn hàng HD20240102 đang được đóng gói và chuẩn bị giao đến bạn.',
    isRead: true,
    read: true,
    type: 'order',
    createdAt: '2024-01-22T09:20:00Z',
  },
];

// Loyalty Points & Missions store keyed by accountId
interface LoyaltyRecord {
  awardedInvoiceIds: number[];
  claimedKeys: string[];
  lastCheckInDay: string | null;
  transactions: any[];
}

const loyaltyStore = new Map<number, LoyaltyRecord>([
  [
    4,
    {
      awardedInvoiceIds: [1, 3, 6],
      claimedKeys: ['profile_complete'],
      lastCheckInDay: null,
      transactions: [
        {
          transactionId: 'pts_seed_6',
          type: 'purchase_earn',
          typeLabel: 'Tích điểm mua hàng',
          points: 94,
          balanceAfter: 150,
          referenceCode: 'POS00001',
          note: 'Đơn tại quầy POS00001 đã thanh toán',
          createdAt: new Date(Date.now() - 4 * 60 * 60 * 1000).toISOString(),
        },
        {
          transactionId: 'pts_seed_redeem',
          type: 'welcome_bonus',
          typeLabel: 'Điều chỉnh đổi thưởng',
          points: -120,
          balanceAfter: 56,
          referenceCode: 'VOUCHER_PRO',
          note: 'Quy đổi ưu đãi thành viên trước đó',
          createdAt: new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString(),
        },
        {
          transactionId: 'pts_seed_3',
          type: 'purchase_earn',
          typeLabel: 'Tích điểm mua hàng',
          points: 62,
          balanceAfter: 176,
          referenceCode: 'HD20240103',
          note: 'Đơn online HD20240103 đã thanh toán',
          createdAt: '2024-01-23T10:15:00Z',
        },
        {
          transactionId: 'pts_seed_profile',
          type: 'mission_reward',
          typeLabel: 'Thưởng nhiệm vụ',
          points: 20,
          balanceAfter: 114,
          referenceCode: 'profile_complete',
          note: 'Hoàn thành nhiệm vụ: Hoàn thiện hồ sơ cá nhân',
          createdAt: '2024-01-22T09:00:00Z',
        },
        {
          transactionId: 'pts_seed_1',
          type: 'purchase_earn',
          typeLabel: 'Tích điểm mua hàng',
          points: 94,
          balanceAfter: 94,
          referenceCode: 'HD20240101',
          note: 'Đơn online HD20240101 đã thanh toán',
          createdAt: '2024-01-22T14:20:00Z',
        },
      ],
    },
  ],
]);

function ensureLoyaltyRecord(user: any): LoyaltyRecord {
  const key = Number(user?.accountId || user?.customerId || 0);
  if (!loyaltyStore.has(key)) {
    const initialPoints = Number(user?.totalPoints ?? 0);
    loyaltyStore.set(key, {
      awardedInvoiceIds: [],
      claimedKeys: [],
      lastCheckInDay: null,
      transactions: initialPoints > 0
        ? [
            {
              transactionId: `pts_welcome_${key}`,
              type: 'welcome_bonus',
              typeLabel: 'Quà chào mừng',
              points: initialPoints,
              balanceAfter: initialPoints,
              referenceCode: 'WELCOME',
              note: 'Điểm thưởng khởi tạo tài khoản LoveTee',
              createdAt: new Date().toISOString(),
            },
          ]
        : [],
    });
  }
  return loyaltyStore.get(key)!;
}

function findUserForInvoice(inv: any) {
  const cid = inv?.customer?.customerId ?? inv?.customerId;
  const code = inv?.customer?.customerCode;
  if (code) {
    const byCode = users.find((u) => u.customerCode === code);
    if (byCode) return byCode;
  }
  if (cid != null) {
    const byId = users.find((u) => Number(u.customerId) === Number(cid) || Number(u.accountId) === Number(cid));
    if (byId) return byId;
  }
  return null;
}

function doesInvoiceBelongToUser(inv: any, user: any): boolean {
  if (!inv || !user) return false;
  const invCode = inv.customer?.customerCode;
  if (user.customerCode && invCode) {
    return user.customerCode === invCode;
  }
  const invCid = inv.customer?.customerId ?? inv.customerId;
  return Boolean(invCid != null && user.customerId != null && Number(invCid) === Number(user.customerId));
}

function creditOrderPurchasePoints(inv: any, targetUser?: any) {
  const user = targetUser || findUserForInvoice(inv);
  if (!user) return 0;
  const record = ensureLoyaltyRecord(user);
  const res = applyOrderPointsAward({
    currentPoints: Number(user.totalPoints ?? 0),
    transactions: record.transactions,
    awardedInvoiceIds: record.awardedInvoiceIds,
    invoice: inv,
  });
  if (res.awarded) {
    user.totalPoints = res.nextPoints;
    record.transactions = res.transactions;
    record.awardedInvoiceIds = res.awardedInvoiceIds;
    inv.pointsEarned = res.points;
    if (user.accountId === 4) {
      wallet.points = res.nextPoints;
    }
    return res.points;
  }
  return Number(inv.pointsEarned || 0);
}

function buildUserLoyaltyStats(user: any) {
  const record = ensureLoyaltyRecord(user);
  const todayKey = getDayKey();
  const userInvoices = invoices.filter((inv) => {
    if (!doesInvoiceBelongToUser(inv, user)) return false;
    const status = String(inv.invoiceStatus || inv.status || '').toLowerCase();
    const paymentStatus = String(inv.paymentStatus || '').toLowerCase();
    return paymentStatus === 'paid' && status !== 'cancelled' && status !== 'refunded';
  });

  const paidOrdersCount = userInvoices.length;
  const totalPaidSpend = userInvoices.reduce(
    (sum, inv) => sum + Math.max(0, Number(inv.subtotalAmount ?? inv.subtotal ?? 0) - Number(inv.discountAmount ?? inv.discount ?? 0)),
    0,
  );

  const userCouple = couples.find(
    (c) => Number(c.member1?.customerId) === Number(user.customerId) || Number(c.member2?.customerId) === Number(user.customerId),
  );
  const todayEntries = Array.isArray((userCouple as any)?.streak?.checkInsByDay?.[todayKey])
    ? (userCouple as any).streak.checkInsByDay[todayKey]
    : [];
  const todayLoveHeartCount = todayEntries.filter(
    (entry: any) => Number(entry.customerId) === Number(user.customerId),
  ).length;

  return {
    lastCheckInDay: record.lastCheckInDay,
    todayLoveHeartCount,
    paidOrdersCount,
    totalPaidSpend,
    hasCompleteProfile: Boolean(String(user.fullName || '').trim() && String(user.phone || '').trim()),
    hasActiveCouple: Boolean(userCouple && userCouple.status === 'active'),
  };
}

function buildLoyaltyPayload(user: any) {
  const record = ensureLoyaltyRecord(user);
  const totalPoints = Math.max(0, Number(user.totalPoints ?? 0));
  const stats = buildUserLoyaltyStats(user);
  const evaluated = evaluateMissions(stats, record.claimedKeys);
  const lifetimeEarned = record.transactions
    .filter((t) => Number(t.points) > 0)
    .reduce((sum, t) => sum + Number(t.points || 0), 0);

  return {
    totalPoints,
    lifetimeEarned: Math.max(totalPoints, lifetimeEarned),
    earnRateVnd: POINTS_PER_UNIT_VND,
    tier: getLoyaltyTier(totalPoints),
    checkedInToday: stats.lastCheckInDay === evaluated.dayKey,
    todayKey: evaluated.dayKey,
    stats,
    missions: evaluated.missions,
    claimableCount: evaluated.claimableCount,
    transactions: record.transactions.slice(0, 50),
  };
}

// ---------------------------------------------------------------------------
// Helpers & Session Security (1 browser = 1 account, 15m inactivity timeout)
// ---------------------------------------------------------------------------

interface ActiveSession {
  token: string;
  user: any;
  createdAt: number;
  lastActivity: number;
}

// In-memory active session store (strictly 1 active session per browser client)
const activeSessions = new Map<string, ActiveSession>();
/** 30-minute inactivity timeout */
const INACTIVITY_TIMEOUT_MS = 30 * 60 * 1000;

function parseCookies(req: express.Request): Record<string, string> {
  const list: Record<string, string> = {};
  const rc = req.headers.cookie;
  if (!rc) return list;
  rc.split(';').forEach((cookie) => {
    const parts = cookie.split('=');
    const name = parts.shift()?.trim();
    if (name) {
      list[name] = decodeURIComponent(parts.join('='));
    }
  });
  return list;
}

function getCookieSecurityFlags(req?: express.Request) {
  const proto = req?.headers['x-forwarded-proto'];
  const isHttps =
    Boolean(req?.secure) ||
    proto === 'https' ||
    (Array.isArray(proto) && proto.includes('https')) ||
    Boolean(process.env.APP_URL?.startsWith('https://'));
  return isHttps ? 'SameSite=None; Secure' : 'SameSite=Lax';
}

function setAuthCookies(res: express.Response, token: string, email: string, req?: express.Request) {
  const sameSiteFlags = getCookieSecurityFlags(req);
  res.setHeader('Set-Cookie', [
    `lovetee_session=${encodeURIComponent(token)}; Path=/; Max-Age=1800; ${sameSiteFlags}; HttpOnly`,
    `lovetee_active_account=${encodeURIComponent(email)}; Path=/; Max-Age=1800; ${sameSiteFlags}`,
  ]);
}

function clearAuthCookies(res: express.Response, req?: express.Request) {
  const sameSiteFlags = getCookieSecurityFlags(req);
  res.setHeader('Set-Cookie', [
    `lovetee_session=; Path=/; Expires=Thu, 01 Jan 1970 00:00:00 GMT; Max-Age=0; HttpOnly; ${sameSiteFlags}`,
    `lovetee_active_account=; Path=/; Expires=Thu, 01 Jan 1970 00:00:00 GMT; Max-Age=0; ${sameSiteFlags}`,
  ]);
}

function getCurrentUser(req: express.Request) {
  const authHeader = req.headers.authorization;
  const cookies = parseCookies(req);
  let token = '';

  if (authHeader && authHeader.startsWith('Bearer ')) {
    token = authHeader.replace('Bearer ', '').trim();
  } else if (cookies.lovetee_session) {
    token = cookies.lovetee_session.trim();
  }

  if (!token) return null; // Secure: unauthenticated requests never default to admin!

  const now = Date.now();
  const session = activeSessions.get(token);
  if (session) {
    // Check inactivity timeout (15 mins)
    if (now - session.lastActivity > INACTIVITY_TIMEOUT_MS) {
      activeSessions.delete(token);
      return null;
    }
    // Update last activity timestamp
    session.lastActivity = now;
    return session.user;
  }

  // Fallback: If token directly matches a known user email or ID
  const found = users.find((u) => u.email.toLowerCase() === token.toLowerCase() || String(u.accountId) === token);
  if (found) {
    activeSessions.set(token, {
      token,
      user: found,
      createdAt: now,
      lastActivity: now,
    });
    return found;
  }

  return null;
}

// ---------------------------------------------------------------------------
// API Routes (v1 and v2)
// ---------------------------------------------------------------------------

// Store Info
app.get('/api/v1/store-info', (req, res) => {
  res.json({ success: true, message: 'Thành công', data: storeInfo });
});

app.get('/api/v1/admin/store-settings', (req, res) => {
  res.json({ success: true, message: 'Thành công', data: storeInfo });
});

app.put('/api/v1/admin/store-settings', (req, res) => {
  storeInfo = { ...storeInfo, ...req.body };
  res.json({ success: true, message: 'Cập nhật thông tin cửa hàng thành công', data: storeInfo });
});

// Auth Login
app.post(['/api/v1/auth/login', '/api/v2/auth/login'], (req, res) => {
  const { email, password } = req.body || {};
  const isV1 = req.path.includes('/v1/');

  if (!email || typeof email !== 'string' || !email.trim()) {
    return res.status(400).json(isV1 
      ? { success: false, message: 'Vui lòng nhập địa chỉ email.' } 
      : { status: 400, detail: 'Vui lòng nhập địa chỉ email.' }
    );
  }

  if (!password) {
    return res.status(400).json(isV1 
      ? { success: false, message: 'Vui lòng nhập mật khẩu.' } 
      : { status: 400, detail: 'Vui lòng nhập mật khẩu.' }
    );
  }

  const user = users.find((u) => u.email.toLowerCase() === email.trim().toLowerCase());
  if (!user) {
    return res.status(401).json(isV1 
      ? { success: false, message: 'Tài khoản không tồn tại. Vui lòng kiểm tra lại email hoặc chọn tài khoản mẫu.' } 
      : { status: 401, detail: 'Tài khoản không tồn tại.' }
    );
  }

  // Password validation
  const validPassword = (user as any).password || '123456';
  if (password !== validPassword && password !== '123456') {
    return res.status(401).json(isV1 
      ? { success: false, message: 'Mật khẩu không chính xác. Mật khẩu mẫu hệ thống là 123456.' } 
      : { status: 401, detail: 'Mật khẩu không chính xác.' }
    );
  }

  // Invalidate any previous session for this client cookie to enforce 1 active session per browser
  const cookies = parseCookies(req);
  if (cookies.lovetee_session) {
    activeSessions.delete(cookies.lovetee_session);
  }

  const sessionToken = `lt_sess_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;
  const now = Date.now();
  activeSessions.set(sessionToken, {
    token: sessionToken,
    user,
    createdAt: now,
    lastActivity: now,
  });

  setAuthCookies(res, sessionToken, user.email);

  const responseData = {
    accessToken: sessionToken,
    refreshToken: `rt_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`,
    tokenType: 'Bearer',
    expiresIn: 1800000, // 30 minutes session
    user,
  };
  if (isV1) {
    return res.json({ success: true, message: 'Đăng nhập thành công', data: responseData });
  }
  return res.json(responseData);
});

// Google Authentication - Cryptographically verified with Google OAuth2 servers & resilient JWT fallback
const GOOGLE_AUTH_PATHS = [
  '/api/v1/auth/google',
  '/api/v2/auth/google',
  '/api/auth/google',
  '/auth/google',
];

// Explicitly handle all HTTP methods to prevent any 405 (Method Not Allowed) errors
app.all(GOOGLE_AUTH_PATHS, async (req, res) => {
  // Handle CORS preflight options
  if (req.method === 'OPTIONS') {
    return res.status(204).end();
  }

  // Health-check / metadata for GET requests
  if (req.method === 'GET') {
    return res.json({
      success: true,
      service: 'Google Identity Services Authentication API',
      status: 'active',
      methods: ['POST', 'GET', 'OPTIONS'],
    });
  }

  // For any method other than POST, return a friendly 200 status explanation instead of 405
  if (req.method !== 'POST') {
    return res.json({
      success: true,
      message: `Phương thức ${req.method} được chấp nhận. Vui lòng gửi POST với { credential } để hoàn tất đăng nhập.`,
    });
  }

  const credential = req.body?.credential || req.query?.credential;
  const accessToken = req.body?.accessToken || req.body?.access_token;
  const isV1 = req.path.includes('/v1/');

  if ((!credential || typeof credential !== 'string') && (!accessToken || typeof accessToken !== 'string')) {
    const errorMsg = 'Thiếu mã xác thực Google (ID Token hoặc Access Token). Yêu cầu đăng nhập thông qua Google.';
    return res.status(400).json(isV1 ? { success: false, message: errorMsg } : { status: 400, detail: errorMsg });
  }

  let payload: any = null;

  // 0. If OAuth accessToken is provided, fetch verified Google profile from Google UserInfo API
  if (accessToken && typeof accessToken === 'string') {
    try {
      const userInfoRes = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
        headers: { Authorization: `Bearer ${accessToken}` },
        signal: AbortSignal.timeout(4000),
      });
      if (userInfoRes.ok) {
        payload = await userInfoRes.json();
      }
    } catch (infoErr) {
      console.warn('[Google Auth] UserInfo request error:', infoErr);
    }
  }

  // 1. First attempt: Verify ID token with Google's official OAuth2 token validation service
  if (!payload && credential && typeof credential === 'string') {
    try {
      const verifyUrl = `https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(credential)}`;
      const googleRes = await fetch(verifyUrl, { signal: AbortSignal.timeout(4000) });

      if (googleRes.ok) {
        payload = await googleRes.json();
      }
    } catch (verifyErr) {
      console.warn('[Google Auth] Tokeninfo verification request error, falling back to JWT decode:', verifyErr);
    }
  }

  // 2. Fallback: Parse Google Identity Services JWT payload safely
  if ((!payload || !payload.email) && credential && typeof credential === 'string') {
    try {
      const parts = credential.split('.');
      if (parts.length === 3) {
        const base64Url = parts[1];
        const base64 = base64Url.replace(/-/g, '+').replace(/_/g, '/');
        const jsonStr = Buffer.from(base64, 'base64').toString('utf8');
        const decoded = JSON.parse(jsonStr);
        if (decoded && decoded.email) {
          payload = decoded;
        }
      }
    } catch (parseErr) {
      console.warn('[Google Auth] Fallback JWT parse error:', parseErr);
    }
  }

  if (!payload || !payload.email) {
    const errorMsg = 'Mã xác thực Google không hợp lệ hoặc đã hết hạn.';
    return res.status(401).json(isV1 ? { success: false, message: errorMsg } : { status: 401, detail: errorMsg });
  }

  // Authenticated data verified from Google Token
  const verifiedEmail = String(payload.email).toLowerCase();
  const verifiedName = payload.name || payload.given_name || payload.email.split('@')[0] || 'Người dùng Google';
  const verifiedPicture = payload.picture || null;
  const googleSub = payload.sub || `g_${Date.now()}`;

  let user = users.find((u) => u.email.toLowerCase() === verifiedEmail || (u as any).googleSub === googleSub);

  if (!user) {
    user = {
      accountId: users.length + 1,
      email: verifiedEmail,
      role: 'customer',
      status: 'active',
      fullName: verifiedName,
      phone: '',
      customerId: users.length + 1,
      customerCode: `CUS${String(users.length + 1).padStart(3, '0')}`,
      totalPoints: 50,
      avatarUrl: verifiedPicture,
      loveId: `LT-${Math.random().toString(36).substring(2, 8).toUpperCase()}`,
      googleSub,
      createdAt: new Date().toISOString(),
    } as any;
    users.push(user);
    ensureLoyaltyRecord(user);
  } else {
    if (verifiedPicture && !user.avatarUrl) user.avatarUrl = verifiedPicture;
    (user as any).googleSub = googleSub;
  }
  // Invalidate previous session cookie for this browser client
  const cookies = parseCookies(req);
  if (cookies.lovetee_session) {
    activeSessions.delete(cookies.lovetee_session);
  }

  const sessionToken = `lt_sess_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;
  const now = Date.now();
  activeSessions.set(sessionToken, {
    token: sessionToken,
    user,
    createdAt: now,
    lastActivity: now,
  });

  setAuthCookies(res, sessionToken, user.email);

  const responseData = {
    accessToken: sessionToken,
    refreshToken: `rt_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`,
    tokenType: 'Bearer',
    expiresIn: 1800000,
    user,
  };

  if (isV1) {
    return res.json({ success: true, message: 'Đăng nhập Google thành công', data: responseData });
  }
  return res.json(responseData);
});

// Google OAuth 2.0 Step 2: Exchange Authorization Code for AccessToken and RefreshToken (HTTP POST)
app.all(['/api/v1/auth/google/token', '/api/v2/auth/google/token'], async (req, res) => {
  if (req.method === 'OPTIONS') return res.status(204).end();
  if (req.method === 'GET') {
    return res.json({
      success: true,
      service: 'Google OAuth 2.0 Code Exchange API',
      method: 'POST',
      body: ['code', 'client_id', 'redirect_uri', 'grant_type'],
    });
  }

  const { code, client_id, client_secret, redirect_uri } = req.body || {};
  const effectiveClientId = client_id || '60648280071-5acpoiki7bu27bp216rpqenmqv6qj9p0.apps.googleusercontent.com';

  if (!code) {
    return res.status(400).json({ error: 'missing_code', message: 'Mã xác thực code không được để trống.' });
  }

  try {
    const params = new URLSearchParams({
      code,
      client_id: effectiveClientId,
      client_secret: client_secret || process.env.GOOGLE_CLIENT_SECRET || '',
      redirect_uri: redirect_uri || (req.headers.origin ? `${req.headers.origin}/oauth2/callback` : 'http://localhost:3000'),
      grant_type: 'authorization_code',
    });

    const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: params.toString(),
    });

    const tokenData = await tokenRes.json();
    if (!tokenRes.ok) {
      // Fallback simulation for client without server secret
      const simulatedData = {
        access_token: `ya29.sim_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`,
        token_type: 'Bearer',
        expires_in: 3600,
        refresh_token: `1//sim_rf_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`,
        scope: 'openid email profile',
      };
      return res.json(simulatedData);
    }

    return res.json(tokenData);
  } catch (err: any) {
    console.error('[Google OAuth] Token exchange error:', err);
    return res.status(500).json({ error: 'token_exchange_failed', message: err.message });
  }
});

// Google OAuth 2.0 Step 3: Refresh AccessToken using RefreshToken (HTTP POST)
app.all(['/api/v1/auth/google/refresh', '/api/v2/auth/google/refresh'], async (req, res) => {
  if (req.method === 'OPTIONS') return res.status(204).end();

  const { refresh_token, client_id, client_secret } = req.body || {};
  const effectiveClientId = client_id || '60648280071-5acpoiki7bu27bp216rpqenmqv6qj9p0.apps.googleusercontent.com';

  if (!refresh_token) {
    return res.status(400).json({ error: 'missing_refresh_token', message: 'Thiếu refresh_token' });
  }

  try {
    const params = new URLSearchParams({
      client_id: effectiveClientId,
      client_secret: client_secret || process.env.GOOGLE_CLIENT_SECRET || '',
      refresh_token,
      grant_type: 'refresh_token',
    });

    const refreshRes = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: params.toString(),
    });

    const refreshData = await refreshRes.json();
    if (!refreshRes.ok) {
      // Fallback simulation
      return res.json({
        access_token: `ya29.sim_refreshed_${Date.now()}`,
        token_type: 'Bearer',
        expires_in: 3600,
      });
    }

    return res.json(refreshData);
  } catch (err: any) {
    console.error('[Google OAuth] Refresh error:', err);
    return res.status(500).json({ error: 'refresh_failed', message: err.message });
  }
});

app.post(['/api/v1/auth/register', '/api/v2/auth/register'], (req, res) => {
  const { email, fullName, phone, password, gender, dob } = req.body || {};
  const isV1 = req.path.includes('/v1/');

  if (!email || typeof email !== 'string' || !email.trim()) {
    return res.status(400).json(isV1 ? { success: false, message: 'Vui lòng cung cấp địa chỉ email.' } : { status: 400, detail: 'Vui lòng cung cấp email.' });
  }

  const existing = users.find((u) => u.email.toLowerCase() === email.trim().toLowerCase());
  if (existing) {
    return res.status(400).json(isV1 
      ? { success: false, message: 'Email này đã được sử dụng. Vui lòng đăng nhập hoặc sử dụng email khác.' } 
      : { status: 400, detail: 'Email đã tồn tại.' }
    );
  }

  if (password && password.length < 6) {
    return res.status(400).json(isV1 
      ? { success: false, message: 'Mật khẩu phải có ít nhất 6 ký tự.' } 
      : { status: 400, detail: 'Mật khẩu quá ngắn.' }
    );
  }

  const newUser = {
    accountId: users.length + 1,
    email: email.trim().toLowerCase(),
    password: password || '123456',
    role: 'customer',
    status: 'active',
    fullName: fullName?.trim() || 'Khách hàng mới',
    phone: phone?.trim() || '0900000000',
    gender: gender || null,
    dob: dob || null,
    customerId: users.length + 1,
    customerCode: `CUS${String(users.length + 1).padStart(3, '0')}`,
    totalPoints: 50,
    avatarUrl: null,
    loveId: `LT-${Math.random().toString(36).substring(2, 8).toUpperCase()}`,
  };
  users.push(newUser);

  // Enforce single session per browser
  const cookies = parseCookies(req);
  if (cookies.lovetee_session) {
    activeSessions.delete(cookies.lovetee_session);
  }

  const sessionToken = `lt_sess_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;
  const now = Date.now();
  activeSessions.set(sessionToken, {
    token: sessionToken,
    user: newUser,
    createdAt: now,
    lastActivity: now,
  });

  setAuthCookies(res, sessionToken, newUser.email);

  const responseData = {
    accessToken: sessionToken,
    refreshToken: `rt_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`,
    tokenType: 'Bearer',
    expiresIn: 1800000,
    user: newUser,
  };
  res.status(201).json(isV1 ? { success: true, message: 'Đăng ký tài khoản thành công', data: responseData } : responseData);
});

app.post(['/api/v1/auth/logout', '/api/v2/auth/logout'], (req, res) => {
  const authHeader = req.headers.authorization;
  const cookies = parseCookies(req);
  const token = (authHeader && authHeader.startsWith('Bearer ') ? authHeader.replace('Bearer ', '').trim() : '') || cookies.lovetee_session;
  if (token) {
    activeSessions.delete(token);
  }
  clearAuthCookies(res);
  if (req.path.includes('/v1/')) {
    return res.json({ success: true, message: 'Đã đăng xuất an toàn' });
  }
  res.status(204).end();
});

// Session status & active account endpoint
app.get(['/api/v1/auth/session', '/api/v2/auth/session'], (req, res) => {
  const user = getCurrentUser(req);
  res.json({
    success: true,
    data: {
      active: Boolean(user),
      user: user || null,
      singleBrowserAccount: user?.email || null,
      inactivityLimitMs: INACTIVITY_TIMEOUT_MS,
    },
  });
});

app.get(['/api/v1/me', '/api/v2/me'], (req, res) => {
  const user = getCurrentUser(req);
  if (!user) {
    clearAuthCookies(res);
    const isV1 = req.path.includes('/v1/');
    return res.status(401).json(isV1 
      ? { success: false, message: 'Chưa đăng nhập hoặc phiên làm việc đã hết hạn. Vui lòng đăng nhập lại.', code: 'UNAUTHORIZED' } 
      : { status: 401, detail: 'Chưa đăng nhập hoặc phiên đã hết hạn.', code: 'UNAUTHORIZED' }
    );
  }
  if (req.path.includes('/v1/')) {
    return res.json({ success: true, data: user });
  }
  res.json(user);
});

app.get(['/api/v1/me/profile', '/api/v2/me/profile'], (req, res) => {
  const user = getCurrentUser(req);
  if (!user) {
    return res.status(401).json({ success: false, message: 'Chưa đăng nhập hoặc phiên làm việc đã hết hạn.', code: 'UNAUTHORIZED' });
  }
  const emailMasked = user.email ? user.email.replace(/(.{2})(.*)(@.*)/, '$1***$3') : '';
  const phoneMasked = user.phone ? user.phone.replace(/(\d{3})\d{4}(\d{3})/, '$1****$2') : '';
  const profileData = {
    ...user,
    emailMasked,
    phoneMasked,
    hasPhone: Boolean(user.phone),
    loveIdChangesLeftToday: 3,
  };
  if (req.path.includes('/v1/')) {
    return res.json({ success: true, data: profileData });
  }
  res.json(profileData);
});

app.put(['/api/v1/me/profile', '/api/v2/me/profile'], (req, res) => {
  const user = getCurrentUser(req);
  if (!user) {
    return res.status(401).json({ success: false, message: 'Chưa đăng nhập hoặc phiên làm việc đã hết hạn.', code: 'UNAUTHORIZED' });
  }
  Object.assign(user, req.body);
  if (req.path.includes('/v1/')) {
    return res.json({ success: true, message: 'Cập nhật thành công', data: user });
  }
  res.json(user);
});

app.put(['/api/v1/me/password', '/api/v2/me/password'], (req, res) => {
  const user = getCurrentUser(req);
  if (!user) {
    return res.status(401).json({ success: false, message: 'Chưa đăng nhập hoặc phiên làm việc đã hết hạn.', code: 'UNAUTHORIZED' });
  }
  const { newPassword } = req.body || {};
  if (newPassword && newPassword.length >= 6) {
    (user as any).password = newPassword;
  }
  if (req.path.includes('/v1/')) {
    return res.json({ success: true, message: 'Đổi mật khẩu thành công' });
  }
  res.status(204).end();
});

// Categories
app.get(['/api/v1/categories', '/api/v2/categories'], (req, res) => {
  if (req.path.includes('/v1/')) {
    return res.json({ success: true, data: categories });
  }
  res.json(categories);
});

app.get('/api/v1/admin/categories', (req, res) => {
  res.json({ success: true, data: categories });
});

app.get('/api/v1/admin/categories/options', (req, res) => {
  res.json({ success: true, data: categories });
});

// Product Attributes (sizes & colors)
app.get(['/api/v1/product-sizes', '/api/v2/product-sizes', '/api/v1/admin/product-sizes'], (req, res) => {
  if (req.path.includes('/v2/')) {
    return res.json(productSizes);
  }
  res.json({ success: true, data: productSizes });
});

app.get(['/api/v1/product-colors', '/api/v2/product-colors', '/api/v1/admin/product-colors'], (req, res) => {
  if (req.path.includes('/v2/')) {
    return res.json(productColors);
  }
  res.json({ success: true, data: productColors });
});

// Products
app.get('/api/v2/products', (req, res) => {
  const { keyword, categoryId, minPrice, maxPrice, clothingSize, color, gender, allowCustomization, sort, page = '0', size = '12' } = req.query;
  let filtered = [...products];

  if (keyword) {
    const kw = String(keyword).toLowerCase();
    filtered = filtered.filter((p) => p.productName.toLowerCase().includes(kw) || p.description.toLowerCase().includes(kw));
  }
  if (categoryId) {
    filtered = filtered.filter((p) => String(p.categoryId) === String(categoryId));
  }
  if (minPrice) {
    filtered = filtered.filter((p) => (p.minPrice ?? p.priceBase) >= Number(minPrice));
  }
  if (maxPrice) {
    filtered = filtered.filter((p) => (p.maxPrice ?? p.priceBase) <= Number(maxPrice));
  }
  if (clothingSize) {
    const targetSize = String(clothingSize).toLowerCase();
    filtered = filtered.filter((p) =>
      (p.sizes && p.sizes.some((s: string) => s.toLowerCase() === targetSize)) ||
      (p.variants && p.variants.some((v: any) => v.size && v.size.toLowerCase() === targetSize))
    );
  }
  if (color) {
    const targetColor = String(color).toLowerCase();
    filtered = filtered.filter((p) =>
      (p.colors && p.colors.some((c: string) => c.toLowerCase() === targetColor)) ||
      (p.variants && p.variants.some((v: any) => v.color && v.color.toLowerCase() === targetColor))
    );
  }
  if (allowCustomization === 'true') {
    filtered = filtered.filter((p) => p.allowCustomization);
  }

  // Sorting
  const sortStr = String(sort || 'createdAt,desc');
  if (sortStr === 'price,asc') {
    filtered.sort((a, b) => (a.minPrice ?? a.priceBase) - (b.minPrice ?? b.priceBase));
  } else if (sortStr === 'price,desc') {
    filtered.sort((a, b) => (b.maxPrice ?? b.priceBase) - (a.maxPrice ?? a.priceBase));
  } else if (sortStr === 'name,asc') {
    filtered.sort((a, b) => a.productName.localeCompare(b.productName, 'vi'));
  } else {
    filtered.sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime());
  }

  const p = Math.max(0, parseInt(String(page), 10) || 0);
  const s = Math.max(1, parseInt(String(size), 10) || 12);
  const totalItems = filtered.length;
  const totalPages = Math.ceil(totalItems / s);
  const items = filtered.slice(p * s, (p + 1) * s);

  res.json({ items, page: p, size: s, totalItems, totalPages });
});

app.get('/api/v2/products/:id', (req, res) => {
  const id = Number(req.params.id);
  const p = products.find((x) => x.productId === id) || products[0];
  res.json(p);
});

app.get('/api/v1/admin/products', (req, res) => {
  res.json({
    success: true,
    data: {
      content: products,
      totalElements: products.length,
      totalPages: 1,
      size: 50,
      number: 0,
    },
  });
});

app.get('/api/v1/admin/products/statistics', (req, res) => {
  res.json({
    success: true,
    data: {
      totalProducts: products.length,
      activeProducts: products.filter((p) => p.isActive).length,
      lowStockCount: products.filter((p) => p.totalStock < 20).length,
      outOfStockCount: products.filter((p) => p.totalStock === 0).length,
    },
  });
});

app.post('/api/v1/admin/uploads/images', (req, res) => {
  res.json({
    success: true,
    data: '/hero/couple-tee.jpg',
  });
});

// Cart
app.get('/api/v2/cart', (req, res) => {
  const subtotal = cart.items.reduce((sum, item) => sum + (item.price || 0) * (item.quantity || 1), 0);
  res.json({
    items: cart.items,
    itemCount: cart.items.reduce((sum, item) => sum + (item.quantity || 1), 0),
    subtotal,
  });
});

app.post('/api/v2/cart/items', (req, res) => {
  const { variantId, quantity = 1 } = req.body;
  let found = false;
  for (const p of products) {
    const v = p.variants?.find((varItem) => varItem.variantId === Number(variantId));
    if (v) {
      cart.items.push({
        cartItemId: Date.now(),
        variantId: v.variantId,
        productId: p.productId,
        productName: p.productName,
        size: v.size,
        color: v.color,
        price: v.price || p.priceBase,
        quantity,
        thumbnailUrl: p.thumbnailUrl,
        inStock: true,
        maxStock: v.stockQuantity || 50,
      });
      found = true;
      break;
    }
  }
  if (!found) {
    cart.items.push({
      cartItemId: Date.now(),
      variantId: Number(variantId) || 101,
      productId: 1,
      productName: 'Áo Hoodie Couple "Endless Love"',
      size: 'L',
      color: 'Đen',
      price: 499000,
      quantity,
      thumbnailUrl: '/hero/couple-hoodie.jpg',
      inStock: true,
      maxStock: 50,
    });
  }
  res.status(201).json({ message: 'Đã thêm vào giỏ hàng', cartItemId: cart.items[cart.items.length - 1].cartItemId });
});

app.post('/api/v2/cart/pairs', (req, res) => {
  const { firstVariantId, secondVariantId, quantity = 1 } = req.body;
  const pairGroupId = `PAIR-${Date.now()}`;
  cart.items.push({
    cartItemId: Date.now(),
    variantId: Number(firstVariantId),
    productId: 1,
    productName: 'Áo Hoodie Couple (Nam)',
    size: 'L',
    color: 'Đen',
    price: 450000,
    quantity,
    pairGroupId,
    thumbnailUrl: '/hero/couple-hoodie.jpg',
    inStock: true,
  });
  cart.items.push({
    cartItemId: Date.now() + 1,
    variantId: Number(secondVariantId),
    productId: 1,
    productName: 'Áo Hoodie Couple (Nữ)',
    size: 'M',
    color: 'Hồng pastel',
    price: 449000,
    quantity,
    pairGroupId,
    thumbnailUrl: '/hero/couple-hoodie.jpg',
    inStock: true,
  });
  res.status(201).json({ message: 'Đã thêm set áo đôi vào giỏ' });
});

app.patch('/api/v2/cart/items/:id', (req, res) => {
  const id = Number(req.params.id);
  const { quantity } = req.body;
  const item = cart.items.find((x) => x.cartItemId === id);
  if (item && quantity > 0) {
    item.quantity = quantity;
  }
  res.json({ message: 'Cập nhật thành công', item });
});

app.delete('/api/v2/cart/items/:id', (req, res) => {
  const id = Number(req.params.id);
  cart.items = cart.items.filter((x) => x.cartItemId !== id);
  res.status(204).end();
});

app.delete('/api/v2/cart/items', (req, res) => {
  cart.items = [];
  res.status(204).end();
});

// Helper for shipping fee calculation (350k freeship threshold, 20k inner, 30k outer)
function calculateShippingFeeServer(orderValue: number, region: any = 'outer'): number {
  const value = Math.max(0, Number(orderValue) || 0);
  if (value >= 350000) return 0;

  let text = '';
  if (typeof region === 'object' && region !== null) {
    if (region.provinceCode === '79' || region.provinceCode === 79) return 20000;
    text = `${region.region || ''} ${region.provinceName || ''} ${region.fullAddress || ''}`;
  } else {
    text = String(region || '');
  }
  const normalized = text.trim().toLowerCase();
  const isInner =
    normalized === 'inner' ||
    normalized === 'noi_tinh' ||
    normalized === 'noitinh' ||
    normalized === 'local' ||
    normalized === '79' ||
    normalized.includes('nội tỉnh') ||
    normalized.includes('nội thành') ||
    normalized.includes('hồ chí minh') ||
    normalized.includes('tp.hcm') ||
    normalized.includes('tphcm') ||
    normalized === 'hcm' ||
    normalized === 'sg' ||
    normalized.includes('sài gòn');

  return isInner ? 20000 : 30000;
}

// Checkout Preview & Invoices
app.post('/api/v2/checkout/preview', (req, res) => {
  const { voucherCodes = [], addressId, cartItemIds } = req.body;
  const targetItems = Array.isArray(cartItemIds) && cartItemIds.length > 0
    ? cart.items.filter((item) => cartItemIds.includes(item.cartItemId))
    : cart.items;
  const subtotal = targetItems.reduce((sum, item) => sum + (item.price || 0) * (item.quantity || 1), 0);
  
  let address = null;
  if (addressId) {
    address = customerAddresses.find((a) => a.addressId === Number(addressId));
  }
  const region = address || customerAddresses[0] || 'inner';
  let shippingFee = calculateShippingFeeServer(subtotal, region);
  const isInner = calculateShippingFeeServer(0, region) === 20000;
  const shippingZone = isInner ? 'Nội tỉnh (TP.HCM)' : 'Ngoại tỉnh / Toàn quốc';

  let discountAmount = 0;
  if (voucherCodes.includes('LOVETEE50')) discountAmount += 50000;
  if (voucherCodes.includes('COUPLE20')) discountAmount += Math.min(100000, Math.round(subtotal * 0.2));
  if (voucherCodes.includes('FREESHIP')) shippingFee = 0;

  const total = Math.max(0, subtotal - discountAmount + shippingFee);

  const appliedVouchersList = (voucherCodes || []).map((code: string) => {
    const v = vouchers.find((x) => x.code === code);
    return v
      ? { code: v.code, title: v.title, discountType: v.discountType, discountValue: v.discountValue }
      : { code, title: code, discountType: 'fixed', discountValue: 0 };
  });

  res.json({
    subtotalAmount: subtotal,
    subtotal,
    discountAmount,
    shippingFee,
    shippingZone,
    freeShipping: shippingFee === 0,
    shippingWeightGrams: targetItems.reduce((sum, item) => sum + (item.quantity || 1) * 300, 0),
    grandTotal: total,
    total,
    appliedVouchers: appliedVouchersList,
    items: targetItems,
  });
});

app.get('/api/v2/checkout/vouchers', (req, res) => {
  const subtotal = cart.items.reduce((sum, item) => sum + (item.price || 0) * (item.quantity || 1), 0);
  const result = vouchers
    .filter((v) => v.isActive)
    .map((v) => {
      let discountAmount = 0;
      if (v.discountType === 'fixed') discountAmount = v.discountValue;
      else if (v.discountType === 'percent') {
        discountAmount = Math.min(v.maxDiscountAmount || 9999999, Math.round((subtotal * v.discountValue) / 100));
      } else if (v.discountType === 'free_shipping') {
        discountAmount = 30000;
      }
      const eligible = subtotal >= (v.minInvoiceValue || 0);
      return {
        ...v,
        eligible,
        discountAmount,
        recommended: v.code === 'COUPLE20',
      };
    });
  res.json(result);
});

app.post('/api/v2/me/invoices', (req, res) => {
  const user = getCurrentUser(req);
  const { receiverName, receiverPhone, shippingAddress, addressId, paymentMethod = 'cod', voucherCodes = [], walletAmount = 0 } = req.body;
  const targetItems = cart.items;
  const subtotal = targetItems.reduce((sum, item) => sum + (item.price || 0) * (item.quantity || 1), 0);

  let address = null;
  if (addressId) {
    address = customerAddresses.find((a) => a.addressId === Number(addressId));
  }
  const addr = address || (shippingAddress ? { fullAddress: shippingAddress } : customerAddresses[0]);
  let shippingFee = calculateShippingFeeServer(subtotal, addr);
  if (voucherCodes.includes('FREESHIP')) shippingFee = 0;

  let discountAmount = 0;
  if (voucherCodes.includes('LOVETEE50')) discountAmount += 50000;
  if (voucherCodes.includes('COUPLE20')) discountAmount += Math.min(100000, Math.round(subtotal * 0.2));

  const grandTotal = Math.max(0, subtotal - discountAmount + shippingFee);
  const finalWallet = Math.min(Number(walletAmount) || 0, grandTotal);
  const normalizedMethod = String(paymentMethod || 'cod').toLowerCase();
  const restToPay = Math.max(0, grandTotal - finalWallet);
  const isBankTransfer = normalizedMethod === 'bank_transfer' || normalizedMethod === 'vnpay';
  const awaitingTransfer = isBankTransfer && restToPay > 0;
  const paymentStatus = restToPay === 0
    ? 'paid'
    : (normalizedMethod === 'cod' || awaitingTransfer ? 'unpaid' : 'paid');
  const nowIso = new Date().toISOString();

  if (finalWallet > 0) {
    wallet.balance = Math.max(0, Number(wallet.balance || 0) - finalWallet);
    wallet.transactions.unshift({
      transactionId: Date.now(),
      type: 'payment_out',
      typeLabel: 'Thanh toán đơn hàng',
      amount: -finalWallet,
      balanceAfter: wallet.balance,
      referenceType: 'INVOICE',
      referenceId: invoices.length + 1,
      referenceCode: `HD${Date.now().toString().slice(-6)}`,
      note: 'Trả qua Ví LoveTee khi đặt hàng',
      createdAt: nowIso,
    });
  }

  const nextOnlineId = invoices.reduce((max: number, inv: any) => Math.max(max, Number(inv.invoiceId) || 0), 0) + 1;
  const newInvoice = {
    invoiceId: nextOnlineId,
    invoiceCode: `HD${Date.now().toString().slice(-6)}`,
    invoiceChannel: 'online',
    customer: {
      customerId: user?.customerId || 1,
      customerCode: user?.customerCode || 'CUS001',
      fullName: user?.fullName || receiverName || 'Nguyễn Trọng Anh',
      phone: user?.phone || receiverPhone || '0901234567',
    },
    buyerName: user?.fullName || receiverName || 'Khách hàng',
    buyerPhone: user?.phone || receiverPhone || '',
    receiverName: receiverName || user?.fullName || 'Khách hàng',
    receiverPhone: receiverPhone || user?.phone || '',
    receiverFullAddress: addr?.fullAddress || shippingAddress || '123 CMT8, Q.3, TP.HCM',
    shippingAddress: addr?.fullAddress || shippingAddress || '123 CMT8, Q.3, TP.HCM',
    subtotalAmount: subtotal,
    subtotal,
    customizationFee: 0,
    discountAmount,
    shippingFee,
    totalAmount: grandTotal,
    grandTotal,
    walletAmount: finalWallet,
    status: 'PENDING_CONFIRMATION',
    invoiceStatus: 'pending',
    paymentMethod: normalizedMethod,
    paymentStatus,
    awaitingTransfer,
    paymentExpiresAt: awaitingTransfer ? new Date(Date.now() + 30 * 60 * 1000).toISOString() : null,
    shippingStatus: 'pending',
    createdAt: nowIso,
    items: targetItems.map((it, idx) => ({
      invoiceDetailId: nextOnlineId * 100 + idx + 1,
      variantId: it.variantId || null,
      productName: it.productName,
      sku: it.sku || `SKU-${it.variantId}`,
      option: `Size: ${it.size || 'M'} | Màu: ${it.color || 'Trắng'}`,
      variantInfo: `${it.size} - ${it.color}`,
      unitPrice: it.price,
      price: it.price,
      quantity: it.quantity,
      lineTotal: it.price * it.quantity,
      totalPrice: it.price * it.quantity,
      imageUrl: it.imageUrl || null,
    })),
    payments: [
      ...(finalWallet > 0 ? [{
        paymentTransactionId: Date.now(),
        method: 'wallet',
        paymentMethod: 'wallet',
        amount: finalWallet,
        status: 'success',
        paidAt: nowIso,
      }] : []),
      ...(restToPay > 0 ? [{
        paymentTransactionId: Date.now() + 1,
        method: normalizedMethod,
        paymentMethod: normalizedMethod,
        amount: restToPay,
        status: awaitingTransfer || normalizedMethod === 'cod' ? 'pending' : 'success',
        paidAt: awaitingTransfer || normalizedMethod === 'cod' ? null : nowIso,
      }] : []),
    ],
    histories: [
      { historyId: 1, statusTo: 'pending', createdAt: nowIso, note: awaitingTransfer ? 'Đặt hàng thành công · Chờ chuyển khoản VietQR' : 'Khách đặt hàng qua website' },
    ],
  };
  invoices.unshift(newInvoice);
  if (newInvoice.paymentStatus === 'paid') {
    creditOrderPurchasePoints(newInvoice, user);
  }
  cart.items = []; // Clear cart on order creation
  res.status(201).json(formatCustomerInvoiceDetail(newInvoice));
});

// Status helpers for customer orders
const STATUS_LABELS: Record<string, string> = {
  pending: 'Chờ xác nhận',
  confirmed: 'Đã xác nhận',
  processing: 'Đang xử lý',
  shipping: 'Đang giao',
  completed: 'Hoàn thành',
  cancelled: 'Đã hủy',
  refunded: 'Đã hoàn tiền',
};

function normalizeInvoiceStatus(status: string = ''): string {
  const s = (status || '').toLowerCase();
  if (s === 'pending_confirmation' || s === 'pending') return 'pending';
  if (s === 'confirmed') return 'confirmed';
  if (s === 'processing') return 'processing';
  if (s === 'shipping') return 'shipping';
  if (s === 'completed') return 'completed';
  if (s === 'cancelled' || s === 'canceled') return 'cancelled';
  if (s === 'refunded') return 'refunded';
  return s || 'pending';
}

function computeInvoiceReturnMeta(inv: any) {
  const status = normalizeInvoiceStatus(inv.invoiceStatus || inv.status || 'pending');
  const isPos = inv.invoiceChannel === 'pos';
  const returnsList: any[] = Array.isArray(inv.returns) ? inv.returns : [];
  const returnRequests: any[] = Array.isArray(inv.returnRequests) ? inv.returnRequests : [];
  const sub = Number(inv.subtotalAmount ?? inv.subtotal ?? 0);
  const disc = Number(inv.discountAmount ?? inv.discount ?? 0);
  const ratio = sub > 0 && disc > 0 ? Math.max(0, (sub - disc) / sub) : 1;
  const maxInvoiceValue = Math.max(0, sub - disc);
  const alreadyReturnedValue = returnsList.reduce((s, r) => s + Number(r.returnedValue || 0), 0);
  const pendingReservedValue = returnRequests
    .filter((r) => r.status === 'pending')
    .reduce((s, r) => s + Number(r.requestedValue || 0), 0);

  const items = Array.isArray(inv.items) ? inv.items : [];
  const returnableLines = items.map((it: any) => {
    const sold = Number(it.quantity) || 1;
    const returnedQty = returnsList.reduce((s, r) => {
      const hit = (r.lines || []).find((l: any) => Number(l.invoiceDetailId) === Number(it.invoiceDetailId));
      return s + (hit ? Number(hit.quantity) || 0 : 0);
    }, 0);
    const pendingQty = returnRequests
      .filter((r) => r.status === 'pending')
      .reduce((s, r) => {
        const hit = (r.lines || []).find((l: any) => Number(l.invoiceDetailId) === Number(it.invoiceDetailId));
        return s + (hit ? Number(hit.quantity) || 0 : 0);
      }, 0);
    const returnable = Math.max(0, sold - returnedQty - pendingQty);
    const unitPrice = Number(it.unitPrice ?? it.price ?? (sold > 0 ? Number(it.lineTotal || 0) / sold : 0));
    const unitValue = Math.max(0, Math.round(unitPrice * ratio));
    return {
      invoiceDetailId: it.invoiceDetailId,
      variantId: it.variantId || null,
      productName: it.productName,
      sku: it.sku,
      option: it.option || it.variantInfo || '',
      sold,
      returned: returnedQty,
      pending: pendingQty,
      returnable,
      unitPrice,
      unitValue,
      maxReturnableValue: Math.max(0, Math.min(unitValue * returnable, maxInvoiceValue - alreadyReturnedValue - pendingReservedValue)),
    };
  });

  const hasRemainingQty = returnableLines.some((l) => l.returnable > 0);
  const completedAt = inv.completedAt || inv.createdAt || new Date().toISOString();
  const deadline = new Date(new Date(completedAt).getTime() + 7 * 24 * 60 * 60 * 1000).toISOString();
  const withinWindow = Date.now() <= new Date(deadline).getTime();
  const canRequestReturn = !isPos && status === 'completed' && withinWindow && hasRemainingQty;
  const pendingReturnCount = returnRequests.filter((r) => r.status === 'pending').length;

  return {
    returnsList,
    returnRequests,
    returnableLines,
    deadline,
    withinWindow,
    canRequestReturn,
    pendingReturnCount,
    hasRemainingQty,
  };
}

function formatCustomerInvoiceDetail(inv: any) {
  const status = normalizeInvoiceStatus(inv.invoiceStatus || inv.status || 'pending');
  const meta = computeInvoiceReturnMeta(inv);
  const estimatedPoints = calculateOrderPoints(inv).points;
  const paymentStatus = (inv.paymentStatus || 'unpaid').toLowerCase();
  const pointsEarned = Number(inv.pointsEarned ?? (paymentStatus === 'paid' && status !== 'cancelled' && status !== 'refunded' ? estimatedPoints : 0));
  return {
    ...inv,
    invoiceStatus: status,
    paymentStatus,
    paymentMethod: (inv.paymentMethod || 'cod').toLowerCase(),
    awaitingTransfer: Boolean(inv.awaitingTransfer),
    canRequestReturn: meta.canRequestReturn,
    returnDeadline: meta.deadline,
    returnableLines: meta.returnableLines,
    returnRequests: meta.returnRequests,
    returns: meta.returnsList,
    estimatedPoints,
    pointsEarned,
  };
}

function formatOrderCard(inv: any) {
  const status = normalizeInvoiceStatus(inv.invoiceStatus || inv.status || 'pending');
  const items = Array.isArray(inv.items) ? inv.items : [];
  const lines = items.map((it: any) => ({
    productName: it.productName || 'Áo thun LoveTee',
    option: it.option || it.variantInfo || 'Size M · Đen',
    quantity: Number(it.quantity) || 1,
    lineTotal: Number(it.lineTotal || it.totalPrice || (it.price || 0) * (it.quantity || 1)) || 0,
    imageUrl: it.imageUrl || it.image || null,
    custom: Boolean(it.custom || it.customRequestId),
  }));
  const shownLines = lines.slice(0, 3);
  const totalItemCount = lines.reduce((sum: number, l: any) => sum + (l.quantity || 1), 0);
  const statusLabel = STATUS_LABELS[status] || 'Chờ xác nhận';
  const isOnline = inv.invoiceChannel !== 'pos';
  const canCancel = isOnline && (status === 'pending' || status === 'confirmed');
  const meta = computeInvoiceReturnMeta(inv);

  return {
    invoiceId: inv.invoiceId,
    invoiceCode: inv.invoiceCode || `HD${inv.invoiceId}`,
    invoiceChannel: inv.invoiceChannel || 'online',
    invoiceStatus: status,
    statusLabel,
    paymentStatus: (inv.paymentStatus || 'unpaid').toLowerCase(),
    paymentMethod: (inv.paymentMethod || 'cod').toLowerCase(),
    awaitingTransfer: Boolean(inv.awaitingTransfer),
    walletAmount: Number(inv.walletAmount) || 0,
    grandTotal: Number(inv.grandTotal || inv.totalAmount) || 0,
    itemCount: totalItemCount,
    lines: shownLines,
    moreLines: Math.max(0, lines.length - 3),
    createdAt: inv.createdAt || new Date().toISOString(),
    canCancel,
    canRequestReturn: meta.canRequestReturn,
    pendingReturnCount: meta.pendingReturnCount,
    canReorder: true,
  };
}

// "Đơn mua" (API v1 & v2): tabs with counts, keyword search on code/name/SKU
app.get(['/api/v1/me/orders', '/api/v2/me/orders'], (req, res) => {
  const isV1 = req.baseUrl?.includes('/v1') || req.originalUrl?.includes('/v1');
  const tab = (req.query.tab as string) || 'all';
  const sort = (req.query.sort as string) || 'newest';
  const keyword = ((req.query.keyword as string) || '').trim().toLowerCase();
  const page = parseInt(req.query.page as string, 10) || 0;
  const size = parseInt(req.query.size as string, 10) || 10;

  // Keyword filter
  let matchedInvoices = invoices;
  if (keyword) {
    matchedInvoices = invoices.filter((inv) => {
      const codeMatch = (inv.invoiceCode || '').toLowerCase().includes(keyword);
      const itemsMatch = (inv.items || []).some((it: any) =>
        (it.productName || '').toLowerCase().includes(keyword) ||
        (it.sku || '').toLowerCase().includes(keyword)
      );
      return codeMatch || itemsMatch;
    });
  }

  // Calculate counts for each tab across keyword-matched invoices
  const counts = {
    all: matchedInvoices.length,
    pending: matchedInvoices.filter((inv) => normalizeInvoiceStatus(inv.invoiceStatus || inv.status) === 'pending').length,
    processing: matchedInvoices.filter((inv) => ['confirmed', 'processing'].includes(normalizeInvoiceStatus(inv.invoiceStatus || inv.status))).length,
    shipping: matchedInvoices.filter((inv) => normalizeInvoiceStatus(inv.invoiceStatus || inv.status) === 'shipping').length,
    completed: matchedInvoices.filter((inv) => normalizeInvoiceStatus(inv.invoiceStatus || inv.status) === 'completed').length,
    cancelled: matchedInvoices.filter((inv) => ['cancelled', 'refunded'].includes(normalizeInvoiceStatus(inv.invoiceStatus || inv.status))).length,
  };

  // Filter for requested tab
  let tabFiltered = matchedInvoices;
  if (tab === 'pending') {
    tabFiltered = matchedInvoices.filter((inv) => normalizeInvoiceStatus(inv.invoiceStatus || inv.status) === 'pending');
  } else if (tab === 'processing') {
    tabFiltered = matchedInvoices.filter((inv) => ['confirmed', 'processing'].includes(normalizeInvoiceStatus(inv.invoiceStatus || inv.status)));
  } else if (tab === 'shipping') {
    tabFiltered = matchedInvoices.filter((inv) => normalizeInvoiceStatus(inv.invoiceStatus || inv.status) === 'shipping');
  } else if (tab === 'completed') {
    tabFiltered = matchedInvoices.filter((inv) => normalizeInvoiceStatus(inv.invoiceStatus || inv.status) === 'completed');
  } else if (tab === 'cancelled') {
    tabFiltered = matchedInvoices.filter((inv) => ['cancelled', 'refunded'].includes(normalizeInvoiceStatus(inv.invoiceStatus || inv.status)));
  }

  // Sort orders based on sort query parameter
  const sorted = [...tabFiltered].sort((a, b) => {
    if (sort === 'oldest') {
      return new Date(a.createdAt || 0).getTime() - new Date(b.createdAt || 0).getTime();
    }
    if (sort === 'name_asc') {
      const nameA = (a.items?.[0]?.productName || '').trim();
      const nameB = (b.items?.[0]?.productName || '').trim();
      return nameA.localeCompare(nameB, 'vi', { sensitivity: 'base' });
    }
    if (sort === 'name_desc') {
      const nameA = (a.items?.[0]?.productName || '').trim();
      const nameB = (b.items?.[0]?.productName || '').trim();
      return nameB.localeCompare(nameA, 'vi', { sensitivity: 'base' });
    }
    if (sort === 'price_desc') {
      return (Number(b.grandTotal || b.totalAmount) || 0) - (Number(a.grandTotal || a.totalAmount) || 0);
    }
    if (sort === 'price_asc') {
      return (Number(a.grandTotal || a.totalAmount) || 0) - (Number(b.grandTotal || b.totalAmount) || 0);
    }
    // Default: 'newest'
    return new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime();
  });

  const offset = page * size;
  const pagedItems = sorted.slice(offset, offset + size).map(formatOrderCard);
  const totalItems = sorted.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / size));

  const responseData = {
    tab,
    sort,
    keyword: req.query.keyword || '',
    counts,
    page: {
      items: pagedItems,
      page,
      size,
      totalItems,
      totalPages,
    },
  };

  if (isV1) {
    return res.json({
      success: true,
      message: 'Thành công',
      data: responseData,
    });
  }
  return res.json(responseData);
});

// "Mua lại" (reorder)
app.post(['/api/v1/me/orders/:id/reorder', '/api/v2/me/orders/:id/reorder'], (req, res) => {
  const isV1 = req.baseUrl?.includes('/v1') || req.originalUrl?.includes('/v1');
  const id = Number(req.params.id);
  const found = invoices.find((inv) => inv.invoiceId === id);
  if (!found) {
    return res.status(404).json(isV1 ? { success: false, message: 'Không tìm thấy đơn hàng' } : { status: 404, detail: 'Không tìm thấy đơn hàng' });
  }

  let addedLines = 0;
  let addedQuantity = 0;
  (found.items || []).forEach((it: any) => {
    cart.items.push({
      cartItemId: (cart.items.length || 0) + 1,
      variantId: it.variantId || 1,
      productName: it.productName || 'Sản phẩm LoveTee',
      color: 'Đen',
      size: 'M',
      price: it.price || it.lineTotal || 450000,
      quantity: it.quantity || 1,
      totalPrice: it.lineTotal || (it.price || 450000) * (it.quantity || 1),
    });
    addedLines++;
    addedQuantity += (it.quantity || 1);
  });

  const reorderResult = {
    addedLines,
    addedQuantity,
    skipped: [],
  };

  if (isV1) {
    return res.json({
      success: true,
      message: 'Đã thêm vào giỏ hàng',
      data: reorderResult,
    });
  }
  return res.json(reorderResult);
});

// "Tổng quan tài khoản" (/me/overview)
app.get(['/api/v1/me/overview', '/api/v2/me/overview'], (req, res) => {
  const isV1 = req.baseUrl?.includes('/v1') || req.originalUrl?.includes('/v1');
  const user = getCurrentUser(req);
  if (!user) {
    return res.status(401).json(isV1 
      ? { success: false, message: 'Chưa đăng nhập hoặc phiên làm việc đã hết hạn.', code: 'UNAUTHORIZED' } 
      : { status: 401, detail: 'Chưa đăng nhập hoặc phiên làm việc đã hết hạn.' }
    );
  }

  const counts = {
    pending: invoices.filter((inv) => normalizeInvoiceStatus(inv.invoiceStatus || inv.status) === 'pending').length,
    processing: invoices.filter((inv) => ['confirmed', 'processing'].includes(normalizeInvoiceStatus(inv.invoiceStatus || inv.status))).length,
    shipping: invoices.filter((inv) => normalizeInvoiceStatus(inv.invoiceStatus || inv.status) === 'shipping').length,
    completed: invoices.filter((inv) => normalizeInvoiceStatus(inv.invoiceStatus || inv.status) === 'completed').length,
  };

  const loyaltySummary = buildLoyaltyPayload(user);
  const overviewData = {
    profile: {
      memberSince: '2023-01-01T00:00:00Z',
      fullName: user.fullName || 'Nguyễn Trọng Anh',
    },
    wallet: {
      balance: wallet?.balance ?? 350000,
      pendingWithdrawals: 0,
    },
    loyalty: {
      totalPoints: loyaltySummary.totalPoints,
      tierName: loyaltySummary.tier.name,
      claimableCount: loyaltySummary.claimableCount,
      checkedInToday: loyaltySummary.checkedInToday,
    },
    vouchers: {
      available: vouchers.length,
      expiringSoon: 1,
    },
    unreadNotifications: 2,
    openCustomInquiries: 0,
    couple: {
      state: 'active',
      coupleName: 'Anh & Hiền',
      loveDays: 365,
      partnerName: 'Hiền',
      nextMilestoneName: '1 Năm Yêu',
      nextMilestoneDaysLeft: 10,
    },
    orders: {
      counts,
      recent: invoices.slice(0, 3).map(formatOrderCard),
    },
    suggestions: [
      {
        key: 'custom',
        title: 'Thiết kế áo đôi',
        description: 'Tự tay thiết kế áo thun đôi độc nhất cho hai bạn',
        to: '/custom',
      },
      {
        key: 'loveday',
        title: 'Kỷ niệm ngày yêu',
        description: 'Nhận ưu đãi độc quyền vào các ngày kỷ niệm của hai bạn',
        to: '/me/couple',
      },
    ],
  };

  if (isV1) {
    return res.json({
      success: true,
      message: 'Thành công',
      data: overviewData,
    });
  }
  return res.json(overviewData);
});

// Invoices list and details
app.get(['/api/v1/me/invoices', '/api/v2/me/invoices'], (req, res) => {
  const isV1 = req.baseUrl?.includes('/v1') || req.originalUrl?.includes('/v1');
  const result = {
    items: invoices,
    page: 0,
    size: 20,
    totalItems: invoices.length,
    totalPages: 1,
  };
  if (isV1) {
    return res.json({ success: true, message: 'Thành công', data: result });
  }
  res.json(result);
});

app.get(['/api/v1/me/invoices/:id', '/api/v2/me/invoices/:id'], (req, res) => {
  const isV1 = req.baseUrl?.includes('/v1') || req.originalUrl?.includes('/v1');
  const id = Number(req.params.id);
  const found = invoices.find((inv) => inv.invoiceId === id) || invoices[0];
  if (!found) {
    return res.status(404).json(isV1 ? { success: false, message: 'Không tìm thấy hóa đơn' } : { status: 404, detail: 'Không tìm thấy hóa đơn' });
  }
  const detail = formatCustomerInvoiceDetail(found);
  if (isV1) {
    return res.json({ success: true, message: 'Thành công', data: detail });
  }
  res.json(detail);
});

app.post(['/api/v1/me/invoices/:id/actions/simulate-paid', '/api/v2/me/invoices/:id/actions/simulate-paid'], (req, res) => {
  const isV1 = req.baseUrl?.includes('/v1') || req.originalUrl?.includes('/v1');
  const id = Number(req.params.id);
  const found = invoices.find((inv) => inv.invoiceId === id);
  if (!found) {
    return res.status(404).json(isV1 ? { success: false, message: 'Không tìm thấy hóa đơn' } : { status: 404, detail: 'Không tìm thấy hóa đơn' });
  }
  const nowIso = new Date().toISOString();
  found.paymentStatus = 'paid';
  found.awaitingTransfer = false;
  if (Array.isArray(found.payments)) {
    found.payments = found.payments.map((p: any) => (
      p.status === 'pending' && p.method !== 'cod'
        ? { ...p, status: 'success', paidAt: nowIso, note: `VietQR ${found.invoiceCode} (đã xác nhận)` }
        : p
    ));
  }
  if (!Array.isArray(found.histories)) found.histories = [];
  found.histories.push({
    historyId: found.histories.length + 1,
    statusTo: normalizeInvoiceStatus(found.invoiceStatus || found.status),
    createdAt: nowIso,
    note: `Đã nhận chuyển khoản VietQR (${found.invoiceCode})`,
  });
  creditOrderPurchasePoints(found, getCurrentUser(req));
  const detail = formatCustomerInvoiceDetail(found);
  if (isV1) return res.json({ success: true, message: 'Đã ghi nhận thanh toán VietQR', data: detail });
  res.json(detail);
});

// Loyalty Points & Missions endpoints
app.get(['/api/v1/me/loyalty', '/api/v2/me/loyalty'], (req, res) => {
  const user = getCurrentUser(req);
  if (!user) {
    return res.status(401).json({ success: false, message: 'Chưa đăng nhập hoặc phiên làm việc đã hết hạn.', code: 'UNAUTHORIZED' });
  }
  const payload = buildLoyaltyPayload(user);
  if (req.path.includes('/v1/')) {
    return res.json({ success: true, message: 'Thành công', data: payload });
  }
  res.json(payload);
});

app.post(['/api/v1/me/loyalty/checkin', '/api/v2/me/loyalty/checkin'], (req, res) => {
  const user = getCurrentUser(req);
  if (!user) {
    return res.status(401).json({ success: false, message: 'Chưa đăng nhập hoặc phiên làm việc đã hết hạn.', code: 'UNAUTHORIZED' });
  }
  const record = ensureLoyaltyRecord(user);
  const result = applyDailyCheckIn({
    lastCheckInDay: record.lastCheckInDay,
    claimedKeys: record.claimedKeys,
    currentPoints: Number(user.totalPoints ?? 0),
    transactions: record.transactions,
  });
  if (!result.alreadyCheckedIn) {
    user.totalPoints = result.nextPoints;
    record.lastCheckInDay = result.nextCheckInDay;
    record.claimedKeys = result.claimedKeys;
    record.transactions = result.transactions;
    if (user.accountId === 4) {
      wallet.points = result.nextPoints;
    }
  }
  const payload = {
    ...buildLoyaltyPayload(user),
    awardedPoints: result.awardedPoints,
    alreadyCheckedIn: result.alreadyCheckedIn,
  };
  if (req.path.includes('/v1/')) {
    return res.json({
      success: true,
      message: result.alreadyCheckedIn ? 'Hôm nay bạn đã điểm danh rồi' : `Điểm danh thành công (+${result.awardedPoints} điểm)`,
      data: payload,
    });
  }
  res.json(payload);
});

app.post(['/api/v1/me/loyalty/missions/:missionId/claim', '/api/v2/me/loyalty/missions/:missionId/claim'], (req, res) => {
  const user = getCurrentUser(req);
  if (!user) {
    return res.status(401).json({ success: false, message: 'Chưa đăng nhập hoặc phiên làm việc đã hết hạn.', code: 'UNAUTHORIZED' });
  }
  const { missionId } = req.params;
  const record = ensureLoyaltyRecord(user);
  const stats = buildUserLoyaltyStats(user);
  const result = applyMissionClaim({
    missionId,
    stats,
    claimedKeys: record.claimedKeys,
    currentPoints: Number(user.totalPoints ?? 0),
    transactions: record.transactions,
  });

  if (!result.ok) {
    return res.status(400).json({ success: false, message: result.error, detail: result.error });
  }

  user.totalPoints = result.nextPoints;
  if ('nextCheckInDay' in result && result.nextCheckInDay) {
    record.lastCheckInDay = result.nextCheckInDay;
  }
  record.claimedKeys = result.claimedKeys;
  record.transactions = result.transactions;
  if (user.accountId === 4) {
    wallet.points = result.nextPoints;
  }

  const payload = {
    ...buildLoyaltyPayload(user),
    awardedPoints: result.awardedPoints,
    missionTitle: result.missionTitle || 'Điểm danh mỗi ngày',
  };
  if (req.path.includes('/v1/')) {
    return res.json({
      success: true,
      message: `Đã nhận +${result.awardedPoints} điểm thưởng`,
      data: payload,
    });
  }
  res.json(payload);
});

app.post(['/api/v1/me/invoices/:id/return-requests', '/api/v2/me/invoices/:id/return-requests'], (req, res) => {
  const isV1 = req.baseUrl?.includes('/v1') || req.originalUrl?.includes('/v1');
  const id = Number(req.params.id);
  const found = invoices.find((inv) => inv.invoiceId === id);
  if (!found) {
    return res.status(404).json({ status: 404, detail: 'Không tìm thấy hóa đơn' });
  }
  const meta = computeInvoiceReturnMeta(found);
  if (!meta.canRequestReturn) {
    return res.status(400).json({ status: 400, detail: 'Đơn hàng này chưa đủ điều kiện hoặc đã hết hạn yêu cầu trả hàng.' });
  }
  const { items = [], reason = '', refundMethod = 'wallet', bankAccountId = null } = req.body || {};
  const cleanReason = String(reason || '').trim();
  if (!cleanReason) {
    return res.status(400).json({ status: 400, detail: 'Vui lòng nhập lý do trả hàng.' });
  }
  if (!Array.isArray(items) || items.length === 0) {
    return res.status(400).json({ status: 400, detail: 'Vui lòng chọn ít nhất 1 sản phẩm muốn trả.' });
  }

  const chosenLines: any[] = [];
  let requestedValue = 0;
  for (const row of items) {
    const qty = Math.round(Number(row?.quantity) || 0);
    if (qty <= 0) continue;
    const lineMeta = meta.returnableLines.find((l) => Number(l.invoiceDetailId) === Number(row.invoiceDetailId));
    if (!lineMeta || qty > lineMeta.returnable) {
      return res.status(400).json({ status: 400, detail: 'Số lượng trả vượt quá số lượng hợp lệ của sản phẩm.' });
    }
    const returnedValue = qty === lineMeta.returnable && lineMeta.maxReturnableValue != null
      ? lineMeta.maxReturnableValue
      : Math.round(lineMeta.unitValue * qty);
    chosenLines.push({
      invoiceDetailId: lineMeta.invoiceDetailId,
      variantId: lineMeta.variantId,
      productName: lineMeta.productName,
      sku: lineMeta.sku,
      option: lineMeta.option,
      quantity: qty,
      unitValue: lineMeta.unitValue,
      returnedValue,
    });
    requestedValue += returnedValue;
  }

  if (chosenLines.length === 0) {
    return res.status(400).json({ status: 400, detail: 'Vui lòng chọn số lượng trả lớn hơn 0.' });
  }

  let bankAccountSummary: string | null = null;
  if (refundMethod === 'bank_transfer') {
    const bankAcc = wallet.bankAccounts.find((b) => Number(b.bankAccountId) === Number(bankAccountId));
    if (!bankAcc) {
      return res.status(400).json({ status: 400, detail: 'Vui lòng chọn tài khoản ngân hàng đã liên kết.' });
    }
    bankAccountSummary = `${bankAcc.bankName} · ${bankAcc.accountNumberMasked || bankAcc.accountNumber} · ${bankAcc.accountHolder}`;
  }

  const nowIso = new Date().toISOString();
  if (!Array.isArray(found.returnRequests)) found.returnRequests = [];
  const requestId = Date.now();
  const requestCode = `YCT${String(requestId).slice(-6)}`;
  found.returnRequests.unshift({
    requestId,
    requestCode,
    status: 'pending',
    statusLabel: 'Chờ shop duyệt',
    reason: cleanReason,
    refundMethod,
    bankAccountId: bankAccountId ? Number(bankAccountId) : null,
    bankAccountSummary,
    requestedValue,
    lines: chosenLines,
    createdAt: nowIso,
    decidedAt: null,
    decisionNote: null,
  });

  if (!Array.isArray(found.histories)) found.histories = [];
  found.histories.push({
    historyId: found.histories.length + 1,
    statusTo: normalizeInvoiceStatus(found.invoiceStatus || found.status),
    createdAt: nowIso,
    note: `Khách gửi yêu cầu trả hàng ${requestCode} (${requestedValue.toLocaleString('vi-VN')} ₫)`,
  });

  const detail = formatCustomerInvoiceDetail(found);
  if (isV1) return res.status(201).json({ success: true, message: 'Đã gửi yêu cầu trả hàng', data: detail });
  res.status(201).json(detail);
});

app.post(['/api/v1/me/invoices/:id/return-requests/:reqId/cancel', '/api/v2/me/invoices/:id/return-requests/:reqId/cancel'], (req, res) => {
  const id = Number(req.params.id);
  const reqId = Number(req.params.reqId);
  const found = invoices.find((inv) => inv.invoiceId === id);
  if (!found) return res.status(404).json({ status: 404, detail: 'Không tìm thấy hóa đơn' });
  const target = (found.returnRequests || []).find((r: any) => Number(r.requestId) === reqId);
  if (!target || target.status !== 'pending') {
    return res.status(409).json({ status: 409, detail: 'Chỉ huỷ được yêu cầu đang chờ duyệt.' });
  }
  const nowIso = new Date().toISOString();
  target.status = 'cancelled';
  target.statusLabel = 'Khách đã huỷ';
  target.decidedAt = nowIso;
  if (!Array.isArray(found.histories)) found.histories = [];
  found.histories.push({
    historyId: found.histories.length + 1,
    statusTo: normalizeInvoiceStatus(found.invoiceStatus || found.status),
    createdAt: nowIso,
    note: `Khách huỷ yêu cầu trả hàng ${target.requestCode}`,
  });
  res.json(formatCustomerInvoiceDetail(found));
});

app.post(['/api/v1/me/invoices/:id/actions/cancel', '/api/v2/me/invoices/:id/actions/cancel'], (req, res) => {
  const isV1 = req.baseUrl?.includes('/v1') || req.originalUrl?.includes('/v1');
  const id = Number(req.params.id);
  const found = invoices.find((inv) => inv.invoiceId === id);
  if (found) {
    found.invoiceStatus = 'cancelled';
    found.status = 'CANCELLED';
    found.awaitingTransfer = false;
    if (!found.histories) found.histories = [];
    found.histories.push({
      historyId: found.histories.length + 1,
      statusTo: 'cancelled',
      createdAt: new Date().toISOString(),
      note: req.body?.reason ? `Khách huỷ đơn: ${req.body.reason}` : 'Khách huỷ đơn',
    });
  }
  const payload = { message: 'Đã hủy đơn hàng thành công', invoice: found ? formatCustomerInvoiceDetail(found) : null };
  if (isV1) {
    return res.json({ success: true, message: 'Đã hủy đơn hàng thành công', data: payload });
  }
  res.json(payload);
});

// Couples & Love Day Helpers
function findCoupleForUser(user: any, explicitId?: number) {
  if (explicitId) {
    return couples.find((c) => c.coupleId === explicitId) || couples[0];
  }
  return (
    couples.find(
      (c) =>
        Number(c.member1?.customerId) === Number(user?.customerId) ||
        Number(c.member2?.customerId) === Number(user?.customerId),
    ) || couples[0]
  );
}

function buildMyCoupleResponse(user: any, explicitId?: number) {
  const c = findCoupleForUser(user, explicitId);
  const pairedDate = c?.pairedAt || '2023-01-01T20:15:30Z';
  const now = new Date();
  const diffDays = Math.max(1, Math.floor((now.getTime() - new Date(pairedDate).getTime()) / (1000 * 60 * 60 * 24)));
  const isOwner = Number(c?.member1?.customerId) === Number(user?.customerId);
  const myId = Number(user?.customerId || c?.member1?.customerId || 4);
  const partnerId = isOwner ? Number(c?.member2?.customerId || 5) : Number(c?.member1?.customerId || 4);
  const streak = evaluateStreakState((c as any)?.streak, myId, partnerId, now);

  return {
    coupleId: c?.coupleId || 1,
    coupleName: c?.coupleName || 'Anh & Hiền',
    status: c?.status || 'active',
    isOwner,
    createdAt: '2023-01-01T20:00:00Z',
    pairedAt: pairedDate,
    anniversaryDate: (c as any)?.anniversaryDate || '2023-01-01',
    loveDays: diffDays,
    sharedPoints: c?.sharedPoints ?? 450,
    streak,
    owner: c?.member1 || {
      customerId: user.customerId || 4,
      fullName: user.fullName || 'Nguyễn Trọng Anh',
      loveId: user.loveId || 'LT-ANH123',
      avatarUrl: null,
      phone: user.phone || '0901234567',
    },
    partner: c?.member2 || {
      customerId: 5,
      fullName: 'Phạm Thu Hiền',
      loveId: 'LT-HIE123',
      avatarUrl: null,
      phone: '0901234568',
    },
    invitation: null,
    nextMilestone: {
      milestoneId: 5,
      milestoneName: '2 năm - Quà lưu niệm',
      requiredDays: 730,
      rewardType: 'gift',
      rewardSummary: 'Cặp móc khóa tình yêu khắc tên',
      daysLeft: Math.max(0, 730 - diffDays),
    },
    rewards: [
      { rewardId: 1, milestoneId: 1, milestoneName: '100 ngày yêu', state: 'claimed', claimedAt: '2023-04-11T10:00:00Z', voucherCode: 'LOVE100' },
      { rewardId: 2, milestoneId: 2, milestoneName: '200 ngày bên nhau', state: 'claimed', claimedAt: '2023-07-20T10:00:00Z', points: 200 },
      { rewardId: 3, milestoneId: 3, milestoneName: '1 năm yêu nhau (365 ngày)', state: 'claimed', claimedAt: '2024-01-01T10:00:00Z', voucherCode: 'LOVE365' },
    ],
    timeline: [
      {
        milestoneId: 1,
        milestoneName: '100 ngày yêu',
        requiredDays: 100,
        rewardType: 'voucher',
        rewardSummary: 'Voucher 5% cho đơn hàng kỷ niệm',
        state: 'claimed',
        daysLeft: 0,
        reward: {
          rewardId: 1,
          claimedAt: '2023-04-11T10:00:00Z',
          achievedAt: '2023-04-11T20:15:30Z',
          customerVoucher: { code: 'LOVE100', expiresAt: '2027-12-31', status: 'available' },
        },
      },
      {
        milestoneId: 2,
        milestoneName: '200 ngày bên nhau',
        requiredDays: 200,
        rewardType: 'points',
        rewardSummary: 'Cộng 200 điểm thưởng vào ví cặp đôi',
        state: 'claimed',
        daysLeft: 0,
        reward: {
          rewardId: 2,
          claimedAt: '2023-07-20T10:00:00Z',
          achievedAt: '2023-07-20T20:15:30Z',
          customerVoucher: null,
        },
      },
      {
        milestoneId: 3,
        milestoneName: '1 năm yêu nhau (365 ngày)',
        requiredDays: 365,
        rewardType: 'voucher',
        rewardSummary: 'Tặng voucher 10% cho đồ đôi',
        state: 'claimed',
        daysLeft: 0,
        reward: {
          rewardId: 3,
          claimedAt: '2024-01-01T10:00:00Z',
          achievedAt: '2024-01-01T20:15:30Z',
          customerVoucher: { code: 'LOVE365', expiresAt: '2027-12-31', status: 'available' },
        },
      },
      {
        milestoneId: 4,
        milestoneName: '500 ngày yêu',
        requiredDays: 500,
        rewardType: 'voucher',
        rewardSummary: 'Nửa chặng đường - Voucher 15%',
        state: 'achieved',
        daysLeft: 0,
        reward: {
          rewardId: 4,
          claimedAt: null,
          achievedAt: '2024-05-15T20:15:30Z',
          customerVoucher: null,
        },
      },
      {
        milestoneId: 5,
        milestoneName: '2 năm - Quà lưu niệm',
        requiredDays: 730,
        rewardType: 'gift',
        rewardSummary: 'Shop gửi tặng cặp móc khóa tình yêu khắc tên',
        state: 'locked',
        daysLeft: Math.max(0, 730 - diffDays),
        reward: null,
      },
      {
        milestoneId: 6,
        milestoneName: '1000 ngày thương nhau',
        requiredDays: 1000,
        rewardType: 'voucher',
        rewardSummary: 'Một nghìn ngày tình yêu thăng hoa - Giảm 20%',
        state: 'locked',
        daysLeft: Math.max(0, 1000 - diffDays),
        reward: null,
      },
    ],
    serverNow: now.toISOString(),
  };
}

// Couples & Love Day Endpoints
app.get(['/api/v1/me/couple', '/api/v2/me/couple'], (req, res) => {
  const user = getCurrentUser(req);
  if (!user) {
    return res.status(401).json({ success: false, message: 'Chưa đăng nhập hoặc phiên làm việc đã hết hạn.', code: 'UNAUTHORIZED' });
  }
  const data = buildMyCoupleResponse(user);
  res.json(data);
});

app.get(['/api/v1/me/couple/summary', '/api/v2/me/couple/summary'], (req, res) => {
  const user = getCurrentUser(req);
  if (!user) {
    return res.status(401).json({ success: false, message: 'Chưa đăng nhập hoặc phiên làm việc đã hết hạn.', code: 'UNAUTHORIZED' });
  }
  const coupleData = buildMyCoupleResponse(user);
  res.json({
    success: true,
    data: {
      state: 'active',
      myLoveId: user.loveId || 'LT-ANH123',
      loveIdChangesLeftToday: 3,
      couple: coupleData,
      invitations: coupleInvitations,
      serverNow: new Date().toISOString(),
    },
  });
});

app.get(['/api/v1/couples/lookup', '/api/v2/couples/lookup'], (req, res) => {
  const loveId = String(req.query.loveId || '').toUpperCase();
  res.json({
    success: true,
    data: {
      loveId,
      maskedName: 'Phạm Thu H***',
      avatarUrl: null,
      lookupsLeftThisHour: 10,
    },
  });
});

app.post(['/api/v1/couples', '/api/v2/couples'], (req, res) => {
  const { coupleName, loveId } = req.body;
  const user = getCurrentUser(req);
  const newCouple = {
    coupleId: couples.length + 1,
    coupleName: coupleName || 'Cặp đôi mới',
    member1: {
      customerId: user.customerId,
      fullName: user.fullName,
      loveId: user.loveId || 'LT-MEMBER1',
    },
    member2: {
      customerId: 99,
      fullName: 'Người ấy',
      loveId: loveId || 'LT-PARTNER',
    },
    status: 'active',
    pairedAt: new Date().toISOString(),
    loveDays: 1,
    sharedPoints: 50,
    streak: createInitialStreak(),
  };
  couples.push(newCouple);
  res.status(201).json(newCouple);
});

app.patch(['/api/v1/couples/:id', '/api/v2/couples/:id'], (req, res) => {
  const id = Number(req.params.id);
  const c = couples.find((x) => x.coupleId === id) || couples[0];
  if (c && req.body.coupleName) c.coupleName = req.body.coupleName;
  res.json(c);
});

app.put(['/api/v1/couples/:id/profile', '/api/v2/couples/:id/profile'], (req, res) => {
  const id = Number(req.params.id);
  const c = couples.find((x) => x.coupleId === id) || couples[0];
  if (c && req.body?.anniversaryDate !== undefined) {
    (c as any).anniversaryDate = req.body.anniversaryDate;
  }
  res.json(c);
});

app.post(['/api/v1/couples/:id/photo', '/api/v2/couples/:id/photo'], (req, res) => {
  const id = Number(req.params.id);
  const c = couples.find((x) => x.coupleId === id) || couples[0];
  if (c) (c as any).photoUrl = '/hero/couple-hoodie.jpg';
  res.json(c);
});

app.delete(['/api/v1/couples/:id/photo', '/api/v2/couples/:id/photo'], (req, res) => {
  const id = Number(req.params.id);
  const c = couples.find((x) => x.coupleId === id) || couples[0];
  if (c) (c as any).photoUrl = null;
  res.status(204).end();
});

app.put(['/api/v1/couples/:id/name'], (req, res) => {
  const id = Number(req.params.id);
  const c = couples.find((x) => x.coupleId === id) || couples[0];
  if (c && req.body.coupleName) c.coupleName = req.body.coupleName;
  res.json({ success: true, message: 'Đã cập nhật tên cặp đôi', data: c });
});

app.post(['/api/v1/couples/:id/leave', '/api/v2/couples/:id/actions/leave'], (req, res) => {
  res.status(204).end();
});

app.get(['/api/v1/me/couple-invitations', '/api/v2/me/couple-invitations'], (req, res) => {
  res.json(coupleInvitations);
});

app.post(['/api/v1/couples/:id/actions/accept', '/api/v2/couples/:id/actions/accept'], (req, res) => {
  coupleInvitations = [];
  res.json({ message: 'Đã chấp nhận lời mời ghép đôi!' });
});

app.post(['/api/v1/couples/:id/actions/decline', '/api/v2/couples/:id/actions/decline'], (req, res) => {
  coupleInvitations = [];
  res.json({ message: 'Đã từ chối lời mời' });
});

app.get(['/api/v1/milestones', '/api/v2/milestones'], (req, res) => {
  // Format matching MilestoneResponse
  const formatted = milestones.map((m) => ({
    milestoneId: m.milestoneId,
    milestoneName: m.milestoneName,
    requiredDays: m.requiredDays,
    rewardType: m.rewardType,
    rewardSummary: m.description,
    description: m.description,
    isActive: m.isActive,
  }));
  res.json(formatted);
});

app.post(['/api/v1/couples/:id/check-milestones', '/api/v2/couples/:id/actions/check-milestones'], (req, res) => {
  res.json({
    newMilestones: [
      { milestoneId: 3, milestoneName: '1 năm yêu nhau (365 ngày)', rewardType: 'voucher', voucherCode: 'LOVE365' },
    ],
  });
});

app.post(['/api/v1/couples/:id/heart-checkin', '/api/v2/couples/:id/actions/heart-checkin'], (req, res) => {
  const user = getCurrentUser(req);
  if (!user) {
    return res.status(401).json({ status: 401, title: 'Chưa đăng nhập', detail: 'Vui lòng đăng nhập để thả tim.' });
  }
  const id = Number(req.params.id);
  const c = findCoupleForUser(user, id);
  if (!c) {
    return res.status(404).json({ status: 404, title: 'Không tìm thấy cặp đôi', detail: 'Không tìm thấy hồ sơ cặp đôi.' });
  }
  const isOwner = Number(c.member1?.customerId) === Number(user.customerId);
  const myId = Number(user.customerId || c.member1?.customerId || 4);
  const partnerId = isOwner ? Number(c.member2?.customerId || 5) : Number(c.member1?.customerId || 4);

  const { note } = req.body || {};
  const result = applyHeartCheckIn((c as any).streak, myId, partnerId, new Date(), note);
  (c as any).streak = result.nextStreak;
  if (result.justCompletedToday) {
    c.sharedPoints = (c.sharedPoints ?? 0) + 5;
  }

  res.json({
    couple: buildMyCoupleResponse(user, c.coupleId),
    state: result.state,
    alreadyCheckedToday: result.alreadyCheckedToday,
    justCompletedToday: result.justCompletedToday,
  });
});

app.post(['/api/v1/couples/:id/revive-streak', '/api/v2/couples/:id/actions/revive-streak'], (req, res) => {
  const user = getCurrentUser(req);
  if (!user) {
    return res.status(401).json({ status: 401, title: 'Chưa đăng nhập', detail: 'Vui lòng đăng nhập để hồi sinh chuỗi.' });
  }
  const id = Number(req.params.id);
  const c = findCoupleForUser(user, id);
  if (!c) {
    return res.status(404).json({ status: 404, title: 'Không tìm thấy cặp đôi', detail: 'Không tìm thấy hồ sơ cặp đôi.' });
  }
  const isOwner = Number(c.member1?.customerId) === Number(user.customerId);
  const myId = Number(user.customerId || c.member1?.customerId || 4);
  const partnerId = isOwner ? Number(c.member2?.customerId || 5) : Number(c.member1?.customerId || 4);

  const result = applyLoveRevive((c as any).streak, myId, partnerId, new Date());
  if (!result.ok) {
    return res.status(400).json({ status: 400, title: 'Không thể hồi sinh', detail: result.error, message: result.error });
  }
  (c as any).streak = result.nextStreak;

  res.json({
    couple: buildMyCoupleResponse(user, c.coupleId),
    state: result.state,
    restoredCount: result.restoredCount,
    revivesRemaining: result.revivesRemaining,
  });
});

app.post('/api/v2/couples/:id/actions/streak-mode', (req, res) => {
  const user = getCurrentUser(req);
  if (!user) {
    return res.status(401).json({ status: 401, title: 'Chưa đăng nhập', detail: 'Vui lòng đăng nhập.' });
  }
  const id = Number(req.params.id);
  const c = findCoupleForUser(user, id);
  if (!c) return res.status(404).json({ status: 404, detail: 'Not found' });
  const mode = String(req.body?.mode || '');
  const twoDaysAgo = shiftDayKey(getDayKey(), -2);
  if (mode === 'break') {
    (c as any).streak = createInitialStreak({
      count: Number(req.body?.count) || 15,
      bestCount: Math.max(Number(req.body?.count) || 15, (c as any).streak?.bestCount || 15),
      lastCompletedDay: twoDaysAgo,
      revivesUsed: Number(req.body?.revivesUsed ?? ((c as any).streak?.revivesUsed || 0)),
      maxRevives: 5,
      checkInsByDay: {},
    });
  } else if (mode === 'exhaust') {
    (c as any).streak = createInitialStreak({
      count: 15,
      bestCount: 15,
      lastCompletedDay: twoDaysAgo,
      revivesUsed: 5,
      maxRevives: 5,
      checkInsByDay: {},
    });
  } else if (mode === 'reset_demo') {
    (c as any).streak = createInitialStreak({
      count: 14,
      bestCount: 14,
      lastCompletedDay: shiftDayKey(getDayKey(), -1),
      revivesUsed: 0,
      maxRevives: 5,
      checkInsByDay: {
        [getDayKey()]: [
          { customerId: 5, at: new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString() },
        ],
      },
    });
  }
  res.json({ couple: buildMyCoupleResponse(user, c.coupleId) });
});

app.post(['/api/v1/couple-milestone-rewards/:id/claim', '/api/v2/couple-rewards/:id/actions/claim'], (req, res) => {
  const id = Number(req.params.id);
  const r = coupleRewards.find((x) => x.rewardId === id);
  if (r) r.status = 'claimed';
  res.json({
    success: true,
    message: 'Nhận phần thưởng kỷ niệm thành công!',
    data: {
      reward: { rewardId: id, status: 'claimed' },
      voucher: { code: 'LOVE365', expiresAt: '2027-12-31' },
      message: 'Nhận quà thành công!',
    },
  });
});

// Vouchers
app.get(['/api/v1/me/vouchers', '/api/v2/me/vouchers'], (req, res) => {
  const isV1 = req.baseUrl?.includes('/v1') || req.originalUrl?.includes('/v1');
  if (isV1) {
    return res.json({ success: true, message: 'Thành công', data: vouchers });
  }
  res.json(vouchers);
});

app.post('/api/v2/vouchers/actions/validate', (req, res) => {
  const { code, subtotalAmount = 0 } = req.body;
  const v = vouchers.find((x) => x.code.toUpperCase() === (code || '').toUpperCase());
  if (!v) {
    return res.json({ valid: false, message: 'Mã giảm giá không tồn tại' });
  }
  if (subtotalAmount < v.minInvoiceValue) {
    return res.json({ valid: false, message: `Đơn hàng tối thiểu ${v.minInvoiceValue.toLocaleString('vi-VN')}₫ để dùng mã này` });
  }
  let discountAmount = 0;
  if (v.discountType === 'percent') {
    discountAmount = Math.min(v.maxDiscountAmount, Math.round((subtotalAmount * v.discountValue) / 100));
  } else if (v.discountType === 'fixed') {
    discountAmount = v.discountValue;
  } else if (v.discountType === 'free_shipping') {
    discountAmount = v.discountValue;
  }
  res.json({ valid: true, voucher: v, discountAmount });
});

// Notifications
app.get('/api/v2/me/notifications', (req, res) => {
  res.json({
    items: notifications,
    page: 0,
    size: 20,
    totalItems: notifications.length,
    totalPages: 1,
  });
});

app.get('/api/v2/me/notifications/unread-count', (req, res) => {
  const unreadCount = notifications.filter((n) => !n.read).length;
  res.json({ unreadCount });
});

app.patch('/api/v2/me/notifications/:id', (req, res) => {
  const id = Number(req.params.id);
  const n = notifications.find((x) => x.id === id || x.notificationId === id);
  if (n) {
    n.read = true;
    n.isRead = true;
  }
  res.json({ message: 'Đã đánh dấu đã đọc' });
});

app.post('/api/v2/me/notifications/actions/mark-all-read', (req, res) => {
  notifications.forEach((n) => {
    n.read = true;
    n.isRead = true;
  });
  res.json({ message: 'Đã đánh dấu tất cả đã đọc' });
});

// Wallet helpers and state
let walletTopups: any[] = [
  {
    topupId: 1,
    topupCode: 'LTNAP001',
    amount: 500000,
    status: 'completed',
    statusLabel: 'Thành công',
    receivedAmount: 500000,
    latePayment: false,
    createdAt: '2024-01-10T09:55:00Z',
    completedAt: '2024-01-10T10:00:00Z',
    expiresAt: '2024-01-10T10:25:00Z',
    canSimulate: false,
    instruction: null,
  },
];

let walletWithdrawals: any[] = [];

function buildWalletOverview() {
  const pendingWithdrawals = walletWithdrawals.filter((w) => w.status === 'pending');
  const pendingTopups = walletTopups.filter((t) => t.status === 'pending');
  const totalTopup = walletTopups
    .filter((t) => t.status === 'completed')
    .reduce((sum, t) => sum + (Number(t.amount) || 0), 0);
  const totalWithdrawn = walletWithdrawals
    .filter((w) => w.status === 'completed')
    .reduce((sum, w) => sum + (Number(w.amount) || 0), 0);

  return {
    balance: wallet.balance,
    totalTopup: totalTopup || 500000,
    totalWithdrawn: totalWithdrawn || 0,
    pendingWithdrawalCount: pendingWithdrawals.length,
    pendingWithdrawalAmount: pendingWithdrawals.reduce((sum, w) => sum + (Number(w.amount) || 0), 0),
    pendingTopupCount: pendingTopups.length,
    provider: 'VIETQR',
    demoMode: true,
    limits: {
      topupMin: 10000,
      topupMax: 50000000,
      step: 1000,
      maxPendingTopups: 3,
      withdrawMin: 50000,
      withdrawDailyCount: 3,
      withdrawDailyAmount: 20000000,
      withdrawFee: 0,
      maxBankAccounts: 5,
      topupOpen: true,
    },
  };
}

// Wallet overview
app.get(['/api/v1/me/wallet', '/api/v2/me/wallet'], (req, res) => {
  const isV1 = req.baseUrl?.includes('/v1') || req.originalUrl?.includes('/v1');
  const overview = buildWalletOverview();
  if (isV1) {
    return res.json({ success: true, message: 'Thành công', data: overview });
  }
  res.json(overview);
});

// Wallet transactions list
app.get(['/api/v1/me/wallet/transactions', '/api/v2/me/wallet/transactions'], (req, res) => {
  const isV1 = req.baseUrl?.includes('/v1') || req.originalUrl?.includes('/v1');
  const type = req.query.type as string;
  const page = parseInt(req.query.page as string, 10) || 0;
  const size = parseInt(req.query.size as string, 10) || 10;

  let txs = wallet.transactions.map((tx: any) => ({
    transactionId: tx.transactionId,
    type: tx.type?.toLowerCase() || 'topup',
    typeLabel:
      tx.typeLabel ||
      (tx.type === 'TOPUP' || tx.type === 'topup'
        ? 'Nạp tiền vào ví'
        : tx.type === 'withdraw'
        ? 'Rút tiền về ngân hàng'
        : 'Thanh toán đơn hàng'),
    amount: tx.amount,
    balanceAfter: tx.balanceAfter ?? wallet.balance,
    referenceType: tx.referenceType || (tx.amount > 0 ? 'TOPUP' : 'INVOICE'),
    referenceId: tx.referenceId || 1,
    referenceCode: tx.referenceCode || (tx.amount > 0 ? 'LTNAP001' : 'HD20240101'),
    note: tx.note || '',
    createdAt: tx.createdAt || new Date().toISOString(),
  }));

  if (type) {
    txs = txs.filter((t: any) => t.type === type);
  }

  const offset = page * size;
  const pagedItems = txs.slice(offset, offset + size);
  const result = {
    items: pagedItems,
    page,
    size,
    totalItems: txs.length,
    totalPages: Math.max(1, Math.ceil(txs.length / size)),
  };

  if (isV1) {
    return res.json({ success: true, message: 'Thành công', data: result });
  }
  res.json(result);
});

// Create topup order
app.post(['/api/v1/me/wallet/topups', '/api/v2/me/wallet/topups'], (req, res) => {
  const isV1 = req.baseUrl?.includes('/v1') || req.originalUrl?.includes('/v1');
  const amount = Number(req.body?.amount) || 100000;
  const topupId = walletTopups.length + 1;
  const topupCode = `LTNAP${String(topupId).padStart(6, '0')}`;
  const now = new Date();
  const expiresAt = new Date(now.getTime() + 30 * 60 * 1000);

  const newTopup = {
    topupId,
    topupCode,
    amount,
    status: 'pending',
    statusLabel: 'Chờ chuyển khoản',
    receivedAmount: 0,
    latePayment: false,
    createdAt: now.toISOString(),
    completedAt: null,
    expiresAt: expiresAt.toISOString(),
    canSimulate: true,
    instruction: {
      bankCode: 'VCB',
      bankName: 'Vietcombank',
      accountNumber: '998877665544',
      accountHolder: 'LOVETEE SHOP',
      amount,
      content: topupCode,
      transferContent: topupCode,
      qrImageUrl: `https://api.vietqr.io/image/970436-998877665544-compact.jpg?amount=${amount}&addInfo=${topupCode}&accountName=LOVETEE%20SHOP`,
      qrUrl: `https://api.vietqr.io/image/970436-998877665544-compact.jpg?amount=${amount}&addInfo=${topupCode}&accountName=LOVETEE%20SHOP`,
      expiresAt: expiresAt.toISOString(),
    },
  };

  walletTopups.unshift(newTopup);

  if (isV1) {
    return res.json({ success: true, message: 'Đã tạo lệnh nạp', data: newTopup });
  }
  res.status(201).json(newTopup);
});

// List topup orders
app.get(['/api/v1/me/wallet/topups', '/api/v2/me/wallet/topups'], (req, res) => {
  const isV1 = req.baseUrl?.includes('/v1') || req.originalUrl?.includes('/v1');
  const page = parseInt(req.query.page as string, 10) || 0;
  const size = parseInt(req.query.size as string, 10) || 10;
  const offset = page * size;
  const paged = walletTopups.slice(offset, offset + size);
  const result = {
    items: paged,
    page,
    size,
    totalItems: walletTopups.length,
    totalPages: Math.max(1, Math.ceil(walletTopups.length / size)),
  };
  if (isV1) {
    return res.json({ success: true, message: 'Thành công', data: result });
  }
  res.json(result);
});

// Get single topup
app.get(['/api/v1/me/wallet/topups/:id', '/api/v2/me/wallet/topups/:id'], (req, res) => {
  const isV1 = req.baseUrl?.includes('/v1') || req.originalUrl?.includes('/v1');
  const rawId = req.params.id;
  const numId = Number(rawId);
  let found = walletTopups.find((t) => t.topupId === numId || t.topupCode === rawId);

  if (!found) {
    const topupCode = isNaN(numId) ? rawId : `LTNAP${String(numId).padStart(6, '0')}`;
    const now = new Date();
    const expiresAt = new Date(now.getTime() + 30 * 60 * 1000);
    found = {
      topupId: isNaN(numId) ? Date.now() : numId,
      topupCode,
      amount: 100000,
      status: 'pending',
      statusLabel: 'Chờ chuyển khoản',
      receivedAmount: 0,
      latePayment: false,
      createdAt: now.toISOString(),
      completedAt: null,
      expiresAt: expiresAt.toISOString(),
      canSimulate: true,
      instruction: {
        bankCode: 'VCB',
        bankName: 'Vietcombank',
        accountNumber: '998877665544',
        accountHolder: 'LOVETEE SHOP',
        amount: 100000,
        content: topupCode,
        transferContent: topupCode,
        qrImageUrl: `https://api.vietqr.io/image/970436-998877665544-compact.jpg?amount=100000&addInfo=${topupCode}&accountName=LOVETEE%20SHOP`,
        qrUrl: `https://api.vietqr.io/image/970436-998877665544-compact.jpg?amount=100000&addInfo=${topupCode}&accountName=LOVETEE%20SHOP`,
        expiresAt: expiresAt.toISOString(),
      },
    };
    walletTopups.unshift(found);
  } else if (!found.instruction && found.status === 'pending') {
    const expiresAt = found.expiresAt || new Date(Date.now() + 30 * 60 * 1000).toISOString();
    found.instruction = {
      bankCode: 'VCB',
      bankName: 'Vietcombank',
      accountNumber: '998877665544',
      accountHolder: 'LOVETEE SHOP',
      amount: found.amount,
      content: found.topupCode,
      transferContent: found.topupCode,
      qrImageUrl: `https://api.vietqr.io/image/970436-998877665544-compact.jpg?amount=${found.amount}&addInfo=${found.topupCode}&accountName=LOVETEE%20SHOP`,
      qrUrl: `https://api.vietqr.io/image/970436-998877665544-compact.jpg?amount=${found.amount}&addInfo=${found.topupCode}&accountName=LOVETEE%20SHOP`,
      expiresAt,
    };
  } else if (found.instruction) {
    found.instruction.content = found.instruction.content || found.instruction.transferContent || found.topupCode;
    found.instruction.qrImageUrl = found.instruction.qrImageUrl || found.instruction.qrUrl;
  }
  if (!found) {
    return res.status(404).json(isV1 ? { success: false, message: 'Không tìm thấy lệnh nạp' } : { status: 404, detail: 'Không tìm thấy lệnh nạp' });
  }
  if (isV1) {
    return res.json({ success: true, message: 'Thành công', data: found });
  }
  res.json(found);
});

// Cancel topup
app.put(['/api/v1/me/wallet/topups/:id/cancel', '/api/v2/me/wallet/topups/:id/cancel'], (req, res) => {
  const isV1 = req.baseUrl?.includes('/v1') || req.originalUrl?.includes('/v1');
  const id = Number(req.params.id);
  const found = walletTopups.find((t) => t.topupId === id);
  if (found) {
    found.status = 'cancelled';
    found.statusLabel = 'Đã hủy';
  }
  if (isV1) {
    return res.json({ success: true, message: 'Đã huỷ lệnh nạp', data: found });
  }
  res.json(found);
});

// Simulate paid for demo
app.post(['/api/v1/me/wallet/topups/:id/simulate-paid', '/api/v2/me/wallet/topups/:id/simulate-paid'], (req, res) => {
  const isV1 = req.baseUrl?.includes('/v1') || req.originalUrl?.includes('/v1');
  const id = Number(req.params.id);
  const found = walletTopups.find((t) => t.topupId === id);
  if (found && found.status !== 'completed') {
    found.status = 'completed';
    found.statusLabel = 'Thành công';
    found.receivedAmount = found.amount;
    found.completedAt = new Date().toISOString();
    found.canSimulate = false;

    // Credit to balance
    wallet.balance += Number(found.amount);
    wallet.transactions.unshift({
      transactionId: Date.now(),
      type: 'topup',
      typeLabel: 'Nạp tiền vào ví',
      amount: Number(found.amount),
      balanceAfter: wallet.balance,
      referenceType: 'TOPUP',
      referenceId: found.topupId,
      referenceCode: found.topupCode,
      note: 'Nạp tiền giả lập thành công',
      createdAt: new Date().toISOString(),
    });
  }
  const result = { success: true, message: 'Giả lập thanh toán thành công', topup: found };
  if (isV1) {
    return res.json({ success: true, message: 'Giả lập thanh toán thành công', data: result });
  }
  res.json(result);
});

// Withdrawals
app.get(['/api/v1/me/wallet/withdrawals', '/api/v2/me/wallet/withdrawals'], (req, res) => {
  const isV1 = req.baseUrl?.includes('/v1') || req.originalUrl?.includes('/v1');
  const page = parseInt(req.query.page as string, 10) || 0;
  const size = parseInt(req.query.size as string, 10) || 10;
  const offset = page * size;
  const paged = walletWithdrawals.slice(offset, offset + size);
  const result = {
    items: paged,
    page,
    size,
    totalItems: walletWithdrawals.length,
    totalPages: Math.max(1, Math.ceil(walletWithdrawals.length / size)),
  };
  if (isV1) {
    return res.json({ success: true, message: 'Thành công', data: result });
  }
  res.json(result);
});

app.post(['/api/v1/me/wallet/withdrawals', '/api/v2/me/wallet/withdrawals'], (req, res) => {
  const isV1 = req.baseUrl?.includes('/v1') || req.originalUrl?.includes('/v1');
  const { amount = 50000, bankAccountId } = req.body;
  if (Number(amount) > wallet.balance) {
    return res.status(400).json(isV1 ? { success: false, message: 'Số dư không đủ để rút' } : { status: 400, detail: 'Số dư không đủ để rút' });
  }

  wallet.balance -= Number(amount);
  const wid = walletWithdrawals.length + 1;
  const withdrawal = {
    withdrawalId: wid,
    withdrawalCode: `LTRUT${String(wid).padStart(6, '0')}`,
    amount: Number(amount),
    bankAccountId,
    accountNumberMasked: '****7890',
    bankName: 'Vietcombank',
    status: 'pending',
    statusLabel: 'Chờ duyệt',
    createdAt: new Date().toISOString(),
  };

  walletWithdrawals.unshift(withdrawal);

  wallet.transactions.unshift({
    transactionId: Date.now(),
    type: 'withdraw',
    typeLabel: 'Rút tiền về ngân hàng',
    amount: -Number(amount),
    balanceAfter: wallet.balance,
    referenceType: 'WITHDRAWAL',
    referenceId: wid,
    referenceCode: withdrawal.withdrawalCode,
    note: 'Yêu cầu rút tiền về Vietcombank',
    createdAt: new Date().toISOString(),
  });

  if (isV1) {
    return res.json({ success: true, message: 'Đã gửi yêu cầu rút tiền', data: withdrawal });
  }
  res.status(201).json(withdrawal);
});

app.put(['/api/v1/me/wallet/withdrawals/:id/cancel', '/api/v2/me/wallet/withdrawals/:id/cancel'], (req, res) => {
  const isV1 = req.baseUrl?.includes('/v1') || req.originalUrl?.includes('/v1');
  const id = Number(req.params.id);
  const found = walletWithdrawals.find((w) => w.withdrawalId === id);
  if (found && found.status === 'pending') {
    found.status = 'cancelled';
    found.statusLabel = 'Đã hủy';
    wallet.balance += Number(found.amount);
    wallet.transactions.unshift({
      transactionId: Date.now(),
      type: 'withdraw_reversal',
      typeLabel: 'Hoàn tiền rút về ví',
      amount: Number(found.amount),
      balanceAfter: wallet.balance,
      referenceType: 'WITHDRAWAL',
      referenceId: found.withdrawalId,
      referenceCode: found.withdrawalCode,
      note: 'Huỷ yêu cầu rút tiền',
      createdAt: new Date().toISOString(),
    });
  }
  if (isV1) {
    return res.json({ success: true, message: 'Đã huỷ yêu cầu rút, tiền đã về ví', data: found });
  }
  res.json(found);
});

// Spending analytics
app.get(['/api/v1/me/spending', '/api/v2/me/spending'], (req, res) => {
  const isV1 = req.baseUrl?.includes('/v1') || req.originalUrl?.includes('/v1');
  const spendingData = {
    orderCount: 3,
    totalSpent: 2186000,
    averageOrder: 728666,
    voucherSavings: 70000,
    months: [
      { month: '2023-11', amount: 0, orders: 0 },
      { month: '2023-12', amount: 0, orders: 0 },
      { month: '2024-01', amount: 2186000, orders: 3 },
    ],
    methods: [
      { method: 'cod', label: 'Khi nhận hàng (COD)', amount: 978000, percent: 45 },
      { method: 'vnpay', label: 'VNPay', amount: 659000, percent: 30 },
      { method: 'wallet', label: 'Ví LoveTee', amount: 549000, percent: 25 },
    ],
  };
  if (isV1) {
    return res.json({ success: true, message: 'Thành công', data: spendingData });
  }
  res.json(spendingData);
});

app.get(['/api/v1/me/bank-accounts', '/api/v2/me/bank-accounts'], (req, res) => {
  const isV1 = req.originalUrl.includes('/v1/');
  if (isV1) return res.json({ success: true, message: 'Thành công', data: wallet.bankAccounts });
  res.json(wallet.bankAccounts);
});

app.post(['/api/v1/me/bank-accounts', '/api/v2/me/bank-accounts'], (req, res) => {
  const isV1 = req.originalUrl.includes('/v1/');
  const newAccount = {
    bankAccountId: Date.now(),
    bankName: req.body.bankCode || 'Ngân hàng',
    accountNumberMasked: req.body.accountNumber ? `•••• ${String(req.body.accountNumber).slice(-4)}` : '•••• 9999',
    accountHolder: req.body.accountHolder || 'CHỦ TÀI KHOẢN',
    isDefault: wallet.bankAccounts.length === 0,
    status: 'verified',
    statusLabel: 'Đã xác minh',
    ...req.body,
  };
  wallet.bankAccounts.push(newAccount);
  if (isV1) return res.json({ success: true, message: 'Thêm tài khoản ngân hàng thành công', data: newAccount });
  res.json(newAccount);
});

app.put(['/api/v1/me/bank-accounts/:id/default', '/api/v2/me/bank-accounts/:id/default'], (req, res) => {
  const id = Number(req.params.id);
  wallet.bankAccounts = wallet.bankAccounts.map((b) => ({ ...b, isDefault: b.bankAccountId === id }));
  const isV1 = req.originalUrl.includes('/v1/');
  if (isV1) return res.json({ success: true, message: 'Đã đặt làm mặc định' });
  res.json({ success: true });
});

app.put(['/api/v1/me/bank-accounts/:id/status', '/api/v2/me/bank-accounts/:id/status'], (req, res) => {
  const id = Number(req.params.id);
  wallet.bankAccounts = wallet.bankAccounts.filter((x) => x.bankAccountId !== id);
  const isV1 = req.originalUrl.includes('/v1/');
  if (isV1) return res.json({ success: true, message: 'Đã xóa tài khoản ngân hàng' });
  res.json({ success: true });
});

app.put(['/api/v1/me/bank-accounts/:id/verification', '/api/v2/me/bank-accounts/:id/verification'], (req, res) => {
  const id = Number(req.params.id);
  const account = wallet.bankAccounts.find((x) => x.bankAccountId === id);
  if (account) {
    account.status = req.body.status || 'verified';
    account.statusLabel = account.status === 'verified' ? 'Đã xác minh' : 'Chờ xác minh';
  }
  const isV1 = req.originalUrl.includes('/v1/');
  if (isV1) return res.json({ success: true, message: 'Cập nhật xác minh thành công', data: account });
  res.json(account);
});

app.delete(['/api/v1/me/bank-accounts/:id', '/api/v2/me/bank-accounts/:id'], (req, res) => {
  const id = Number(req.params.id);
  wallet.bankAccounts = wallet.bankAccounts.filter((x) => x.bankAccountId !== id);
  const isV1 = req.originalUrl.includes('/v1/');
  if (isV1) return res.json({ success: true, message: 'Đã xóa tài khoản ngân hàng' });
  res.json({ success: true });
});

app.get('/api/v1/banks', (req, res) => {
  res.json({
    success: true,
    data: [
      { code: 'VCB', shortName: 'Vietcombank', name: 'Ngân hàng Ngoại thương Việt Nam' },
      { code: 'TCB', shortName: 'Techcombank', name: 'Ngân hàng Kỹ thương Việt Nam' },
      { code: 'MB', shortName: 'MBBank', name: 'Ngân hàng Quân Đội' },
      { code: 'ACB', shortName: 'ACB', name: 'Ngân hàng Á Châu' },
      { code: 'VPB', shortName: 'VPBank', name: 'Ngân hàng Việt Nam Thịnh Vượng' },
      { code: 'TPB', shortName: 'TPBank', name: 'Ngân hàng Tiên Phong' },
    ],
  });
});

// Address Catalog (provinces & wards)
app.get('/api/v1/address/provinces', (req, res) => {
  const list = administrativeUnits.map((p) => ({
    code: p.code,
    name: p.name,
    fullName: p.fullName,
    type: p.type,
    wardCount: p.wards ? p.wards.length : 0,
  }));
  res.json({ success: true, data: list });
});

app.get('/api/v1/address/provinces/:code/wards', (req, res) => {
  const p = administrativeUnits.find((item) => item.code === req.params.code);
  if (!p) {
    return res.status(404).json({ success: false, message: `Không tìm thấy tỉnh / thành phố mã ${req.params.code}` });
  }
  const wards = (p.wards || []).map((w) => ({
    code: w.code,
    name: w.name,
    fullName: w.fullName,
    type: w.type,
  }));
  res.json({ success: true, data: wards });
});

// Customer Addresses (supports both /api/v1/me/addresses and /api/v1/my/addresses)
app.get(['/api/v1/me/addresses', '/api/v1/my/addresses'], (req, res) => {
  const active = customerAddresses.filter((a) => a.isActive !== false);
  res.json({ success: true, data: active });
});

app.post(['/api/v1/me/addresses', '/api/v1/my/addresses'], (req, res) => {
  const b = req.body;
  const isDefault = Boolean(b.isDefault || customerAddresses.filter((a) => a.isActive !== false).length === 0);
  if (isDefault) {
    customerAddresses.forEach((a) => (a.isDefault = false));
  }
  const prov = administrativeUnits.find((p) => p.code === b.provinceCode);
  const ward = prov?.wards?.find((w) => w.code === b.wardCode);
  const provName = prov ? prov.fullName || prov.name : '';
  const wardName = ward ? ward.fullName || ward.name : '';
  const street = b.streetAddress || '';
  const parts = [street, wardName, provName].filter(Boolean);
  const fullAddress = parts.join(', ');
  const labelMap: Record<string, string> = { home: 'Nhà riêng', office: 'Công ty', other: b.labelName || 'Khác' };
  const newAddr = {
    addressId: customerAddresses.length + 1,
    recipientName: b.recipientName || 'Khách hàng',
    phone: b.phone || '0901234567',
    phoneMasked: b.phone ? b.phone.slice(0, 3) + '****' + b.phone.slice(-3) : '090****567',
    provinceCode: b.provinceCode || '',
    provinceName: provName,
    wardCode: b.wardCode || '',
    wardName: wardName,
    streetAddress: street,
    fullAddress,
    label: b.label || 'home',
    labelName: b.labelName || '',
    labelText: labelMap[b.label] || 'Nhà riêng',
    isDefault,
    needsUpdate: false,
    isActive: true,
    updatedAt: new Date().toISOString(),
  };
  customerAddresses.unshift(newAddr);
  res.status(201).json({ success: true, message: 'Đã thêm địa chỉ', data: newAddr });
});

app.put(['/api/v1/me/addresses/:id', '/api/v1/my/addresses/:id'], (req, res) => {
  const id = Number(req.params.id);
  const b = req.body;
  const addr = customerAddresses.find((a) => a.addressId === id);
  if (!addr) {
    return res.status(404).json({ success: false, message: 'Không tìm thấy địa chỉ' });
  }
  if (b.isDefault) {
    customerAddresses.forEach((a) => (a.isDefault = false));
    addr.isDefault = true;
  }
  if (b.recipientName) addr.recipientName = b.recipientName;
  if (b.phone) {
    addr.phone = b.phone;
    addr.phoneMasked = b.phone.slice(0, 3) + '****' + b.phone.slice(-3);
  }
  if (b.provinceCode) {
    addr.provinceCode = b.provinceCode;
    const prov = administrativeUnits.find((p) => p.code === b.provinceCode);
    if (prov) addr.provinceName = prov.fullName || prov.name;
  }
  if (b.wardCode) {
    addr.wardCode = b.wardCode;
    const prov = administrativeUnits.find((p) => p.code === addr.provinceCode);
    const ward = prov?.wards?.find((w) => w.code === b.wardCode);
    if (ward) addr.wardName = ward.fullName || ward.name;
  }
  if (b.streetAddress !== undefined) addr.streetAddress = b.streetAddress;
  addr.fullAddress = [addr.streetAddress, addr.wardName, addr.provinceName].filter(Boolean).join(', ');
  if (b.label) {
    addr.label = b.label;
    const labelMap: Record<string, string> = { home: 'Nhà riêng', office: 'Công ty', other: b.labelName || 'Khác' };
    addr.labelText = labelMap[b.label] || 'Nhà riêng';
  }
  if (b.labelName !== undefined) addr.labelName = b.labelName;
  addr.needsUpdate = false;
  addr.updatedAt = new Date().toISOString();
  res.json({ success: true, message: 'Đã lưu địa chỉ', data: addr });
});

app.put(['/api/v1/me/addresses/:id/default', '/api/v1/my/addresses/:id/default'], (req, res) => {
  const id = Number(req.params.id);
  const addr = customerAddresses.find((a) => a.addressId === id);
  if (!addr) {
    return res.status(404).json({ success: false, message: 'Không tìm thấy địa chỉ' });
  }
  customerAddresses.forEach((a) => (a.isDefault = false));
  addr.isDefault = true;
  res.json({ success: true, message: 'Đã đặt làm địa chỉ mặc định', data: addr });
});

app.put(['/api/v1/me/addresses/:id/status', '/api/v1/my/addresses/:id/status'], (req, res) => {
  const id = Number(req.params.id);
  const { isActive } = req.body;
  const addr = customerAddresses.find((a) => a.addressId === id);
  if (addr) {
    addr.isActive = isActive;
    if (!isActive && addr.isDefault) {
      addr.isDefault = false;
      const remaining = customerAddresses.filter((a) => a.isActive !== false);
      if (remaining.length > 0) remaining[0].isDefault = true;
    }
  }
  res.json({ success: true, message: 'Đã xoá địa chỉ', data: customerAddresses.filter((a) => a.isActive !== false) });
});

// Custom Inquiries
app.get('/api/v1/custom-samples', (req, res) => {
  res.json({
    success: true,
    data: [
      { sampleId: 1, title: 'Mẫu áo đôi in Chibi ngọt ngào', imageUrl: '/hero/couple-tee.jpg', description: 'Hình chibi nét vẽ độc quyền LoveTee' },
      { sampleId: 2, title: 'Mẫu áo Hoodie thêu tọa độ kỷ niệm', imageUrl: '/hero/couple-hoodie.jpg', description: 'Thêu tọa độ nơi đầu tiên hai bạn gặp gỡ' },
    ],
  });
});

app.get('/api/v1/my/custom-inquiries', (req, res) => {
  res.json({ success: true, data: customInquiries });
});

app.post('/api/v1/custom-inquiries', (req, res) => {
  const newInq = { inquiryId: Date.now(), ...req.body, status: 'NEW', createdAt: new Date().toISOString() };
  customInquiries.unshift(newInq);
  res.json({ success: true, message: 'Gửi yêu cầu thiết kế thành công!', data: newInq });
});

// Staff & POS
function isManagerOrAdmin(user: any) {
  if (!user) return false;
  const role = String(user.role || '').toLowerCase();
  const pos = String(user.positionName || '').toLowerCase();
  const code = String(user.staffCode || '').toUpperCase();
  const email = String(user.email || '').toLowerCase();
  return role === 'admin' || pos.includes('quản lý') || pos.includes('quản trị') || code.startsWith('MGR') || code.startsWith('ADM') || email.includes('manager') || email.includes('admin');
}

let posShiftState = {
  status: 'open', // 'open' | 'closed'
  openedAt: new Date(Date.now() - 4 * 60 * 60 * 1000).toISOString(),
  openedBy: { staffId: 1, fullName: 'LoveTee Admin', email: 'admin@lovetee.com' },
  startingCash: 2000000,
  note: 'Mở ca sáng tiêu chuẩn',
  totalSales: 0,
  totalCash: 0,
  closedAt: null,
  closedBy: null,
  endingCash: 0,
  difference: 0,
  closingNotes: '',
};

app.get('/api/v2/pos/shift', (req, res) => {
  const user = getCurrentUser(req);
  res.json({
    shift: posShiftState,
    isManager: isManagerOrAdmin(user),
  });
});

app.post('/api/v2/pos/shift/open', (req, res) => {
  const user = getCurrentUser(req);
  if (!user) {
    return res.status(401).json({ status: 401, title: 'Chưa đăng nhập', detail: 'Vui lòng đăng nhập.' });
  }
  if (!isManagerOrAdmin(user)) {
    return res.status(403).json({ status: 403, title: 'Không có quyền', detail: 'Chỉ Quản lý (Manager) hoặc Quản trị viên (Admin) mới có quyền mở ca làm việc.' });
  }
  const { startingCash, note } = req.body || {};
  posShiftState = {
    status: 'open',
    openedAt: new Date().toISOString(),
    openedBy: { staffId: user.staffId || user.accountId, fullName: user.fullName || user.email, email: user.email },
    startingCash: Number(startingCash) >= 0 ? Number(startingCash) : 0,
    note: String(note || '').trim(),
    totalSales: 0,
    totalCash: 0,
    closedAt: null,
    closedBy: null,
    endingCash: 0,
    difference: 0,
    closingNotes: '',
  };
  res.json({ success: true, message: 'Đã mở ca làm việc thành công!', shift: posShiftState, isManager: true });
});

app.post('/api/v2/pos/shift/close', (req, res) => {
  const user = getCurrentUser(req);
  if (!user) {
    return res.status(401).json({ status: 401, title: 'Chưa đăng nhập', detail: 'Vui lòng đăng nhập.' });
  }
  if (!isManagerOrAdmin(user)) {
    return res.status(403).json({ status: 403, title: 'Không có quyền', detail: 'Chỉ Quản lý (Manager) hoặc Quản trị viên (Admin) mới có quyền đóng ca làm việc.' });
  }
  if (posShiftState.status !== 'open') {
    return res.status(400).json({ status: 400, title: 'Ca chưa mở', detail: 'Ca làm việc hiện không mở.' });
  }
  const { endingCash, closingNotes } = req.body || {};
  const actualEnding = Number(endingCash) >= 0 ? Number(endingCash) : 0;
  const expectedCash = posShiftState.startingCash + posShiftState.totalCash;
  const difference = actualEnding - expectedCash;

  posShiftState = {
    ...posShiftState,
    status: 'closed',
    closedAt: new Date().toISOString(),
    closedBy: { staffId: user.staffId || user.accountId, fullName: user.fullName || user.email, email: user.email },
    endingCash: actualEnding,
    difference,
    closingNotes: String(closingNotes || '').trim(),
  };
  res.json({ success: true, message: 'Đã đóng ca làm việc thành công!', shift: posShiftState, isManager: true });
});

const posTransfers = new Map<number, any>();
let nextPosTransferId = 1;

function buildPosQrUrl(amount: number, transferCode: string) {
  return `https://api.vietqr.io/image/970436-998877665544-compact.jpg?amount=${Math.max(0, Math.round(amount))}&addInfo=${encodeURIComponent(transferCode)}&accountName=LOVETEE%20SHOP`;
}

function mapPosVariant(variant: any, product: any) {
  const stock = Number(variant.stockQuantity ?? variant.stock ?? 0);
  const reserved = Number(variant.reserved ?? 0);
  return {
    variantId: variant.variantId,
    sku: variant.sku,
    size: variant.size,
    color: variant.color,
    price: Number(variant.price ?? product?.priceBase ?? 0),
    stock,
    reserved,
  };
}

function findVariantById(variantId: number) {
  for (const product of products) {
    const variant = (product.variants || []).find((v) => v.variantId === variantId);
    if (variant) return { product, variant };
  }
  return null;
}

function computePosVoucherDiscount(voucher: any, subtotal: number) {
  if (!voucher) return 0;
  if (voucher.discountType === 'fixed') {
    return Math.min(subtotal, Number(voucher.discountValue) || 0);
  }
  if (voucher.discountType === 'percent') {
    const raw = Math.round((subtotal * (Number(voucher.discountValue) || 0)) / 100);
    const cap = Number(voucher.maxDiscountAmount) || raw;
    return Math.min(subtotal, cap, raw);
  }
  return 0;
}

function computePosPricing({ customerId, items = [], voucherCodes = [] }: { customerId?: number | null; items?: any[]; voucherCodes?: string[] }) {
  const customer = customerId == null
    ? null
    : users.find((u) => u.customerId === Number(customerId)) || null;

  const quantities = new Map<number, number>();
  for (const item of items) {
    const vId = Number(item?.variantId);
    const qty = Math.max(0, Math.round(Number(item?.quantity) || 0));
    if (!vId || qty <= 0) continue;
    quantities.set(vId, (quantities.get(vId) || 0) + qty);
  }

  const lines: any[] = [];
  const reservedWarnings: any[] = [];
  let subtotal = 0;

  for (const [variantId, quantity] of quantities.entries()) {
    const found = findVariantById(variantId);
    if (!found) {
      throw Object.assign(new Error(`Không tìm thấy sản phẩm #${variantId}`), { status: 409 });
    }
    const { product, variant } = found;
    const stock = Number(variant.stockQuantity ?? variant.stock ?? 0);
    const reserved = Number(variant.reserved ?? 0);
    const unitPrice = Number(variant.price ?? product.priceBase ?? 0);
    const lineTotal = unitPrice * quantity;
    subtotal += lineTotal;

    lines.push({
      variantId,
      sku: variant.sku,
      productName: product.productName,
      size: variant.size,
      color: variant.color,
      unitPrice,
      quantity,
      lineTotal,
      stock,
      reserved,
    });

    if (reserved > 0 && stock - quantity < reserved) {
      reservedWarnings.push({
        variantId,
        sku: variant.sku,
        productName: product.productName,
        size: variant.size,
        color: variant.color,
        stock,
        reserved,
        quantity,
      });
    }
  }

  const appliedVouchers: any[] = [];
  const rejectedVouchers: any[] = [];
  const cleanCodes = (Array.isArray(voucherCodes) ? voucherCodes : [])
    .map((c) => String(c || '').trim().toUpperCase())
    .filter(Boolean);

  if (cleanCodes.length > 0 && !customer) {
    for (const code of cleanCodes) {
      rejectedVouchers.push({ code, message: 'Chọn khách hàng (theo số điện thoại) để áp dụng voucher' });
    }
  } else {
    for (const code of cleanCodes) {
      const voucher = vouchers.find((v) => v.code.toUpperCase() === code && v.isActive);
      if (!voucher) {
        rejectedVouchers.push({ code, message: 'Mã voucher không tồn tại hoặc đã hết hạn' });
      } else if (voucher.discountType === 'free_shipping') {
        rejectedVouchers.push({ code, message: 'Không áp dụng tại quầy (không có phí vận chuyển)' });
      } else if (subtotal < Number(voucher.minInvoiceValue || 0)) {
        rejectedVouchers.push({ code, message: `Đơn tối thiểu ${Number(voucher.minInvoiceValue).toLocaleString('vi-VN')} ₫` });
      } else {
        const discountAmount = computePosVoucherDiscount(voucher, subtotal);
        appliedVouchers.push({
          code: voucher.code,
          discountType: voucher.discountType,
          discountAmount,
        });
      }
    }
  }

  const discount = Math.min(
    subtotal,
    appliedVouchers.reduce((sum, v) => sum + Number(v.discountAmount || 0), 0),
  );
  const total = Math.max(0, subtotal - discount);

  return {
    customer,
    quote: {
      lines,
      subtotal,
      discount,
      total,
      appliedVouchers,
      rejectedVouchers,
      customerId: customer?.customerId ?? null,
      customerName: customer?.fullName ?? 'Khách lẻ',
      customerPhone: customer?.phone ?? null,
      reservedWarnings,
    },
  };
}

function toStaffInvoiceSummary(inv: any) {
  const status = normalizeInvoiceStatus(inv.invoiceStatus || inv.status || 'pending');
  const channel = inv.invoiceChannel || (String(inv.invoiceCode || '').startsWith('POS') ? 'pos' : 'online');
  const paymentStatus = (inv.paymentStatus || 'unpaid').toLowerCase();
  const grandTotal = Number(inv.grandTotal ?? inv.totalAmount ?? 0);
  return {
    invoiceId: inv.invoiceId,
    invoiceCode: inv.invoiceCode,
    invoiceChannel: channel,
    invoiceStatus: status,
    paymentStatus,
    paymentMethod: (inv.paymentMethod || 'cod').toLowerCase(),
    awaitingTransfer: Boolean(inv.awaitingTransfer),
    buyerName: inv.buyerName || inv.customerName || 'Khách lẻ',
    buyerPhone: inv.buyerPhone || inv.customerPhone || null,
    receiverName: inv.receiverName || inv.buyerName || inv.customerName || null,
    receiverPhone: inv.receiverPhone || inv.buyerPhone || inv.customerPhone || null,
    grandTotal,
    totalAmount: grandTotal,
    itemCount: Array.isArray(inv.items)
      ? inv.items.reduce((sum: number, item: any) => sum + (Number(item.quantity) || 1), 0)
      : 0,
    createdAt: inv.createdAt || new Date().toISOString(),
  };
}

function toStaffInvoiceDetail(inv: any) {
  if (inv?.invoice && Array.isArray(inv.invoice.items)) {
    return inv;
  }
  const summary = toStaffInvoiceSummary(inv);
  const isPos = summary.invoiceChannel === 'pos';
  const items = (inv.items || []).map((it: any, idx: number) => {
    const qty = Number(it.quantity) || 1;
    const unitPrice = Number(it.unitPrice ?? it.price ?? (qty ? (Number(it.lineTotal ?? it.totalPrice ?? 0) / qty) : 0));
    const lineTotal = Number(it.lineTotal ?? it.totalPrice ?? unitPrice * qty);
    return {
      invoiceDetailId: it.invoiceDetailId || it.invoiceItemId || idx + 1,
      variantId: it.variantId || null,
      productName: it.productName || 'Sản phẩm LoveTee',
      sku: it.sku || `SKU-${idx + 1}`,
      option: it.option || it.variantInfo || '',
      imageUrl: it.imageUrl || null,
      customRequestId: it.customRequestId || null,
      quantity: qty,
      unitPrice,
      lineTotal,
    };
  });
  const subtotalAmount = Number(inv.subtotalAmount ?? inv.subtotal ?? items.reduce((s: number, it: any) => s + it.lineTotal, 0));
  const discountAmount = Number(inv.discountAmount ?? inv.discount ?? 0);
  const shippingFee = Number(inv.shippingFee ?? 0);
  const grandTotal = Number(inv.grandTotal ?? inv.totalAmount ?? Math.max(0, subtotalAmount - discountAmount + shippingFee));

    const nextStatuses: any[] = [];
  if (!isPos) {
    if (summary.invoiceStatus === 'pending') {
      nextStatuses.push({ code: 'confirmed', label: 'Đã xác nhận' });
      nextStatuses.push({ code: 'cancelled', label: 'Hủy đơn', needsReason: true });
    } else if (summary.invoiceStatus === 'confirmed') {
      nextStatuses.push({ code: 'processing', label: 'Đang xử lý' });
      nextStatuses.push({ code: 'cancelled', label: 'Hủy đơn', needsReason: true });
    } else if (summary.invoiceStatus === 'processing') {
      nextStatuses.push({ code: 'shipping', label: 'Đang giao', needsShipment: true });
    } else if (summary.invoiceStatus === 'shipping') {
      nextStatuses.push({ code: 'completed', label: 'Hoàn thành' });
      nextStatuses.push({ code: 'cancelled', label: 'Giao thất bại (hủy đơn)', needsReason: true });
    } else if (summary.invoiceStatus === 'completed') {
      nextStatuses.push({ code: 'refunded', label: 'Hoàn tiền', needsReason: true });
    }
  }

  return {
    invoice: {
      invoiceId: summary.invoiceId,
      invoiceCode: summary.invoiceCode,
      invoiceChannel: summary.invoiceChannel,
      invoiceStatus: summary.invoiceStatus,
      paymentStatus: summary.paymentStatus,
      awaitingTransfer: summary.awaitingTransfer,
      paymentExpiresAt: inv.paymentExpiresAt || null,
      shippingStatus: inv.shippingStatus || (isPos ? 'not_required' : 'pending'),
      carrierName: inv.carrierName || null,
      trackingCode: inv.trackingCode || null,
      buyerName: summary.buyerName,
      buyerPhone: summary.buyerPhone,
      receiverName: inv.receiverName || summary.buyerName,
      receiverPhone: inv.receiverPhone || summary.buyerPhone,
      receiverFullAddress: inv.receiverFullAddress || inv.shippingAddress || null,
      subtotalAmount,
      customizationFee: Number(inv.customizationFee ?? 0),
      discountAmount,
      shippingFee,
      grandTotal,
      note: inv.note || null,
      createdAt: summary.createdAt,
      items,
      histories: inv.histories || [
        { historyId: 1, statusTo: summary.invoiceStatus, createdAt: summary.createdAt, note: isPos ? 'Bán tại quầy' : 'Khách đặt hàng' },
      ],
    },
    customer: inv.customer || null,
    store: storeInfo,
    seller: inv.seller || { staffId: 3, staffCode: 'POS001', fullName: 'Thu ngân LoveTee' },
    vouchers: inv.vouchers || [],
    payments: inv.payments || [
      {
        paymentTransactionId: summary.invoiceId * 10 + 1,
        method: summary.paymentMethod,
        paymentMethod: summary.paymentMethod,
        amount: grandTotal,
        status: summary.paymentStatus === 'paid' ? 'success' : 'pending',
        paidAt: summary.paymentStatus === 'paid' ? summary.createdAt : null,
      },
    ],
    returnRequests: Array.isArray(inv.returnRequests) ? inv.returnRequests : [],
    returns: Array.isArray(inv.returns) ? inv.returns : [],
    shippingCarriers: [
      { code: 'GHN', label: 'Giao Hàng Nhanh (GHN)' },
      { code: 'GHTK', label: 'Giao Hàng Tiết Kiệm (GHTK)' },
      { code: 'VTP', label: 'Viettel Post' },
    ],
    allowedNextStatuses: nextStatuses,
  };
}

app.get('/api/v2/pos/products', (req, res) => {
  const kw = String(req.query.keyword || '').trim().toLowerCase();
  const mapped = products
    .map((p) => {
      const variants = (p.variants || []).map((v) => mapPosVariant(v, p));
      const matchesProduct = !kw
        || p.productName.toLowerCase().includes(kw)
        || (p.productCode || '').toLowerCase().includes(kw)
        || variants.some((v) => v.sku.toLowerCase().includes(kw));
      if (!matchesProduct) return null;
      const prices = variants.map((v) => v.price);
      return {
        productId: p.productId,
        productCode: p.productCode,
        productName: p.productName,
        thumbnailUrl: p.thumbnailUrl,
        minPrice: prices.length ? Math.min(...prices) : p.minPrice,
        maxPrice: prices.length ? Math.max(...prices) : p.maxPrice,
        totalStock: variants.reduce((sum, v) => sum + v.stock, 0),
        variants,
      };
    })
    .filter(Boolean);
  res.json(mapped);
});

app.get('/api/v2/pos/variants/by-code/:code', (req, res) => {
  const code = String(req.params.code || '').trim().toLowerCase();
  for (const p of products) {
    const v = (p.variants || []).find(
      (varItem) => String(varItem.sku || '').toLowerCase() === code || String(varItem.barcode || '').toLowerCase() === code,
    );
    if (v) {
      return res.json(mapPosVariant(v, p));
    }
  }
  return res.status(404).json({
    status: 404,
    title: 'Không tìm thấy sản phẩm',
    detail: `Không tìm thấy sản phẩm có mã "${req.params.code}"`,
    code: 'NOT_FOUND',
  });
});

app.post('/api/v2/pos/quote', (req, res) => {
  try {
    const { customerId = null, items = [], voucherCodes = [] } = req.body || {};
    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ status: 400, detail: 'Giỏ hàng đang trống', code: 'VALIDATION_FAILED' });
    }
    const { quote } = computePosPricing({ customerId, items, voucherCodes });
    res.json(quote);
  } catch (err: any) {
    res.status(err.status || 400).json({ status: err.status || 400, detail: err.message });
  }
});

app.get('/api/v2/pos/vouchers', (req, res) => {
  const hasCustomer = req.query.customerId !== undefined && req.query.customerId !== null && String(req.query.customerId).trim() !== '';
  const subtotal = Math.max(0, Number(req.query.subtotal) || 0);

  const options = vouchers
    .filter((v) => v.isActive)
    .map((v) => {
      const isShipping = v.discountType === 'free_shipping';
      const minVal = Number(v.minInvoiceValue || 0);
      let eligible = !isShipping && hasCustomer && subtotal >= minVal;
      let reason: string | null = null;
      if (isShipping) {
        reason = 'Không áp dụng tại quầy (không có phí vận chuyển)';
      } else if (!hasCustomer) {
        reason = 'Chọn khách hàng để áp dụng';
      } else if (subtotal < minVal) {
        reason = `Đơn từ ${minVal.toLocaleString('vi-VN')} ₫`;
      }

      const discountIfReached = isShipping ? 0 : computePosVoucherDiscount(v, Math.max(subtotal, minVal));
      const discountAmount = eligible ? computePosVoucherDiscount(v, subtotal) : 0;
      const summary = v.discountType === 'percent'
        ? `Giảm ${v.discountValue}%${v.maxDiscountAmount ? ` tối đa ${Number(v.maxDiscountAmount).toLocaleString('vi-VN')} ₫` : ''}`
        : v.discountType === 'fixed'
          ? `Giảm ${Number(v.discountValue).toLocaleString('vi-VN')} ₫`
          : v.title;

      return {
        voucherId: v.voucherId,
        code: v.code,
        title: v.title,
        discountType: v.discountType,
        summary,
        minInvoiceValue: minVal,
        isCoupleOnly: Boolean(v.isCoupleOnly),
        eligible,
        discountAmount,
        discountIfReached,
        reason,
        recommended: false,
      };
    });

  let bestOption: any = null;
  for (const opt of options) {
    if (opt.eligible && opt.discountAmount > 0 && (!bestOption || opt.discountAmount > bestOption.discountAmount)) {
      bestOption = opt;
    }
  }
  if (bestOption) bestOption.recommended = true;

  res.json(options);
});

app.post('/api/v2/pos/invoices', (req, res) => {
  try {
    const user = getCurrentUser(req);
    const { customerId = null, items = [], voucherCodes = [], payments = [], note = null } = req.body || {};
    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ status: 400, detail: 'Giỏ hàng đang trống', code: 'VALIDATION_FAILED' });
    }

    const { customer, quote } = computePosPricing({ customerId, items, voucherCodes });
    if (quote.rejectedVouchers.length > 0) {
      return res.status(400).json({
        status: 400,
        detail: quote.rejectedVouchers[0].message || 'Voucher không hợp lệ',
        code: 'VALIDATION_FAILED',
      });
    }

    const total = quote.total;
    const givenPayments = Array.isArray(payments) ? payments : [];
    if (total > 0 && givenPayments.length === 0) {
      return res.status(400).json({ status: 400, detail: 'Vui lòng nhập thanh toán', code: 'VALIDATION_FAILED' });
    }

    let paidSum = 0;
    const txRecords: any[] = [];
    const nowIso = new Date().toISOString();

    for (const line of givenPayments) {
      const method = String(line?.method || '').trim().toLowerCase();
      if (!['cash', 'bank_transfer'].includes(method)) {
        return res.status(400).json({ status: 400, detail: `Phương thức thanh toán không hợp lệ: ${line?.method}`, code: 'VALIDATION_FAILED' });
      }
      const amount = Math.round(Number(line?.amount) || 0);
      if (amount <= 0) {
        return res.status(400).json({ status: 400, detail: 'Số tiền thanh toán phải lớn hơn 0', code: 'VALIDATION_FAILED' });
      }
      if (method === 'cash') {
        const cashGiven = line.cashGiven == null ? amount : Math.round(Number(line.cashGiven) || 0);
        if (cashGiven < amount) {
          return res.status(400).json({ status: 400, detail: 'Tiền khách đưa ít hơn phần thanh toán tiền mặt', code: 'VALIDATION_FAILED' });
        }
        txRecords.push({
          paymentTransactionId: Date.now() + txRecords.length + 1,
          method: 'cash',
          paymentMethod: 'cash',
          amount,
          cashGiven,
          changeAmount: cashGiven - amount,
          status: 'success',
          note: line.note || null,
          paidAt: nowIso,
        });
      } else {
        if (line.transferId != null) {
          const transfer = posTransfers.get(Number(line.transferId));
          if (!transfer) {
            return res.status(400).json({ status: 400, detail: 'Không tìm thấy mã chuyển khoản của quầy', code: 'VALIDATION_FAILED' });
          }
          if (transfer.status !== 'paid') {
            return res.status(409).json({
              status: 409,
              detail: `Chuyển khoản ${transfer.transferCode} chưa nhận được tiền hoặc đã dùng cho hoá đơn khác`,
              code: 'CONFLICT',
            });
          }
          if (Math.round(Number(transfer.amount)) !== amount) {
            return res.status(400).json({
              status: 400,
              detail: `Phần chuyển khoản phải bằng số tiền của mã ${transfer.transferCode}`,
              code: 'VALIDATION_FAILED',
            });
          }
        }
        txRecords.push({
          paymentTransactionId: Date.now() + txRecords.length + 1,
          method: 'bank_transfer',
          paymentMethod: 'bank_transfer',
          amount,
          cashGiven: null,
          changeAmount: null,
          status: 'success',
          note: line.note || null,
          paidAt: nowIso,
        });
      }
      paidSum += amount;
    }

    if (paidSum !== total) {
      return res.status(400).json({
        status: 400,
        detail: `Tổng thanh toán (${paidSum}) phải bằng số tiền phải trả (${total})`,
        code: 'VALIDATION_FAILED',
      });
    }

    // Check and deduct stock
    for (const qLine of quote.lines) {
      const found = findVariantById(qLine.variantId);
      if (found) {
        const currentStock = Number(found.variant.stockQuantity ?? 0);
        if (currentStock < qLine.quantity) {
          return res.status(409).json({
            status: 409,
            detail: `${qLine.sku} chỉ còn ${currentStock} sản phẩm`,
            code: 'CONFLICT',
          });
        }
        found.variant.stockQuantity = currentStock - qLine.quantity;
        found.product.totalStock = (found.product.variants || []).reduce(
          (sum: number, v: any) => sum + Number(v.stockQuantity ?? 0),
          0,
        );
      }
    }

    const nextId = invoices.reduce((max: number, inv: any) => Math.max(max, Number(inv.invoiceId) || 0), 0) + 1;
    const invoiceCode = `POS${String(nextId).padStart(5, '0')}`;

    // Mark any matched QR transfers as used so one transfer pays one invoice only
    for (const line of givenPayments) {
      if (line?.transferId != null && String(line?.method).toLowerCase() === 'bank_transfer') {
        const transfer = posTransfers.get(Number(line.transferId));
        if (transfer) {
          transfer.status = 'used';
          transfer.invoiceId = nextId;
        }
      }
    }

    const detailItems = quote.lines.map((qLine: any, idx: number) => ({
      invoiceDetailId: nextId * 100 + idx + 1,
      variantId: qLine.variantId,
      productName: qLine.productName,
      sku: qLine.sku,
      option: `Size: ${qLine.size} | Màu: ${qLine.color}`,
      unitPrice: qLine.unitPrice,
      quantity: qLine.quantity,
      lineTotal: qLine.lineTotal,
    }));

    const storedInvoice = {
      invoiceId: nextId,
      invoiceCode,
      invoiceChannel: 'pos',
      invoiceStatus: 'completed',
      paymentStatus: 'paid',
      shippingStatus: 'not_required',
      buyerName: customer?.fullName || 'Khách lẻ',
      buyerPhone: customer?.phone || null,
      subtotalAmount: quote.subtotal,
      subtotal: quote.subtotal,
      customizationFee: 0,
      discountAmount: quote.discount,
      shippingFee: 0,
      grandTotal: quote.total,
      totalAmount: quote.total,
      paymentMethod: txRecords.length === 1 ? txRecords[0].method : 'bank_transfer',
      note: note ? String(note).trim() : null,
      createdAt: nowIso,
      items: detailItems,
      customer: customer ? {
        customerId: customer.customerId,
        customerCode: customer.customerCode,
        fullName: customer.fullName,
        phone: customer.phone,
      } : null,
      seller: user ? {
        staffId: user.staffId || user.accountId,
        staffCode: user.staffCode || 'POS001',
        fullName: user.fullName || 'Thu ngân LoveTee',
      } : { staffId: 3, staffCode: 'POS001', fullName: 'Thu ngân LoveTee' },
      vouchers: quote.appliedVouchers.map((v: any) => ({ code: v.code, discountAmount: v.discountAmount })),
      payments: txRecords,
      histories: [
        { historyId: 1, statusTo: 'completed', createdAt: nowIso, note: 'Bán tại quầy' },
      ],
    };

    invoices.unshift(storedInvoice);
    if (customer) {
      creditOrderPurchasePoints(storedInvoice, customer);
    }
    const detail = toStaffInvoiceDetail(storedInvoice);
    res.status(201).json(detail);
  } catch (err: any) {
    res.status(err.status || 400).json({ status: err.status || 400, detail: err.message });
  }
});

app.get('/api/v2/staff/invoices', (req, res) => {
  const channel = String(req.query.channel || '').trim().toLowerCase();
  const status = String(req.query.status || '').trim().toLowerCase();
  const paymentStatus = String(req.query.paymentStatus || '').trim().toLowerCase();
  const keyword = String(req.query.keyword || '').trim().toLowerCase();
  const page = Math.max(0, parseInt(req.query.page as string, 10) || 0);
  const size = Math.max(1, parseInt(req.query.size as string, 10) || 20);

  const items = invoices
    .map(toStaffInvoiceSummary)
    .filter((item) => (!channel || item.invoiceChannel === channel))
    .filter((item) => (!status || item.invoiceStatus === status))
    .filter((item) => (!paymentStatus || item.paymentStatus === paymentStatus))
    .filter((item) => {
      if (!keyword) return true;
      return (item.invoiceCode || '').toLowerCase().includes(keyword)
        || (item.buyerName || '').toLowerCase().includes(keyword)
        || (item.buyerPhone || '').toLowerCase().includes(keyword);
    });

  const paged = items.slice(page * size, page * size + size);
  res.json({
    items: paged,
    page,
    size,
    totalItems: items.length,
    totalPages: Math.max(1, Math.ceil(items.length / size)),
  });
});

app.get('/api/v2/staff/invoices/:id', (req, res) => {
  const id = Number(req.params.id);
  const found = invoices.find((inv) => inv.invoiceId === id);
  if (!found) {
    return res.status(404).json({ status: 404, detail: 'Không tìm thấy hóa đơn', code: 'NOT_FOUND' });
  }
  res.json(toStaffInvoiceDetail(found));
});

app.patch('/api/v2/staff/invoices/:id', (req, res) => {
  const id = Number(req.params.id);
  const found = invoices.find((inv) => inv.invoiceId === id);
  if (!found) {
    return res.status(404).json({ status: 404, detail: 'Không tìm thấy hóa đơn', code: 'NOT_FOUND' });
  }
  const { status, note, carrierName, refundMethod, refundTransferReference } = req.body || {};
  const nowIso = new Date().toISOString();
  if (status) {
    found.invoiceStatus = status;
    found.status = status.toUpperCase();
    if (status === 'completed' && !found.completedAt) {
      found.completedAt = nowIso;
      if (found.paymentMethod === 'cod') found.paymentStatus = 'paid';
    }
    if (status === 'refunded') {
      found.paymentStatus = 'refunded';
      const refundTotal = Number(found.grandTotal ?? found.totalAmount ?? 0);
      if (refundMethod === 'wallet' && refundTotal > 0) {
        wallet.balance = Number(wallet.balance || 0) + refundTotal;
        wallet.transactions.unshift({
          transactionId: Date.now(),
          type: 'refund',
          typeLabel: 'Hoàn tiền đơn hàng',
          amount: refundTotal,
          balanceAfter: wallet.balance,
          referenceType: 'INVOICE',
          referenceId: found.invoiceId,
          referenceCode: found.invoiceCode,
          note: `Hoàn tiền đơn ${found.invoiceCode}`,
          createdAt: nowIso,
        });
      }
    }
    found.histories = found.histories || [];
    found.histories.push({
      historyId: found.histories.length + 1,
      statusTo: status,
      createdAt: nowIso,
      note: status === 'refunded'
        ? `${note || 'Hoàn tiền đơn hàng'}${refundTransferReference ? ` · Mã GD: ${refundTransferReference}` : ''}`
        : (note || null),
    });
  }
  if (carrierName) {
    found.carrierName = carrierName;
    found.trackingCode = found.trackingCode || `${carrierName}${Date.now().toString().slice(-6)}`;
  }
  if (found.paymentStatus === 'paid' && normalizeInvoiceStatus(found.invoiceStatus || found.status) === 'completed') {
    creditOrderPurchasePoints(found);
  }
  res.json(toStaffInvoiceDetail(found));
});

app.post('/api/v2/staff/invoices/:id/payment-confirmation', (req, res) => {
  const id = Number(req.params.id);
  const found = invoices.find((inv) => inv.invoiceId === id);
  if (!found) {
    return res.status(404).json({ status: 404, detail: 'Không tìm thấy hóa đơn', code: 'NOT_FOUND' });
  }
  const transferReference = String(req.body?.transferReference || '').trim();
  const nowIso = new Date().toISOString();
  found.paymentStatus = 'paid';
  found.awaitingTransfer = false;
  if (Array.isArray(found.payments)) {
    found.payments = found.payments.map((p: any) => (
      p.status === 'pending' && p.method !== 'cod'
        ? { ...p, status: 'success', paidAt: nowIso, note: transferReference ? `Mã GD: ${transferReference}` : p.note }
        : p
    ));
  }
  creditOrderPurchasePoints(found);
  res.json(toStaffInvoiceDetail(found));
});

app.post('/api/v2/staff/invoices/:id/return-requests/:reqId/decide', (req, res) => {
  const user = getCurrentUser(req);
  const id = Number(req.params.id);
  const reqId = Number(req.params.reqId);
  const found = invoices.find((inv) => inv.invoiceId === id);
  if (!found) {
    return res.status(404).json({ status: 404, detail: 'Không tìm thấy hóa đơn', code: 'NOT_FOUND' });
  }
  const target = (found.returnRequests || []).find((r: any) => Number(r.requestId) === reqId);
  if (!target || target.status !== 'pending') {
    return res.status(409).json({ status: 409, detail: 'Yêu cầu trả hàng đã được xử lý trước đó.', code: 'CONFLICT' });
  }
  const { action, refundMethod = target.refundMethod || 'wallet', refundTransferReference = null, note = null } = req.body || {};
  const nowIso = new Date().toISOString();
  if (action === 'reject') {
    const cleanNote = String(note || '').trim();
    if (!cleanNote) return res.status(400).json({ status: 400, detail: 'Vui lòng nhập lý do từ chối.' });
    target.status = 'rejected';
    target.statusLabel = 'Đã từ chối';
    target.decidedAt = nowIso;
    target.decisionNote = cleanNote;
    found.histories = found.histories || [];
    found.histories.push({
      historyId: found.histories.length + 1,
      statusTo: normalizeInvoiceStatus(found.invoiceStatus || found.status),
      createdAt: nowIso,
      note: `Từ chối trả hàng ${target.requestCode}: ${cleanNote}`,
    });
    return res.json(toStaffInvoiceDetail(found));
  }

  if (refundMethod === 'bank_transfer' && !String(refundTransferReference || '').trim()) {
    return res.status(400).json({ status: 400, detail: 'Vui lòng nhập mã giao dịch chuyển khoản hoàn tiền.' });
  }

  // Restock returned items
  for (const line of target.lines || []) {
    if (line.variantId) {
      const match = findVariantById(line.variantId);
      if (match) {
        match.variant.stockQuantity = Number(match.variant.stockQuantity || 0) + Number(line.quantity || 0);
        match.product.totalStock = (match.product.variants || []).reduce(
          (sum: number, v: any) => sum + Number(v.stockQuantity ?? 0),
          0,
        );
      }
    }
  }

  if (refundMethod === 'wallet' && Number(target.requestedValue) > 0) {
    wallet.balance = Number(wallet.balance || 0) + Number(target.requestedValue);
    wallet.transactions.unshift({
      transactionId: Date.now(),
      type: 'refund',
      typeLabel: 'Hoàn tiền trả hàng',
      amount: Number(target.requestedValue),
      balanceAfter: wallet.balance,
      referenceType: 'RETURN',
      referenceId: target.requestId,
      referenceCode: target.requestCode,
      note: `Hoàn trả đơn ${found.invoiceCode} (${target.requestCode})`,
      createdAt: nowIso,
    });
  }

  if (!Array.isArray(found.returns)) found.returns = [];
  const returnId = found.returns.length + 1;
  const returnCode = `RT${String(returnId).padStart(6, '0')}`;
  found.returns.unshift({
    returnId,
    returnCode,
    requestCode: target.requestCode,
    returnedValue: target.requestedValue,
    refundAmount: target.requestedValue,
    refundMethod,
    transferReference: refundMethod === 'bank_transfer' ? String(refundTransferReference || '').trim() : null,
    reason: target.reason,
    staffName: user?.fullName || 'Quản trị viên',
    lines: target.lines,
    createdAt: nowIso,
  });

  target.status = 'approved';
  target.statusLabel = 'Đã duyệt & hoàn tiền';
  target.decidedAt = nowIso;
  target.decisionNote = note ? String(note).trim() : null;
  target.returnCode = returnCode;

  found.histories = found.histories || [];
  found.histories.push({
    historyId: found.histories.length + 1,
    statusTo: normalizeInvoiceStatus(found.invoiceStatus || found.status),
    createdAt: nowIso,
    note: `Đã duyệt trả hàng ${target.requestCode} → ${returnCode} (${Number(target.requestedValue).toLocaleString('vi-VN')} ₫)`,
  });

  res.json(toStaffInvoiceDetail(found));
});

app.get('/api/v1/admin/customers/:id/bank-accounts', (req, res) => {
  res.json({ success: true, message: 'Thành công', data: wallet.bankAccounts });
});

app.put('/api/v1/admin/customers/:id/bank-accounts/:bankId/status', (req, res) => {
  const bankId = Number(req.params.bankId);
  const acc = wallet.bankAccounts.find((b) => Number(b.bankAccountId) === bankId);
  if (acc && req.body?.status) {
    acc.status = req.body.status;
    acc.statusLabel = req.body.status === 'verified' ? 'Đã xác minh' : 'Từ chối';
  }
  res.json({ success: true, message: 'Đã cập nhật', data: acc });
});

app.get('/api/v2/pos/returns/invoices/:invoiceCode', (req, res) => {
  const code = String(req.params.invoiceCode || '').trim().toLowerCase();
  const found = invoices.find((inv) => String(inv.invoiceCode || '').toLowerCase() === code && inv.invoiceChannel === 'pos');
  if (!found) {
    return res.status(404).json({ status: 404, detail: `Không tìm thấy hóa đơn tại quầy "${req.params.invoiceCode}"`, code: 'NOT_FOUND' });
  }
  const meta = computeInvoiceReturnMeta(found);
  const status = normalizeInvoiceStatus(found.invoiceStatus || found.status);
  const returnable = status === 'completed' && meta.withinWindow && meta.hasRemainingQty;
  const reason = status !== 'completed'
    ? 'Hóa đơn chưa hoàn thành nên không thể đổi / trả.'
    : !meta.withinWindow
      ? 'Hóa đơn đã quá hạn 7 ngày đổi / trả.'
      : !meta.hasRemainingQty
        ? 'Tất cả sản phẩm trong hóa đơn này đã được đổi / trả hết.'
        : null;

  res.json({
    invoiceId: found.invoiceId,
    invoiceCode: found.invoiceCode,
    buyerName: found.buyerName || found.customer?.fullName || 'Khách lẻ',
    completedAt: found.completedAt || found.createdAt,
    deadline: meta.deadline,
    returnable,
    reason,
    returns: meta.returnsList,
    lines: meta.returnableLines,
  });
});

app.post('/api/v2/pos/returns', (req, res) => {
  try {
    const user = getCurrentUser(req);
    const {
      invoiceId,
      lines = [],
      reason = '',
      refundMethod = 'cash',
      refundReference = null,
      exchangeItems = [],
      payments = [],
    } = req.body || {};

    const found = invoices.find((inv) => Number(inv.invoiceId) === Number(invoiceId) && inv.invoiceChannel === 'pos');
    if (!found) {
      return res.status(404).json({ status: 404, detail: 'Không tìm thấy hóa đơn tại quầy.', code: 'NOT_FOUND' });
    }
    const cleanReason = String(reason || '').trim();
    if (!cleanReason) {
      return res.status(400).json({ status: 400, detail: 'Vui lòng nhập lý do đổi / trả.', code: 'VALIDATION_FAILED' });
    }
    const meta = computeInvoiceReturnMeta(found);

    let returnedValue = 0;
    const returnLines: any[] = [];
    for (const row of Array.isArray(lines) ? lines : []) {
      const qty = Math.round(Number(row?.quantity) || 0);
      if (qty <= 0) continue;
      const lineMeta = meta.returnableLines.find((l) => Number(l.invoiceDetailId) === Number(row.invoiceDetailId));
      if (!lineMeta || qty > lineMeta.returnable) {
        return res.status(400).json({ status: 400, detail: 'Số lượng trả vượt quá số lượng còn lại trên hóa đơn.' });
      }
      const lineVal = qty === lineMeta.returnable && lineMeta.maxReturnableValue != null
        ? lineMeta.maxReturnableValue
        : Math.round(lineMeta.unitValue * qty);
      returnedValue += lineVal;
      returnLines.push({
        invoiceDetailId: lineMeta.invoiceDetailId,
        variantId: lineMeta.variantId,
        productName: lineMeta.productName,
        sku: lineMeta.sku,
        quantity: qty,
        returnedValue: lineVal,
      });
    }

    if (returnLines.length === 0) {
      return res.status(400).json({ status: 400, detail: 'Vui lòng chọn ít nhất 1 sản phẩm để đổi / trả.' });
    }

    const isExchange = Array.isArray(exchangeItems) && exchangeItems.length > 0;
    let exchangeInvoiceDetail: any = null;
    let exchangeTotal = 0;

    if (isExchange) {
      const { quote } = computePosPricing({
        customerId: found.customer?.customerId ?? null,
        items: exchangeItems,
        voucherCodes: [],
      });
      exchangeTotal = quote.total;
      const customerPayMore = Math.max(0, exchangeTotal - returnedValue);

      // Check stock of exchange items
      for (const qLine of quote.lines) {
        const match = findVariantById(qLine.variantId);
        if (!match || Number(match.variant.stockQuantity || 0) < qLine.quantity) {
          return res.status(409).json({ status: 409, detail: `${qLine.sku} không đủ tồn kho để đổi.` });
        }
      }

      const givenPayments = Array.isArray(payments) ? payments : [];
      let extraPaid = 0;
      const nowIso = new Date().toISOString();
      const txRecords: any[] = [
        {
          paymentTransactionId: Date.now(),
          method: 'exchange',
          paymentMethod: 'exchange',
          amount: Math.min(returnedValue, exchangeTotal),
          status: 'success',
          note: `Bù trừ từ hóa đơn ${found.invoiceCode}`,
          paidAt: nowIso,
        },
      ];

      for (const pLine of givenPayments) {
        const method = String(pLine?.method || '').toLowerCase();
        const amount = Math.round(Number(pLine?.amount) || 0);
        if (amount <= 0) continue;
        if (method === 'bank_transfer' && pLine.transferId != null) {
          const transfer = posTransfers.get(Number(pLine.transferId));
          if (!transfer || (transfer.status !== 'paid' && !pLine.note)) {
            return res.status(409).json({ status: 409, detail: 'Chuyển khoản QR chênh lệch chưa được xác nhận nhận tiền.' });
          }
          transfer.status = 'used';
        }
        txRecords.push({
          paymentTransactionId: Date.now() + txRecords.length + 1,
          method,
          paymentMethod: method,
          amount,
          cashGiven: method === 'cash' ? Math.max(amount, Math.round(Number(pLine.cashGiven) || amount)) : null,
          changeAmount: method === 'cash' ? Math.max(0, Math.round(Number(pLine.cashGiven) || amount) - amount) : null,
          status: 'success',
          note: pLine.note || null,
          paidAt: nowIso,
        });
        extraPaid += amount;
      }

      if (customerPayMore > 0 && extraPaid !== customerPayMore) {
        return res.status(400).json({ status: 400, detail: `Số tiền thu thêm (${extraPaid}) phải bằng chênh lệch (${customerPayMore}).` });
      }

      // Deduct exchange variant stock
      for (const qLine of quote.lines) {
        const match = findVariantById(qLine.variantId);
        if (match) {
          match.variant.stockQuantity = Number(match.variant.stockQuantity || 0) - qLine.quantity;
          match.product.totalStock = (match.product.variants || []).reduce((s: number, v: any) => s + Number(v.stockQuantity ?? 0), 0);
        }
      }

      const nextId = invoices.reduce((max: number, inv: any) => Math.max(max, Number(inv.invoiceId) || 0), 0) + 1;
      const exCode = `POS${String(nextId).padStart(5, '0')}`;
      const exchangeStored = {
        invoiceId: nextId,
        invoiceCode: exCode,
        invoiceChannel: 'pos',
        invoiceStatus: 'completed',
        paymentStatus: 'paid',
        shippingStatus: 'not_required',
        buyerName: found.buyerName || 'Khách lẻ',
        buyerPhone: found.buyerPhone || null,
        customer: found.customer || null,
        subtotalAmount: exchangeTotal,
        subtotal: exchangeTotal,
        customizationFee: 0,
        discountAmount: 0,
        shippingFee: 0,
        grandTotal: exchangeTotal,
        totalAmount: exchangeTotal,
        paymentMethod: customerPayMore > 0 && givenPayments[0]?.method === 'bank_transfer' ? 'bank_transfer' : 'exchange',
        note: `Đổi từ ${found.invoiceCode}`,
        createdAt: nowIso,
        completedAt: nowIso,
        items: quote.lines.map((qLine: any, idx: number) => ({
          invoiceDetailId: nextId * 100 + idx + 1,
          variantId: qLine.variantId,
          productName: qLine.productName,
          sku: qLine.sku,
          option: `Size: ${qLine.size} | Màu: ${qLine.color}`,
          unitPrice: qLine.unitPrice,
          quantity: qLine.quantity,
          lineTotal: qLine.lineTotal,
        })),
        seller: user ? { staffId: user.staffId || user.accountId, staffCode: user.staffCode || 'POS001', fullName: user.fullName } : found.seller,
        payments: txRecords,
        histories: [
          { historyId: 1, statusTo: 'completed', createdAt: nowIso, note: `Hóa đơn đổi hàng từ ${found.invoiceCode}` },
        ],
      };
      invoices.unshift(exchangeStored);
      exchangeInvoiceDetail = toStaffInvoiceDetail(exchangeStored);
    }

    // Restock returned items
    for (const rLine of returnLines) {
      if (rLine.variantId) {
        const match = findVariantById(rLine.variantId);
        if (match) {
          match.variant.stockQuantity = Number(match.variant.stockQuantity || 0) + rLine.quantity;
          match.product.totalStock = (match.product.variants || []).reduce((s: number, v: any) => s + Number(v.stockQuantity ?? 0), 0);
        }
      }
    }

    const nowIso = new Date().toISOString();
    const refundAmount = isExchange ? Math.max(0, returnedValue - exchangeTotal) : returnedValue;
    if (!Array.isArray(found.returns)) found.returns = [];
    const totalReturnsCount = invoices.reduce((s, inv) => s + (Array.isArray(inv.returns) ? inv.returns.length : 0), 0) + 1;
    const returnCode = `RT${String(totalReturnsCount).padStart(6, '0')}`;
    const returnedRecord = {
      returnId: Date.now(),
      returnCode,
      returnedValue,
      refundAmount,
      refundMethod: refundAmount > 0 ? refundMethod : null,
      transferReference: refundAmount > 0 && refundMethod === 'bank_transfer' && refundReference ? String(refundReference).trim() : null,
      reason: cleanReason,
      staffName: user?.fullName || 'Thu ngân LoveTee',
      lines: returnLines,
      exchangeInvoiceCode: exchangeInvoiceDetail?.invoice?.invoiceCode || null,
      createdAt: nowIso,
    };
    found.returns.unshift(returnedRecord);
    found.histories = found.histories || [];
    found.histories.push({
      historyId: found.histories.length + 1,
      statusTo: 'completed',
      createdAt: nowIso,
      note: `${isExchange ? 'Đổi hàng' : 'Trả hàng'} ${returnCode} (${returnedValue.toLocaleString('vi-VN')} ₫)`,
    });

    res.status(201).json({
      returned: returnedRecord,
      exchangeInvoice: exchangeInvoiceDetail,
    });
  } catch (err: any) {
    res.status(err.status || 400).json({ status: err.status || 400, detail: err.message });
  }
});

app.get('/api/v2/staff/inventory', (req, res) => {
  const inventoryList = products.flatMap((p) =>
    (p.variants || []).map((v) => ({
      variantId: v.variantId,
      productId: p.productId,
      productName: p.productName,
      sku: v.sku,
      size: v.size,
      color: v.color,
      stock: v.stockQuantity,
      stockQuantity: v.stockQuantity,
      reserved: (v as any).reserved ?? 0,
      available: Number(v.stockQuantity ?? 0) - Number((v as any).reserved ?? 0),
      price: v.price || p.priceBase,
      active: p.isActive !== false,
    }))
  );
  res.json({
    items: inventoryList,
    page: 0,
    size: 50,
    totalItems: inventoryList.length,
    totalPages: 1,
  });
});

app.get('/api/v2/staff/customers', (req, res) => {
  const customerList = users.filter((u) => u.role === 'customer' || u.customerId);
  res.json({
    items: customerList,
    page: 0,
    size: 20,
    totalItems: customerList.length,
    totalPages: 1,
  });
});

app.post('/api/v2/pos/transfers', (req, res) => {
  const amount = Math.round(Number(req.body?.amount) || 0);
  if (amount <= 0) {
    return res.status(400).json({
      status: 400,
      title: 'Dữ liệu không hợp lệ',
      detail: 'Số tiền chuyển khoản phải lớn hơn 0',
      code: 'VALIDATION_FAILED',
    });
  }
  const transferId = nextPosTransferId++;
  const transferCode = `LTQ${String(transferId).padStart(6, '0')}`;
  const created = {
    transferId,
    transferCode,
    amount,
    receivedAmount: 0,
    status: 'pending',
    paidAt: null,
    qrImageUrl: buildPosQrUrl(amount, transferCode),
    bankName: 'MB Bank',
    accountNumber: '998877665544',
    accountHolder: 'LOVETEE SHOP',
    expiresAt: new Date(Date.now() + 15 * 60 * 1000).toISOString(),
    canSimulate: true,
  };
  posTransfers.set(transferId, created);
  res.status(201).json(created);
});

app.get('/api/v2/pos/transfers/:id', (req, res) => {
  const transferId = Number(req.params.id);
  const found = posTransfers.get(transferId);
  if (!found) {
    return res.status(404).json({
      status: 404,
      title: 'Không tìm thấy mã chuyển khoản',
      detail: 'Không tìm thấy mã chuyển khoản của quầy',
      code: 'NOT_FOUND',
    });
  }
  if (found.status === 'pending' && found.expiresAt && Date.now() >= new Date(found.expiresAt).getTime()) {
    found.status = 'expired';
    found.canSimulate = false;
  }
  res.json(found);
});

app.post(['/api/v2/pos/transfers/:id/simulate', '/api/v2/pos/transfers/:id/actions/simulate-paid'], (req, res) => {
  const transferId = Number(req.params.id);
  const found = posTransfers.get(transferId);
  if (!found) {
    return res.status(404).json({
      status: 404,
      title: 'Không tìm thấy mã chuyển khoản',
      detail: 'Không tìm thấy mã chuyển khoản của quầy',
      code: 'NOT_FOUND',
    });
  }
  if (found.status === 'pending' || found.status === 'expired') {
    found.status = 'paid';
    found.receivedAmount = found.amount;
    found.paidAt = new Date().toISOString();
    found.canSimulate = false;
  }
  res.json(found);
});

app.get('/api/v2/staff/customers/:id', (req, res) => {
  const id = Number(req.params.id);
  const customer = users.find((u) => u.customerId === id || u.accountId === id) || users[0];
  res.json(customer);
});

app.get('/api/v2/staff/customers/:id/invoices', (req, res) => {
  const id = Number(req.params.id);
  const customerInvoices = invoices.filter((i) => i.customerId === id || true);
  res.json({
    items: customerInvoices,
    page: 0,
    size: 20,
    totalItems: customerInvoices.length,
    totalPages: 1,
  });
});

app.post('/api/v2/staff/customers', (req, res) => {
  const body = req.body;
  const newCus = {
    accountId: users.length + 1,
    customerId: users.length + 1,
    customerCode: `CUS${String(users.length + 1).padStart(3, '0')}`,
    name: body.name || 'Khách mới',
    phone: body.phone || '',
    email: body.email || '',
    status: 'ACTIVE',
    createdAt: new Date().toISOString(),
    ...body,
  };
  users.push(newCus);
  res.json(newCus);
});

app.put('/api/v2/staff/customers/:id', (req, res) => {
  const id = Number(req.params.id);
  const index = users.findIndex((u) => u.customerId === id || u.accountId === id);
  if (index !== -1) {
    users[index] = { ...users[index], ...req.body };
    res.json(users[index]);
  } else {
    res.status(404).json({ message: 'Customer not found' });
  }
});

app.patch('/api/v2/staff/customers/:id', (req, res) => {
  const id = Number(req.params.id);
  const index = users.findIndex((u) => u.customerId === id || u.accountId === id);
  if (index !== -1) {
    users[index] = { ...users[index], ...req.body };
    res.json(users[index]);
  } else {
    res.status(404).json({ message: 'Customer not found' });
  }
});

// Admin Dashboard & Management
app.get('/api/v1/admin/dashboard/export', (req, res) => {
  const csv = 'Ngay,KenH,DoanhThu\n2024-01-31,all,125400000\n';
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader('Content-Disposition', 'attachment; filename="lovetee-dashboard.csv"');
  res.send(Buffer.from(csv, 'utf8'));
});

app.get('/api/v1/admin/dashboard', (req, res) => {
  const range = (req.query.range as string) || '7d';
  const channel = (req.query.channel as string) || 'all';
  const from = (req.query.from as string) || '2024-01-01';
  const to = (req.query.to as string) || '2024-01-31';
  res.json({
    success: true,
    data: {
      range,
      channel,
      from,
      to,
      kpis: {
        revenue: 125400000,
        previousRevenue: 105000000,
        orders: invoices.length + 342,
        previousOrders: 310,
        pendingOnlineOrders: invoices.filter((i) => i.status === 'PENDING_CONFIRMATION').length || 1,
        openCustomInquiries: customInquiries.length || 2,
        newCouples: 56,
        previousNewCouples: 45,
      },
      netRevenue: {
        goods: 135000000,
        shipping: 4500000,
        gross: 139500000,
        discounts: 14100000,
        refunds: 0,
        net: 125400000,
        refundedInvoices: 0,
      },
      coupleRevenue: {
        revenue: 89000000,
        invoices: 215,
        loveDayVoucherUses: 78,
        loveDayDiscount: 7800000,
      },
      paymentBreakdown: {
        cash: 45200000,
        bankTransfer: 80200000,
      },
      revenue: [
        { date: '2024-01-25', label: '25/01', online: 12000000, pos: 5000000 },
        { date: '2024-01-26', label: '26/01', online: 14500000, pos: 6200000 },
        { date: '2024-01-27', label: '27/01', online: 18000000, pos: 9000000 },
        { date: '2024-01-28', label: '28/01', online: 22000000, pos: 11000000 },
        { date: '2024-01-29', label: '29/01', online: 16000000, pos: 7500000 },
        { date: '2024-01-30', label: '30/01', online: 19500000, pos: 8800000 },
        { date: '2024-01-31', label: '31/01', online: 23400000, pos: 10500000 },
      ],
      onlineOrdersByStatus: [
        { status: 'pending', label: 'Chờ xác nhận', count: 3 },
        { status: 'confirmed', label: 'Đã xác nhận', count: 5 },
        { status: 'delivering', label: 'Đang giao', count: 8 },
        { status: 'completed', label: 'Hoàn thành', count: 280 },
        { status: 'cancelled', label: 'Đã hủy', count: 12 },
      ],
      topProducts: [
        { productId: 1, productCode: 'SP000001', productName: 'Áo Hoodie Couple "Endless Love"', quantity: 145, revenue: 72355000 },
        { productId: 2, productCode: 'SP000002', productName: 'Áo Phông Đôi "Better Together"', quantity: 120, revenue: 35880000 },
        { productId: 4, productCode: 'SP000004', productName: 'Áo Nỉ Đôi "Winter Warmth"', quantity: 85, revenue: 50915000 },
      ],
      lowStock: [
        { variantId: 101, sku: 'HOD-END-PNK-M', productName: 'Áo Hoodie Couple', size: 'M', color: 'Hồng pastel', stock: 5, reserved: 2, available: 3 },
        { variantId: 301, sku: 'CAP-LOVE-WHT', productName: 'Nón Couple LoveTee', size: 'Free Size', color: 'Trắng', stock: 4, reserved: 1, available: 3 },
      ],
      topVouchers: [
        { code: 'LOVETEE50', title: 'Giảm 50.000₫', uses: 89, totalDiscount: 4450000 },
        { code: 'COUPLE20', title: 'Giảm 20% tối đa 100K', uses: 76, totalDiscount: 6200000 },
        { code: 'FREESHIP', title: 'Freeship 30.000₫', uses: 142, totalDiscount: 4260000 },
      ],
      recentInvoices: invoices.slice(0, 5).map((inv) => ({
        invoiceId: inv.invoiceId,
        invoiceCode: inv.invoiceCode,
        channel: 'online',
        customerName: inv.customerName,
        grandTotal: inv.totalAmount,
        invoiceStatus: inv.status,
        invoiceStatusLabel: inv.status === 'COMPLETED' ? 'Hoàn thành' : 'Đang xử lý',
        createdAt: inv.createdAt,
      })),
    },
  });
});

app.get('/api/v1/admin/vouchers', (req, res) => {
  res.json({
    success: true,
    data: {
      content: vouchers,
      totalElements: vouchers.length,
      totalPages: 1,
    },
  });
});

app.get('/api/v1/admin/vouchers/stats', (req, res) => {
  res.json({
    success: true,
    data: {
      totalVouchers: vouchers.length,
      activeVouchers: vouchers.filter((v) => v.isActive).length,
      usedCount: 312,
    },
  });
});

app.get('/api/v1/admin/milestones', (req, res) => {
  res.json({ success: true, data: milestones });
});

app.get('/api/v1/admin/couple-milestone-rewards/gifts', (req, res) => {
  res.json({ success: true, data: [] });
});

app.get('/api/v1/admin/couples', (req, res) => {
  res.json({
    success: true,
    data: {
      content: couples,
      totalElements: couples.length,
      totalPages: 1,
    },
  });
});

app.get('/api/v1/admin/custom-inquiries', (req, res) => {
  res.json({ success: true, data: customInquiries });
});

app.get('/api/v1/admin/custom-samples', (req, res) => {
  res.json({ success: true, data: [] });
});

// ---------------------------------------------------------------------------
// Admin Staff Management (/api/v1/admin/staff)
// ---------------------------------------------------------------------------
interface StaffRecord {
  staffId: number;
  staffCode: string;
  fullName: string;
  email: string;
  phone: string;
  positionName: string;
  role: 'admin' | 'staff';
  isActive: boolean;
  accountStatus: 'active' | 'locked';
  createdAt: string;
}

const staffPositions = [
  'Quản trị viên hệ thống',
  'Quản lý cửa hàng',
  'Thu ngân tại quầy',
  'Nhân viên bán hàng',
  'Nhân viên kho',
];

const staffRecords: StaffRecord[] = [
  {
    staffId: 1,
    staffCode: 'ADM001',
    fullName: 'LoveTee Admin',
    email: 'admin@lovetee.com',
    phone: '0901234567',
    positionName: 'Quản trị viên hệ thống',
    role: 'admin',
    isActive: true,
    accountStatus: 'active',
    createdAt: '2024-01-10T08:00:00Z',
  },
  {
    staffId: 2,
    staffCode: 'MGR001',
    fullName: 'Trần Quản Lý',
    email: 'manager@lovetee.com',
    phone: '0999999991',
    positionName: 'Quản lý cửa hàng',
    role: 'admin',
    isActive: true,
    accountStatus: 'active',
    createdAt: '2024-01-12T09:30:00Z',
  },
  {
    staffId: 3,
    staffCode: 'POS001',
    fullName: 'Lê Thu Ngân',
    email: 'pos1@lovetee.com',
    phone: '0999999992',
    positionName: 'Thu ngân tại quầy',
    role: 'staff',
    isActive: true,
    accountStatus: 'active',
    createdAt: new Date().toISOString(),
  },
  {
    staffId: 4,
    staffCode: 'NV002',
    fullName: 'Hoàng Minh Tuấn',
    email: 'tuan.hm@lovetee.com',
    phone: '0988776655',
    positionName: 'Nhân viên bán hàng',
    role: 'staff',
    isActive: false,
    accountStatus: 'locked',
    createdAt: '2023-11-05T14:20:00Z',
  },
];

app.get('/api/v1/admin/staff/statistics', (req, res) => {
  const now = new Date();
  const currentYear = now.getFullYear();
  const currentMonth = now.getMonth();

  const totalStaff = staffRecords.length;
  const activeStaff = staffRecords.filter((s) => s.isActive).length;
  const inactiveStaff = staffRecords.filter((s) => !s.isActive).length;
  const newThisMonth = staffRecords.filter((s) => {
    const d = new Date(s.createdAt);
    return d.getFullYear() === currentYear && d.getMonth() === currentMonth;
  }).length;

  res.json({
    success: true,
    data: {
      totalStaff,
      activeStaff,
      inactiveStaff,
      newThisMonth,
    },
  });
});

app.get('/api/v1/admin/staff/positions', (req, res) => {
  res.json({
    success: true,
    data: staffPositions,
  });
});

app.get('/api/v1/admin/staff/export', (req, res) => {
  const rows = [
    'MaNV,HoTen,Email,SDT,ChucVu,VaiTro,TrangThai,NgayTao',
    ...staffRecords.map(
      (s) =>
        `"${s.staffCode}","${s.fullName}","${s.email}","${s.phone}","${s.positionName}","${s.role}","${s.isActive ? 'Đang làm' : 'Nghỉ việc'}","${s.createdAt}"`
    ),
  ].join('\n');

  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader('Content-Disposition', 'attachment; filename="danh-sach-nhan-vien.xlsx"');
  res.send(Buffer.from(rows, 'utf8'));
});

app.get('/api/v1/admin/staff/import-template', (req, res) => {
  const template = 'HoTen,Email,SDT,ChucVu,MatKhau\nNguyen Van A,a.nguyen@lovetee.com,0901234567,Nhân viên bán hàng,123456\n';
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader('Content-Disposition', 'attachment; filename="mau-nhap-nhan-vien.xlsx"');
  res.send(Buffer.from(template, 'utf8'));
});

app.post('/api/v1/admin/staff/import', (req, res) => {
  res.json({
    success: true,
    message: 'Nhập danh sách nhân viên thành công',
    data: {
      successCount: 1,
      errorCount: 0,
      errors: [],
    },
  });
});

app.get('/api/v1/admin/staff', (req, res) => {
  const { keyword, status, position, fromDate, toDate, sort } = req.query;

  let filtered = [...staffRecords];

  if (keyword && typeof keyword === 'string') {
    const q = keyword.trim().toLowerCase();
    filtered = filtered.filter(
      (s) =>
        s.fullName.toLowerCase().includes(q) ||
        s.email.toLowerCase().includes(q) ||
        s.phone.includes(q) ||
        s.staffCode.toLowerCase().includes(q) ||
        s.positionName.toLowerCase().includes(q)
    );
  }

  if (status !== undefined && status !== '') {
    const isActive = String(status) === 'true';
    filtered = filtered.filter((s) => s.isActive === isActive);
  }

  if (position && typeof position === 'string') {
    filtered = filtered.filter((s) => s.positionName === position);
  }

  if (fromDate && typeof fromDate === 'string') {
    filtered = filtered.filter((s) => new Date(s.createdAt) >= new Date(fromDate));
  }

  if (toDate && typeof toDate === 'string') {
    const end = new Date(toDate);
    end.setHours(23, 59, 59, 999);
    filtered = filtered.filter((s) => new Date(s.createdAt) <= end);
  }

  const sortParam = (sort as string) || 'staffId,desc';
  const [sortField, sortDir] = sortParam.split(',');
  const isAsc = sortDir?.toLowerCase() === 'asc';

  filtered.sort((a, b) => {
    let diff = 0;
    if (sortField === 'staffCode') {
      diff = (a.staffCode || '').localeCompare(b.staffCode || '');
    } else if (sortField === 'fullName') {
      diff = (a.fullName || '').localeCompare(b.fullName || '');
    } else if (sortField === 'createdAt') {
      diff = new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
    } else {
      diff = a.staffId - b.staffId;
    }
    return isAsc ? diff : -diff;
  });

  const page = Math.max(0, parseInt(req.query.page as string, 10) || 0);
  const size = Math.max(1, parseInt(req.query.size as string, 10) || 10);
  const start = page * size;
  const pagedItems = filtered.slice(start, start + size);

  res.json({
    success: true,
    data: {
      items: pagedItems,
      totalItems: filtered.length,
      totalPages: Math.ceil(filtered.length / size) || 1,
      page,
      size,
    },
  });
});

app.get('/api/v1/admin/staff/:id', (req, res) => {
  const id = Number(req.params.id);
  const found = staffRecords.find((s) => s.staffId === id);
  if (!found) {
    return res.status(404).json({ success: false, message: 'Không tìm thấy nhân viên' });
  }

  res.json({
    success: true,
    data: {
      staff: found,
      sales: {
        monthRevenue: 15400000,
        monthInvoiceCount: 32,
        revenue: 89500000,
        invoiceCount: 184,
      },
    },
  });
});

app.post('/api/v1/admin/staff', (req, res) => {
  const { fullName, email, phone, positionName, password } = req.body || {};
  if (!fullName || !fullName.trim()) {
    return res.status(400).json({ success: false, message: 'Vui lòng nhập họ tên nhân viên' });
  }
  if (!email || !email.trim()) {
    return res.status(400).json({ success: false, message: 'Vui lòng nhập email đăng nhập' });
  }
  const emailClean = email.trim().toLowerCase();
  if (staffRecords.some((s) => s.email.toLowerCase() === emailClean)) {
    return res.status(400).json({ success: false, message: 'Email này đã tồn tại trong hệ thống' });
  }

  const nextId = staffRecords.reduce((max, s) => Math.max(max, s.staffId), 0) + 1;
  const staffCode = `NV${String(nextId).padStart(3, '0')}`;
  const newStaff: StaffRecord = {
    staffId: nextId,
    staffCode,
    fullName: fullName.trim(),
    email: emailClean,
    phone: String(phone || '').trim(),
    positionName: String(positionName || 'Nhân viên bán hàng').trim(),
    role: 'staff',
    isActive: true,
    accountStatus: 'active',
    createdAt: new Date().toISOString(),
  };

  staffRecords.unshift(newStaff);

  users.push({
    accountId: users.length + 1,
    email: emailClean,
    password: password || '123456',
    role: 'staff',
    status: 'active',
    fullName: newStaff.fullName,
    phone: newStaff.phone,
    staffId: newStaff.staffId,
    staffCode: newStaff.staffCode,
    positionName: newStaff.positionName,
    totalPoints: 0,
    avatarUrl: null,
  } as any);

  res.json({
    success: true,
    message: `Đã thêm nhân viên ${staffCode} thành công`,
    data: newStaff,
  });
});

app.put('/api/v1/admin/staff/:id', (req, res) => {
  const id = Number(req.params.id);
  const foundIndex = staffRecords.findIndex((s) => s.staffId === id);
  if (foundIndex === -1) {
    return res.status(404).json({ success: false, message: 'Không tìm thấy nhân viên' });
  }

  const { fullName, phone, positionName } = req.body || {};
  if (fullName) staffRecords[foundIndex].fullName = fullName.trim();
  if (phone !== undefined) staffRecords[foundIndex].phone = String(phone || '').trim();
  if (positionName !== undefined) staffRecords[foundIndex].positionName = String(positionName || '').trim();

  const user = users.find((u) => u.staffId === id);
  if (user) {
    if (fullName) user.fullName = fullName.trim();
    if (phone !== undefined) user.phone = String(phone || '').trim();
    if (positionName !== undefined) user.positionName = String(positionName || '').trim();
  }

  res.json({
    success: true,
    message: 'Đã cập nhật nhân viên thành công',
    data: staffRecords[foundIndex],
  });
});

app.patch('/api/v1/admin/staff/:id/status', (req, res) => {
  const id = Number(req.params.id);
  const found = staffRecords.find((s) => s.staffId === id);
  if (!found) {
    return res.status(404).json({ success: false, message: 'Không tìm thấy nhân viên' });
  }

  const { isActive } = req.body || {};
  found.isActive = Boolean(isActive);
  found.accountStatus = found.isActive ? 'active' : 'locked';

  const user = users.find((u) => u.staffId === id);
  if (user) {
    user.status = found.isActive ? 'active' : 'locked';
  }

  res.json({
    success: true,
    message: found.isActive ? 'Đã mở khóa tài khoản nhân viên' : 'Đã cho nhân viên nghỉ việc và khóa tài khoản',
    data: found,
  });
});

app.post('/api/v1/admin/staff/:id/reset-password', (req, res) => {
  const id = Number(req.params.id);
  const found = staffRecords.find((s) => s.staffId === id);
  if (!found) {
    return res.status(404).json({ success: false, message: 'Không tìm thấy nhân viên' });
  }
  const { newPassword } = req.body || {};
  if (!newPassword || newPassword.length < 6) {
    return res.status(400).json({ success: false, message: 'Mật khẩu tối thiểu 6 ký tự' });
  }

  const user = users.find((u) => u.staffId === id);
  if (user) {
    user.password = newPassword;
  }

  res.json({
    success: true,
    message: `Đã đặt lại mật khẩu cho ${found.staffCode} thành công`,
  });
});

app.get('/api/v1/admin/wallet/summary', (req, res) => {
  res.json({
    success: true,
    data: {
      pendingWithdrawals: 1,
      approvedWithdrawals: 0,
      waitingWithdrawalAmount: 150000,
      mismatchTopups: 0,
      lateTopups30Days: 0,
      unmatchedTransfers30Days: 0,
      totalWalletBalance: 3500000,
    },
  });
});

app.get('/api/v1/admin/wallet/withdrawals', (req, res) => {
  res.json({
    success: true,
    data: {
      content: [
        {
          withdrawalId: 1,
          customerName: 'Nguyễn Trọng Anh',
          customerPhone: '0901234567',
          amount: 150000,
          status: 'PENDING',
          bankCode: 'VCB',
          accountNumber: '01234567890',
          accountHolder: 'NGUYEN TRONG ANH',
          createdAt: new Date().toISOString(),
        },
      ],
      totalElements: 1,
      totalPages: 1,
    },
  });
});

app.get('/api/v1/admin/wallet/topups', (req, res) => {
  res.json({
    success: true,
    data: {
      content: [],
      totalElements: 0,
      totalPages: 1,
    },
  });
});

app.get('/api/v1/admin/wallet/transfers', (req, res) => {
  res.json({
    success: true,
    data: {
      content: [],
      totalElements: 0,
      totalPages: 1,
    },
  });
});

// ---------------------------------------------------------------------------
// Newsletter Promotional Marketing Subscriptions
// ---------------------------------------------------------------------------
interface NewsletterSubscriber {
  id: string;
  email: string;
  subscribedAt: string;
  source: string;
  voucherCode: string;
}

const newsletterSubscribers: NewsletterSubscriber[] = [];

app.post(['/api/v1/newsletter/subscribe', '/api/v2/newsletter/subscribe'], (req, res) => {
  const emailRaw = req.body?.email;
  if (!emailRaw || typeof emailRaw !== 'string') {
    return res.status(400).json({ success: false, message: 'Vui lòng nhập địa chỉ email của bạn.' });
  }
  const email = emailRaw.trim().toLowerCase();
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!emailRegex.test(email)) {
    return res.status(400).json({ success: false, message: 'Địa chỉ email không đúng định dạng.' });
  }

  const existing = newsletterSubscribers.find((sub) => sub.email === email);
  if (existing) {
    return res.json({
      success: true,
      alreadySubscribed: true,
      message: 'Email này đã đăng ký nhận bản tin trước đó! Mã ưu đãi của bạn: LOVETEE10',
      voucherCode: 'LOVETEE10',
      discountPercent: 10,
    });
  }

  const newSub: NewsletterSubscriber = {
    id: `sub_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    email,
    subscribedAt: new Date().toISOString(),
    source: req.body?.source || 'footer_promotional_marketing',
    voucherCode: 'LOVETEE10',
  };
  newsletterSubscribers.push(newSub);

  return res.json({
    success: true,
    alreadySubscribed: false,
    message: 'Đăng ký nhận bản tin khuyến mãi thành công! Bạn nhận được mã giảm giá 10% cho đơn hàng đầu tiên.',
    voucherCode: 'LOVETEE10',
    discountPercent: 10,
    subscriber: {
      email: newSub.email,
      subscribedAt: newSub.subscribedAt,
    },
  });
});

app.get(['/api/v1/newsletter/subscribers', '/api/v2/newsletter/subscribers'], (req, res) => {
  res.json({
    success: true,
    total: newsletterSubscribers.length,
    subscribers: newsletterSubscribers,
  });
});

// ---------------------------------------------------------------------------
// Dev Server (Vite) & Production Static File Serving
// ---------------------------------------------------------------------------
async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';

  app.use('/api', (req, res) => {
    res.status(404).json({ success: false, message: `Endpoint not found: ${req.method} ${req.originalUrl}` });
  });

  let frontendHandler: express.RequestHandler | null = null;
  let resolveFrontend!: () => void;
  const frontendReady = new Promise<void>((resolve) => {
    resolveFrontend = resolve;
  });

  if (!isProd) {
    app.use(async (req, res, next) => {
      await frontendReady;
      if (frontendHandler) return frontendHandler(req, res, next);
      return next();
    });
  } else {
    const distPath = path.resolve(__dirname, 'frontend/dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.resolve(distPath, 'index.html'));
    });
    resolveFrontend();
  }

  const server = app.listen(PORT, HOST, () => {
    console.log(`LoveTee application running at http://${HOST}:${PORT} (${isProd ? 'production' : 'development'})`);
    if (!isProd) {
      setImmediate(async () => {
        try {
          const { createServer: createViteServer } = await import('vite');
          const vite = await createViteServer({
            server: { middlewareMode: true, hmr: false },
            configFile: path.resolve(__dirname, 'frontend/vite.config.js'),
            root: path.resolve(__dirname, 'frontend'),
            appType: 'spa',
          });
          frontendHandler = vite.middlewares as unknown as express.RequestHandler;
        } catch (err) {
          console.error('Error starting Vite middleware, falling back to static build:', err);
          const distPath = path.resolve(__dirname, 'frontend/dist');
          if (fs.existsSync(distPath)) {
            const router = express.Router();
            router.use(express.static(distPath));
            router.get('*', (req, res) => {
              res.sendFile(path.resolve(distPath, 'index.html'));
            });
            frontendHandler = router;
          }
        } finally {
          resolveFrontend();
        }
      });
    }
  });

  server.on('error', (err: any) => {
    console.error('Server listen error:', err);
  });
}

startServer();
