// Fixed content and helpers of the custom inquiry form ("Gửi ý tưởng áo custom").

export const DEFAULT_HOTLINE = '0399182294';

/** Reference prices shown above the form (the exact price is quoted by phone). */
export const PRICE_GUIDE = [
  { label: 'Áo đôi in chữ', price: 'từ 350.000₫/cặp' },
  { label: 'Áo đôi in hình', price: 'từ 420.000₫/cặp' },
  { label: 'Áo đôi thêu', price: 'từ 500.000₫/cặp' },
];

export const STEPS = [
  { title: 'Gửi ý tưởng', text: 'Ảnh tham khảo, size, màu và mong muốn của bạn' },
  { title: 'Shop gọi tư vấn và báo giá', text: 'Trong vòng 24 giờ, qua điện thoại hoặc Zalo' },
  { title: 'Chốt mẫu, in và giao', text: '3–5 ngày làm việc sau khi chốt mẫu' },
];

export const QUANTITY_OPTIONS = [
  { value: 'single', label: '1 áo' },
  { value: 'couple', label: '1 cặp (2 áo)' },
  { value: 'group', label: 'Áo nhóm' },
];

export const STYLE_OPTIONS = [
  { value: 'print_text', label: 'In chữ' },
  { value: 'print_image', label: 'In hình' },
  { value: 'embroidery', label: 'Thêu' },
  { value: 'unsure', label: 'Chưa chắc, cần tư vấn' },
];

export const SIZE_OPTIONS = ['S', 'M', 'L', 'XL', 'XXL'];

export const COLOR_OPTIONS = [
  { value: 'Trắng', swatch: '#ffffff' },
  { value: 'Đen', swatch: '#111111' },
  { value: 'Đỏ', swatch: '#d7192d' },
  { value: 'Xám', swatch: '#9ca3af' },
  { value: 'Be', swatch: '#e8dcc8' },
  { value: 'Xanh navy', swatch: '#1e2a4a' },
];

export const STATUS_BADGE = {
  pending: { label: 'Chờ xác nhận', variant: 'warning' },
  accepted: { label: 'Đã tiếp nhận', variant: 'success' },
  cancelled: { label: 'Đã hủy', variant: 'danger' },
};

export const optionLabel = (options, value) => options.find((option) => option.value === value)?.label || null;

/** "1 cặp (2 áo)", "Áo nhóm · 12 áo". */
export const quantityText = (quantityType, groupSize) => (quantityType === 'group'
  ? `Áo nhóm · ${groupSize} áo` : optionLabel(QUANTITY_OPTIONS, quantityType));

/** "0912345678" -> "0912 345 678". */
export const formatPhone = (phone) => (phone && /^\d{10}$/.test(phone)
  ? `${phone.slice(0, 4)} ${phone.slice(4, 7)} ${phone.slice(7)}` : phone || '');

export const telLink = (phone) => `tel:${phone}`;
export const zaloLink = (phone) => `https://zalo.me/${phone}`;

/** "+84 912.345.678" -> "0912345678" (same rule as the backend). */
export const normalizePhone = (value) => {
  let digits = (value || '').replace(/[\s.\-()]/g, '');
  if (digits.startsWith('+84')) digits = `0${digits.slice(3)}`;
  else if (digits.startsWith('84') && digits.length === 11) digits = `0${digits.slice(2)}`;
  return digits;
};

export const isValidPhone = (value) => /^0\d{9}$/.test(normalizePhone(value));

/** "Áo 1: M · Áo 2: L" from the sizes chosen per shirt. */
export const sizesText = (quantityType, sizes, groupSizesNote) => {
  if (quantityType === 'group') return groupSizesNote?.trim() || '';
  const count = quantityType === 'couple' ? 2 : 1;
  const picked = sizes.slice(0, count).map((size, index) => (size ? (count > 1 ? `Áo ${index + 1}: ${size}` : size) : null));
  return picked.filter(Boolean).join(' · ');
};

export const formatFileSize = (bytes) => (bytes >= 1024 * 1024
  ? `${(bytes / (1024 * 1024)).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`);
