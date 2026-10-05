// Shared options of the admin product form.
export const SIZE_PRESETS = ['S', 'M', 'L', 'XL', 'XXL', 'Free'];
export const COLOR_PRESETS = ['Trắng', 'Đen', 'Hồng', 'Đỏ', 'Xanh', 'Vàng'];
export const GENDER_OPTIONS = [
  { value: 'unisex', label: 'Unisex' },
  { value: 'male', label: 'Nam' },
  { value: 'female', label: 'Nữ' },
];
export const GENDER_LABELS = Object.fromEntries(GENDER_OPTIONS.map((option) => [option.value, option.label]));

export const inputClass =
  'w-full px-4 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary-200 transition-all focus:bg-white';

/** Converts an empty input to null and a numeric string to a Number for the API. */
export const toNumberOrNull = (value) => (value === '' || value === null || value === undefined ? null : Number(value));
