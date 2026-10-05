/** Footer of admin tables for zero-based backend paging ({ page, size, totalItems, totalPages }). */
const AdminPagination = ({ page, pageSize, totalItems, totalPages, onPageChange, itemLabel = 'mục' }) => {
  if (!totalItems) return null;
  const from = page * pageSize + 1;
  const to = Math.min((page + 1) * pageSize, totalItems);

  // Show at most 5 page buttons around the current page.
  const start = Math.max(0, Math.min(page - 2, totalPages - 5));
  const pages = Array.from({ length: Math.min(5, totalPages) }, (_, index) => start + index);

  return (
    <div className="p-4 border-t border-gray-100 flex flex-col sm:flex-row items-center justify-between gap-3 text-sm text-gray-500">
      <p>Hiển thị {from}-{to} của {totalItems} {itemLabel}</p>
      {totalPages > 1 && (
        <div className="flex gap-1">
          <button
            type="button"
            disabled={page === 0}
            onClick={() => onPageChange(page - 1)}
            className="px-3 py-1 border border-gray-200 rounded hover:bg-gray-50 disabled:opacity-40"
          >
            Trước
          </button>
          {pages.map((index) => (
            <button
              key={index}
              type="button"
              onClick={() => onPageChange(index)}
              className={`px-3 py-1 rounded ${index === page ? 'bg-primary-50 text-primary-600 font-medium' : 'hover:bg-gray-50'}`}
            >
              {index + 1}
            </button>
          ))}
          <button
            type="button"
            disabled={page >= totalPages - 1}
            onClick={() => onPageChange(page + 1)}
            className="px-3 py-1 border border-gray-200 rounded hover:bg-gray-50 disabled:opacity-40"
          >
            Sau
          </button>
        </div>
      )}
    </div>
  );
};

export default AdminPagination;
