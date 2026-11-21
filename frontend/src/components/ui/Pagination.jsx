import { ChevronLeft, ChevronRight } from 'lucide-react';

export const PAGE_SIZES = [10, 20, 50];

/** Page numbers to show: always the first and last, two around the current one, "…" for the gaps. */
const pageItems = (page, totalPages) => {
  const pages = new Set([0, totalPages - 1, page - 1, page, page + 1]);
  if (page <= 2) [1, 2, 3].forEach((index) => pages.add(index));
  if (page >= totalPages - 3) [totalPages - 4, totalPages - 3, totalPages - 2].forEach((index) => pages.add(index));
  const sorted = [...pages].filter((index) => index >= 0 && index < totalPages).sort((a, b) => a - b);
  const items = [];
  sorted.forEach((index, position) => {
    if (position > 0 && index - sorted[position - 1] > 1) items.push(`gap-${index}`);
    items.push(index);
  });
  return items;
};

export const Pagination = ({
  page = 0,
  size = 10,
  totalItems = 0,
  totalPages = 0,
  onPageChange,
  onSizeChange,
  sizes = PAGE_SIZES,
  className = '',
}) => {
  if (!totalItems) return null;
  const from = page * size + 1;
  const to = Math.min((page + 1) * size, totalItems);
  const pastEnd = page >= totalPages;
  // page buttons always shown (one page: "1" with Trước / Sau disabled), like every list of the app
  const pageCount = Math.max(totalPages, 1);

  return (
    <div
      className={`px-4 py-3 border-t border-warm-100 flex flex-col sm:flex-row items-center justify-between gap-3 text-sm text-warm-600 select-none ${className}`}
    >
      <div className="flex items-center gap-3">
        {pastEnd ? (
          <span>
            Trang {page + 1} không có dòng nào ({totalItems.toLocaleString('vi-VN')} dòng).{' '}
            <button
              type="button"
              onClick={() => onPageChange(totalPages - 1)}
              className="text-primary-600 font-medium hover:underline cursor-pointer"
            >
              Về trang {totalPages}
            </button>
          </span>
        ) : (
          <span className="tabular-nums">
            Hiển thị <span className="font-medium text-warm-800">{from.toLocaleString('vi-VN')}–{to.toLocaleString('vi-VN')}</span> / {totalItems.toLocaleString('vi-VN')}
          </span>
        )}

        {onSizeChange && (
          <label className="flex items-center gap-1.5 text-xs text-warm-500">
            <span className="sr-only sm:not-sr-only">Số dòng</span>
            <select
              value={size}
              onChange={(e) => onSizeChange(Number(e.target.value))}
              className="border border-warm-200 rounded-[6px] px-2 py-1 bg-white text-warm-700 text-xs outline-none focus-visible:ring-2 focus-visible:ring-primary-500/20 cursor-pointer"
              aria-label="Số dòng mỗi trang"
            >
              {sizes.map((option) => (
                <option key={option} value={option}>
                  {option}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>

      <nav className="flex items-center gap-1" aria-label="Phân trang">
        <button
          type="button"
          disabled={page === 0}
          onClick={() => onPageChange(page - 1)}
          className="h-8 px-2.5 rounded-[8px] border border-warm-200 bg-white text-warm-700 hover:bg-warm-50 disabled:opacity-40 disabled:cursor-not-allowed inline-flex items-center justify-center transition-colors shadow-xs"
          aria-label="Trang trước"
        >
          <ChevronLeft className="w-4 h-4" />
          <span className="hidden sm:inline ml-0.5 text-xs font-medium">Trước</span>
        </button>

        {pageItems(page, pageCount).map((item) => {
          if (typeof item === 'string') {
            return (
              <span key={item} className="px-1 text-warm-400 select-none text-xs">
                …
              </span>
            );
          }
          const active = item === page;
          return (
            <button
              key={item}
              type="button"
              onClick={() => onPageChange(item)}
              className={`min-w-8 h-8 px-2 rounded-[8px] text-xs font-medium tabular-nums transition-all ${
                active
                  ? 'bg-primary-600 text-white shadow-xs font-semibold'
                  : 'text-warm-700 hover:bg-warm-100/70 border border-transparent'
              }`}
              aria-current={active ? 'page' : undefined}
              aria-label={`Trang ${item + 1}`}
            >
              {item + 1}
            </button>
          );
        })}

        <button
          type="button"
          disabled={page >= pageCount - 1}
          onClick={() => onPageChange(page + 1)}
          className="h-8 px-2.5 rounded-[8px] border border-warm-200 bg-white text-warm-700 hover:bg-warm-50 disabled:opacity-40 disabled:cursor-not-allowed inline-flex items-center justify-center transition-colors shadow-xs"
          aria-label="Trang sau"
        >
          <span className="hidden sm:inline mr-0.5 text-xs font-medium">Sau</span>
          <ChevronRight className="w-4 h-4" />
        </button>
      </nav>
    </div>
  );
};

export default Pagination;
