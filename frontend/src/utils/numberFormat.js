// Numbers as shown in Vietnamese (thousand dots, decimal comma) and the range messages of <NumberInput>.

export const groupThousands = (digits) => digits.replace(/\B(?=(\d{3})+(?!\d))/g, '.');

/** "1.250.000" for 1250000 (vi-VN, no currency sign). */
export const formatNumber = (value, { decimals = 0 } = {}) => {
  if (value === null || value === undefined || value === '' || Number.isNaN(Number(value))) return '';
  const [whole, fraction] = Math.abs(Number(value)).toFixed(decimals).split('.');
  return `${Number(value) < 0 ? '-' : ''}${groupThousands(whole)}${fraction ? `,${fraction.replace(/0+$/, '')}`.replace(/,$/, '') : ''}`;
};

/** Vietnamese message for a value out of range, or ''. */
export const rangeError = (value, { min, max, label = 'Giá trị', suffix = '', allowEmpty = true, messages = {} } = {}) => {
  const unit = !suffix ? '' : suffix === '%' ? '%' : ` ${suffix}`;
  if (value === null || value === undefined) return allowEmpty ? '' : (messages.required || `Vui lòng nhập ${label.toLowerCase()}`);
  if (min != null && max != null && (value < min || value > max)) {
    return messages.range || messages[value < min ? 'min' : 'max'] || `${label} từ ${formatNumber(min)} đến ${formatNumber(max)}${unit}`;
  }
  if (min != null && value < min) {
    return messages.min || (min === 1 && !suffix ? `${label} phải lớn hơn 0` : `${label} phải từ ${formatNumber(min)}${unit}`);
  }
  if (max != null && value > max) return messages.max || `${label} không vượt quá ${formatNumber(max)}${unit}`;
  return '';
};
