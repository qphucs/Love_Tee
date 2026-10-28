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

/**
 * Footer of every server-paged list. page is zero-based (backend shape { page, size, totalItems, totalPages }).
 * "Hiển thị 11–20 / 235", Trước / Sau, page numbers with "…", rows per page 10 / 20 / 50 when onSizeChange is given.
 * The page buttons are always shown (one page: "1" with Trước / Sau disabled) so every list looks the same.
 */
const Pagination = ({ page = 0, size = 10, totalItems = 0, totalPages = 0, onPageChange, onSizeChange, sizes = PAGE_SIZES, className = '' }) => {
  if (!totalItems) return null;
  const from = page * size + 1;
  const to = Math.min((page + 1) * size, totalItems);
  // a page past the end (old link, rows removed meanwhile): say so and offer the last page
  const pastEnd = page >= totalPages;
  const pageCount = Math.max(totalPages, 1);
  const button = 'min-w-8 h-8 px-2 rounded-lg text-sm inline-flex items-center justify-center';

  return (
    <div className={`px-4 py-3 border-t border-gray-100 flex flex-col sm:flex-row items-center justify-between gap-3 text-sm text-gray-500 ${className}`}>
      <div className="flex items-center gap-3">
        {pastEnd ? (
          <span>
            Trang {page + 1} không có dòng nào ({totalItems.toLocaleString('vi-VN')} dòng).{' '}
            <button type="button" onClick={() => onPageChange(totalPages - 1)} className="text-primary-600 font-medium hover:underline">
              Về trang {totalPages}
            </button>
          </span>
        ) : (
          <span>Hiển thị {from.toLocaleString('vi-VN')}–{to.toLocaleString('vi-VN')} / {totalItems.toLocaleString('vi-VN')}</span>
        )}
        {onSizeChange && (
          <label className="flex items-center gap-1.5">
            <span className="sr-only sm:not-sr-only">Số dòng</span>
            <select value={size} onChange={(event) => onSizeChange(Number(event.target.value))}
              className="border border-gray-200 rounded-lg px-2 py-1 bg-white text-gray-700" aria-label="Số dòng mỗi trang">
              {sizes.map((option) => <option key={option} value={option}>{option}</option>)}
            </select>
          </label>
        )}
      </div>
      <nav className="flex items-center gap-1" aria-label="Phân trang">
        <button type="button" disabled={page === 0} onClick={() => onPageChange(page - 1)}
          className={`${button} border border-gray-200 hover:bg-gray-50 disabled:opacity-40 disabled:hover:bg-transparent`} aria-label="Trang trước">
          <ChevronLeft className="w-4 h-4" /><span className="hidden sm:inline ml-0.5">Trước</span>
        </button>
        {pageItems(page, pageCount).map((item) => (typeof item === 'string' ? (
          <span key={item} className="px-1 text-gray-400">…</span>
        ) : (
          <button key={item} type="button" onClick={() => onPageChange(item)} aria-current={item === page ? 'page' : undefined}
            className={`${button} ${item === page ? 'bg-primary-50 text-primary-600 font-semibold' : 'hover:bg-gray-50 text-gray-600'}`}>
            {item + 1}
          </button>
        )))}
        <button type="button" disabled={page >= pageCount - 1} onClick={() => onPageChange(page + 1)}
          className={`${button} border border-gray-200 hover:bg-gray-50 disabled:opacity-40 disabled:hover:bg-transparent`} aria-label="Trang sau">
          <span className="hidden sm:inline mr-0.5">Sau</span><ChevronRight className="w-4 h-4" />
        </button>
      </nav>
    </div>
  );
};

export default Pagination;
