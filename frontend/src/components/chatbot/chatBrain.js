// Shopping chatbot without AI: reads a customer message (keywords, no Vietnamese marks needed) and returns what the
// customer asks for plus the details found in it. No API call here: <ChatBot> fetches the data.
import { foldText } from '../../utils/searchText.js';

/** Shipping policy as coded in backend ShippingFeePolicy (keep both in step). */
export const SHIPPING = {
  sameProvince: 20000,
  sameRegion: 30000,
  otherRegion: 40000,
  perExtraHalfKg: 5000,
  freeFrom: 499000,
};

/**
 * Size advice for a unisex T-shirt from height (cm) and weight (kg). It is only a suggestion: the shop has no size chart
 * per product yet.
 */
export const SIZE_CHART = [
  { size: 'S', maxHeight: 160, maxWeight: 50 },
  { size: 'M', maxHeight: 167, maxWeight: 60 },
  { size: 'L', maxHeight: 173, maxWeight: 68 },
  { size: 'XL', maxHeight: 180, maxWeight: 78 },
  { size: 'XXL', maxHeight: Infinity, maxWeight: Infinity },
];

/** Colours of product_variants.color (the catalogue filter compares the name, case ignored). */
const COLORS = [
  { words: ['trang', 'white'], name: 'Trắng' },
  { words: ['hong', 'pink'], name: 'Hồng' },
  { words: ['vang', 'yellow'], name: 'Vàng' },
  { words: ['xanh', 'blue'], name: 'Xanh' },
  { words: ['black'], name: 'Đen' },
  { words: ['red'], name: 'Đỏ' },
];
// "đen" and "đỏ" fold to "den" / "do" like "đến" and "đồ": only taken after "màu"
const COLORS_AFTER_MAU = [
  { words: ['den'], name: 'Đen' },
  { words: ['do'], name: 'Đỏ' },
];

/** Product kinds looked up by keyword in the catalogue. */
const KINDS = [
  { words: ['hoodie'], keyword: 'hoodie' },
  { words: ['ao thun', 'thun', 'tee', 't-shirt', 'tshirt'], keyword: 'thun' },
  { words: ['polo'], keyword: 'polo' },
  { words: ['so mi'], keyword: 'sơ mi' },
  { words: ['sweater', 'ao len'], keyword: 'sweater' },
  { words: ['khoac'], keyword: 'khoác' },
  { words: ['phu kien'], keyword: 'phụ kiện' },
];

const INTENT_WORDS = {
  returns: ['doi tra', 'tra hang', 'hoan tien', 'doi hang', 'doi size', 'doi ao', 'tra lai'],
  size: ['size', 'sai', 'co ao', 'mac vua', 'chieu cao', 'can nang', 'bao nhieu kg', 'tu van size'],
  shipping: ['ship', 'phi giao', 'giao hang', 'van chuyen', 'freeship', 'bao lau', 'may ngay'],
  voucher: ['voucher', 'ma giam', 'giam gia', 'khuyen mai', 'coupon', 'uu dai', 'ma khuyen'],
  order: ['don hang', 'don cua', 'don toi', 'kiem tra don', 'ma don', 'tra cuu', 'theo doi don', 'den dau', 'giao chua'],
  human: ['nhan vien', 'tu van vien', 'hotline', 'lien he', 'so dien thoai', 'goi dien', 'nguoi that'],
  product: ['tim', 'ao', 'mua', 'gia', 'san pham', 'mau', 'couple', 'cap', 'xem', 'co hang', 'con hang'],
  greeting: ['xin chao', 'chao', 'hello', 'hi', 'alo', 'hey'],
  thanks: ['cam on', 'thank', 'tks', 'ok', 'oke'],
};

/** true when one of the phrases is in the text as whole words. */
const hasAny = (text, phrases) => phrases.some((phrase) => new RegExp(`(^|[^a-z0-9])${phrase}([^a-z0-9]|$)`).test(text));

/** "500k" → 500000, "1tr2" → 1200000, "1,5 triệu" → 1500000, "350.000" → 350000. null when not money. */
export const parseMoney = (raw) => {
  const text = foldText(raw).replace(/\s+/g, '');
  let match = text.match(/^(\d+(?:[.,]\d+)?)(tr|trieu|cu)(\d{1,3})?$/);
  if (match) {
    const millions = Number(match[1].replace(',', '.'));
    const rest = match[3] ? Number(match[3].padEnd(3, '0')) * 1000 : 0;
    return Math.round(millions * 1000000 + rest);
  }
  match = text.match(/^(\d+(?:[.,]\d+)?)(k|nghin|ngan)$/);
  if (match) return Math.round(Number(match[1].replace(',', '.')) * 1000);
  match = text.match(/^\d{1,3}(?:[.,]\d{3})+$/);
  if (match) return Number(text.replace(/[.,]/g, ''));
  match = text.match(/^\d{5,}$/);
  if (match) return Number(text);
  return null;
};

const MONEY = '(\\d+(?:[.,]\\d+)?\\s*(?:k|nghin|ngan|tr|trieu|cu)\\d{0,3}|\\d{1,3}(?:[.,]\\d{3})+|\\d{5,})';

