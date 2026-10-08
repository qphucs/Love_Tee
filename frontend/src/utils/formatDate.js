// The one place that turns API date-times into text: dd/MM/yyyy and dd/MM/yyyy HH:mm:ss, always in Vietnam time
// whatever the time zone of the browser. The API sends "2026-10-08T09:13:05+07:00"; a value without an offset is
// read as Vietnam time too.
export const SHOP_TIME_ZONE = 'Asia/Ho_Chi_Minh';
const SHOP_OFFSET = '+07:00';

const pad = (value) => String(value).padStart(2, '0');

const LOCAL_DATE_TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?$/;
const LOCAL_DATE = /^\d{4}-\d{2}-\d{2}$/;

/** Date of an API value (ISO string with or without offset, date only, epoch millis or Date), null if invalid. */
export const toDate = (value) => {
  if (value === null || value === undefined || value === '') return null;
  let input = value;
  if (typeof value === 'string') {
    if (LOCAL_DATE.test(value)) input = `${value}T00:00:00${SHOP_OFFSET}`;
    else if (LOCAL_DATE_TIME.test(value)) input = `${value}${SHOP_OFFSET}`;
  }
  const date = input instanceof Date ? input : new Date(input);
  return Number.isNaN(date.getTime()) ? null : date;
};

const shopFormatter = new Intl.DateTimeFormat('en-GB', {
  timeZone: SHOP_TIME_ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hourCycle: 'h23',
});

/** { day, month, year, hour, minute, second } of a moment in Vietnam time. */
const shopParts = (date) =>
  Object.fromEntries(shopFormatter.formatToParts(date).filter((part) => part.type !== 'literal')
    .map((part) => [part.type, part.value]));

/** dd/MM/yyyy */
export const formatDate = (value) => {
  const date = toDate(value);
  if (!date) return '';
  const { day, month, year } = shopParts(date);
  return `${day}/${month}/${year}`;
};

/** dd/MM/yyyy HH:mm:ss, or dd/MM/yyyy HH:mm with { seconds: false }. */
export const formatDateTime = (value, { seconds = true } = {}) => {
  const date = toDate(value);
  if (!date) return '';
  const { day, month, year, hour, minute, second } = shopParts(date);
  return `${day}/${month}/${year} ${hour}:${minute}${seconds ? `:${second}` : ''}`;
};

/** HH:mm:ss of a duration in seconds (hours may exceed 24 only if the caller does not split days). */
export const formatClock = (totalSeconds) => {
  const safe = Math.max(0, Math.floor(totalSeconds));
  return `${pad(Math.floor(safe / 3600))}:${pad(Math.floor((safe % 3600) / 60))}:${pad(safe % 60)}`;
};

/** "vừa xong", "5 phút trước", "2 giờ trước", "3 ngày trước", otherwise the date. */
export const formatRelativeTime = (value) => {
  const date = toDate(value);
  if (!date) return '';
  const seconds = Math.round((Date.now() - date.getTime()) / 1000);
  if (seconds < 60) return 'vừa xong';
  if (seconds < 3600) return `${Math.floor(seconds / 60)} phút trước`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)} giờ trước`;
  if (seconds < 7 * 86400) return `${Math.floor(seconds / 86400)} ngày trước`;
  return formatDate(date);
};

/** "còn 3 ngày 4 giờ" until a deadline, or null when it has passed. */
export const formatCountdown = (value, now = Date.now()) => {
  const date = toDate(value);
  if (!date) return null;
  const minutes = Math.floor((date.getTime() - now) / 60000);
  if (minutes <= 0) return null;
  const days = Math.floor(minutes / 1440);
  const hours = Math.floor((minutes % 1440) / 60);
  if (days > 0) return `còn ${days} ngày ${hours} giờ`;
  if (hours > 0) return `còn ${hours} giờ ${minutes % 60} phút`;
  return `còn ${minutes} phút`;
};
