// Weeks of the work schedule (Monday → Sunday), dates as yyyy-MM-dd in the shop's local time.

const pad = (value) => String(value).padStart(2, '0');

/** yyyy-MM-dd of a Date, local time. */
export const isoDate = (date) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;

/** Date at local midnight of a yyyy-MM-dd string. */
export const parseDate = (text) => {
  const [year, month, day] = text.split('-').map(Number);
  return new Date(year, month - 1, day);
};

export const addDays = (text, days) => {
  const date = parseDate(text);
  date.setDate(date.getDate() + days);
  return isoDate(date);
};

/** Monday of the week of a yyyy-MM-dd (default: today). */
export const mondayOf = (text = isoDate(new Date())) => {
  const date = parseDate(text);
  const shift = (date.getDay() + 6) % 7; // Monday = 0
  date.setDate(date.getDate() - shift);
  return isoDate(date);
};

/** The 7 days of the week starting on this Monday. */
export const weekDays = (monday) => Array.from({ length: 7 }, (_, index) => addDays(monday, index));

const WEEKDAYS = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];

/** "T2 14/12" */
export const dayLabel = (text) => {
  const date = parseDate(text);
  return `${WEEKDAYS[date.getDay()]} ${pad(date.getDate())}/${pad(date.getMonth() + 1)}`;
};

/** "08:00" of "08:00:00" */
export const hhmm = (time) => String(time || '').slice(0, 5);

/** 450 → "7:30" */
export const minutesLabel = (minutes) => {
  const value = Math.abs(minutes || 0);
  return `${minutes < 0 ? '−' : ''}${Math.floor(value / 60)}:${pad(value % 60)}`;
};

/** "08:30:00" → 510 */
export const timeMinutes = (time) => {
  const [hours, minutes] = hhmm(time).split(':').map(Number);
  return hours * 60 + minutes;
};

/** yyyy-MM-01 of the month of a yyyy-MM-dd (default: today). */
export const monthOf = (text = isoDate(new Date())) => `${text.slice(0, 7)}-01`;

/** First day of the month `months` away from this yyyy-MM-01. */
export const addMonths = (first, months) => {
  const date = parseDate(first);
  date.setMonth(date.getMonth() + months, 1);
  return isoDate(date);
};

/** Days shown on a month calendar: whole weeks (Monday → Sunday) covering the month. */
export const monthGridDays = (first) => {
  const start = mondayOf(first);
  const last = addDays(addMonths(first, 1), -1);
  const end = addDays(mondayOf(last), 6);
  const days = [];
  for (let day = start; day <= end; day = addDays(day, 1)) days.push(day);
  return days;
};

/** "Tháng 12/2026" */
export const monthLabel = (first) => `Tháng ${Number(first.slice(5, 7))}/${first.slice(0, 4)}`;

/** "Thứ Hai, 21/12/2026" */
export const longDayLabel = (text) => {
  const date = parseDate(text);
  const names = ['Chủ nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy'];
  return `${names[date.getDay()]}, ${pad(date.getDate())}/${pad(date.getMonth() + 1)}/${date.getFullYear()}`;
};

/** "Ca sáng" → "Sáng" (for small calendar cells). */
export const shortShift = (name) => String(name || '').replace(/^ca\s+/i, '').replace(/^./, (letter) => letter.toUpperCase());