/** { minPrice, maxPrice } from "dưới 500k", "trên 300k", "từ 200k đến 400k", "200k-400k", "tầm 300k". */
export const parsePrice = (folded) => {
  let match = folded.match(new RegExp(`(?:tu\\s*)?${MONEY}\\s*(?:-|den|toi|~)\\s*${MONEY}`));
  if (match) {
    const [a, b] = [parseMoney(match[1]), parseMoney(match[2])];
    if (a != null && b != null) return { minPrice: Math.min(a, b), maxPrice: Math.max(a, b) };
  }
  match = folded.match(new RegExp(`(?:duoi|nho hon|<|khong qua|toi da|re hon)\\s*${MONEY}`));
  if (match) return { minPrice: null, maxPrice: parseMoney(match[1]) };
  match = folded.match(new RegExp(`(?:tren|lon hon|>|hon|tu)\\s*${MONEY}`));
  if (match) return { minPrice: parseMoney(match[1]), maxPrice: null };
  match = folded.match(new RegExp(`(?:tam|khoang|co|gia)\\s*${MONEY}`));
  if (match) {
    const about = parseMoney(match[1]);
    if (about != null) return { minPrice: Math.round(about * 0.8), maxPrice: Math.round(about * 1.2) };
  }
  return { minPrice: null, maxPrice: null };
};

/** Height in cm from "1m6", "1m65", "1.65m", "165cm", "cao 165". null when none. */
export const parseHeight = (folded) => {
  let match = folded.match(/(?:^|[^\d])1\s*m\s*(\d{1,2})?(?!\d)/);
  if (match) {
    const rest = match[1] ? Number(match[1].padEnd(2, '0')) : 0;
    return 100 + rest;
  }
  match = folded.match(/(?:^|[^\d])1[.,](\d{1,2})\s*m(?![a-z])/);
  if (match) return 100 + Number(match[1].padEnd(2, '0'));
  match = folded.match(/(1\d{2})\s*cm/) || folded.match(/cao\s*(?:la\s*)?(1\d{2})(?!\d)/);
  if (match) return Number(match[1]);
  return null;
};

/** Weight in kg from "55kg", "55 ký", "nặng 55". null when none. */
export const parseWeight = (folded) => {
  const match = folded.match(/(\d{2,3})\s*(?:kg|ky|ki|can|kilo)(?![a-z])/) || folded.match(/nang\s*(?:la\s*)?(\d{2,3})(?!\d)/);
  if (!match) return null;
  const weight = Number(match[1]);
  return weight >= 25 && weight <= 200 ? weight : null;
};

/** Colour name of the catalogue or null. */
export const parseColor = (folded) => {
  const afterMau = folded.match(/mau\s+([a-z]+)/);
  if (afterMau) {
    const found = [...COLORS, ...COLORS_AFTER_MAU].find((color) => color.words.includes(afterMau[1]));
    if (found) return found.name;
  }
  const found = COLORS.find((color) => hasAny(folded, color.words));
  return found ? found.name : null;
};

/** Catalogue keyword for a product kind or null. */
export const parseKind = (folded) => KINDS.find((kind) => hasAny(folded, kind.words))?.keyword || null;

/**
 * Size for a height and/or a weight: the larger of the two (a loose shirt is better than a tight one).
 * null when neither is given.
 */
export const suggestSize = (height, weight) => {
  if (height == null && weight == null) return null;
  const index = (value, key) => (value == null ? 0 : SIZE_CHART.findIndex((row) => value <= row[key]));
  return SIZE_CHART[Math.max(index(height, 'maxHeight'), index(weight, 'maxWeight'))].size;
};

/**
 * Reads one message. Returns { intent, orderCode, height, weight, minPrice, maxPrice, color, keyword }.
 * intent: order | returns | size | shipping | voucher | human | product | greeting | thanks | unknown.
 */
export const understand = (message) => {
  const folded = foldText(message).replace(/\s+/g, ' ').trim();
  const orderCode = (String(message).match(/INV\d{8,}/i) || [])[0]?.toUpperCase() || null;
  const height = parseHeight(folded);
  const weight = parseWeight(folded);
  const { minPrice, maxPrice } = parsePrice(folded);
  const color = parseColor(folded);
  const keyword = parseKind(folded);
  const details = { orderCode, height, weight, minPrice, maxPrice, color, keyword };

  let intent = 'unknown';
  if (orderCode) intent = 'order';
  else if (hasAny(folded, INTENT_WORDS.returns)) intent = 'returns';
  else if (height != null || weight != null || hasAny(folded, INTENT_WORDS.size)) intent = 'size';
  else if (hasAny(folded, INTENT_WORDS.shipping)) intent = 'shipping';
  else if (hasAny(folded, INTENT_WORDS.voucher)) intent = 'voucher';
  else if (hasAny(folded, INTENT_WORDS.order)) intent = 'order';
  else if (hasAny(folded, INTENT_WORDS.human)) intent = 'human';
  else if (minPrice != null || maxPrice != null || color || keyword || hasAny(folded, INTENT_WORDS.product)) intent = 'product';
  else if (hasAny(folded, INTENT_WORDS.greeting)) intent = 'greeting';
  else if (hasAny(folded, INTENT_WORDS.thanks)) intent = 'thanks';

  return { intent, ...details };
};
