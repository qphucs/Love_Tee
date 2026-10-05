// Variant colors are stored as names ("White", "Đen", "Hồng pastel").
// Known names map to a swatch; unknown names fall back to a neutral gray dot plus the text label.
const COLOR_NAMES = {
  white: '#ffffff', trang: '#ffffff', 'trắng': '#ffffff',
  black: '#111827', den: '#111827', 'đen': '#111827',
  pink: '#fbcfe8', hong: '#fbcfe8', 'hồng': '#fbcfe8',
  red: '#e11d48', do: '#e11d48', 'đỏ': '#e11d48',
  blue: '#3b82f6', xanh: '#3b82f6',
  navy: '#1e3a8a', gray: '#9ca3af', grey: '#9ca3af', 'xám': '#9ca3af',
  purple: '#8b5cf6', 'tím': '#8b5cf6',
  yellow: '#facc15', 'vàng': '#facc15',
  green: '#22c55e', beige: '#e7dcc6', be: '#e7dcc6', brown: '#92400e', wood: '#b07a4f', 'nâu': '#92400e',
};

export function colorSwatch(name) {
  if (!name) return '#d1d5db';
  const key = name.trim().toLowerCase();
  if (COLOR_NAMES[key]) return COLOR_NAMES[key];
  if (/^#[0-9a-f]{3,8}$/i.test(key)) return key;
  const firstWord = key.split(/\s+/)[0];
  return COLOR_NAMES[firstWord] || '#d1d5db';
}

export default colorSwatch;
