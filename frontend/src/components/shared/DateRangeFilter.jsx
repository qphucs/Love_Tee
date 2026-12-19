import { X } from 'lucide-react';
import { dateRangeError } from '../../utils/dateRange';

/**
 * Bộ lọc khoảng ngày dùng chung cho mọi bảng: "Từ [ngày] đến [ngày]" + nút xoá.
 * Ô "Từ" không chọn sau ô "đến" và ngược lại (min/max), nên ngày sai không gửi được khi chọn bằng lịch.
 * Giá trị và thay đổi do màn hình giữ (thường qua useListQuery.params):
 *   <DateRangeFilter from={params.from} to={params.to} onChange={(range) => setParams(range)} label="Ngày đặt" />
 * onChange nhận { from, to } với chuỗi yyyy-MM-dd hoặc '' khi bỏ trống.
 */
const DateRangeFilter = ({ from = '', to = '', onChange, label = 'Thời gian', fromLabel = 'Từ', toLabel = 'đến', className = '' }) => {
  const error = dateRangeError(from, to);
  const hasValue = Boolean(from || to);
  const inputClass = 'px-2.5 py-2 border border-gray-200 rounded-xl bg-white text-sm focus:outline-none focus:ring-2 focus:ring-primary-200';

  return (
    <div className={`flex min-w-0 max-w-full flex-col gap-1 ${className}`} role="group" aria-label={label}>
      <div className="flex flex-wrap items-center gap-2">
        {label && <span className="text-sm font-medium text-gray-700 whitespace-nowrap">{label}:</span>}
        <label className="flex items-center gap-2 text-sm text-gray-500">
          <span className="whitespace-nowrap">{fromLabel}</span>
          <input
            type="date"
            lang="vi-VN"
            value={from}
            max={to || undefined}
            onChange={(event) => onChange({ from: event.target.value, to })}
            aria-label={`${label}: ${fromLabel}`}
            aria-invalid={Boolean(error) || undefined}
            className={inputClass}
          />
        </label>
        <label className="flex items-center gap-2 text-sm text-gray-500">
          <span className="whitespace-nowrap">{toLabel}</span>
          <input
            type="date"
            lang="vi-VN"
            value={to}
            min={from || undefined}
            onChange={(event) => onChange({ from, to: event.target.value })}
            aria-label={`${label}: ${toLabel}`}
            aria-invalid={Boolean(error) || undefined}
            className={inputClass}
          />
        </label>
        {hasValue && (
          <button
            type="button"
            onClick={() => onChange({ from: '', to: '' })}
            className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg text-xs font-medium text-gray-500 hover:text-gray-800 hover:bg-gray-100"
          >
            <X className="w-3.5 h-3.5" aria-hidden="true" /> Xoá ngày
          </button>
        )}
      </div>
      {error && <p className="text-xs text-red-600" role="alert">{error}</p>}
    </div>
  );
};

export default DateRangeFilter;
