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
