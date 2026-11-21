// Khoảng ngày của bộ lọc "Từ ngày – đến ngày". Giá trị là chuỗi yyyy-MM-dd của <input type="date"> (hoặc '' khi bỏ trống).
// Hai đầu đều là ngày ĐƯỢC TÍNH (bao gồm cả ngày đầu và ngày cuối); backend cộng thêm một ngày khi so sánh.

const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;

/** true khi chuỗi là một ngày yyyy-MM-dd hợp lệ. */
export const isIsoDay = (value) => {
  if (!ISO_DAY.test(value || '')) return false;
  // the calendar must have that day: 2026-02-30 is not a day (JavaScript would roll it over to March)
  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
};

/** Ngày hôm nay theo giờ của trình duyệt, dạng yyyy-MM-dd (dùng làm giới hạn "không chọn tương lai" khi cần). */
export const todayIso = (now = new Date()) => {
  const pad = (n) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
};

/**
 * Thông báo lỗi nếu khoảng ngày sai, null nếu hợp lệ.
 * Từ > đến là sai; một đầu trống là hợp lệ (mở một đầu).
 */
export const dateRangeError = (from, to) => {
  if (from && !isIsoDay(from)) return 'Ngày bắt đầu không hợp lệ';
  if (to && !isIsoDay(to)) return 'Ngày kết thúc không hợp lệ';
  if (from && to && from > to) return 'Ngày bắt đầu không được sau ngày kết thúc';
  return null;
};

/** Tham số gửi API: chỉ các đầu có giá trị hợp lệ, trả về đúng tên fromDate / toDate. */
export const dateRangeParams = (from, to, names = { from: 'fromDate', to: 'toDate' }) => ({
  [names.from]: isIsoDay(from) ? from : undefined,
  [names.to]: isIsoDay(to) ? to : undefined,
});

/** Số bộ lọc ngày đang bật (0, 1 hoặc 2) — để hiện số đếm trên nút "Bộ lọc" nếu cần. */
export const countDateFilters = (from, to) => [from, to].filter(Boolean).length;
