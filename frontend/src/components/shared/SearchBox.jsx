import { forwardRef } from 'react';
import { Loader2, Search, X } from 'lucide-react';

/**
 * The one search box of every list: magnifier, clear button (x), small spinner while searching.
 * Takes the `search` object of useListQuery ({ value, onChange, onSubmit, onClear, pending, composition handlers }):
 * <SearchBox {...list.search} placeholder="Tìm theo mã đơn, tên khách, SĐT…" />
 */
const SearchBox = forwardRef(({
  value, onChange, onSubmit, onClear, pending = false, placeholder = 'Tìm kiếm…', ariaLabel, className = '',
  onCompositionStart, onCompositionEnd, autoFocus, size = 'md', onKeyDown,
}, ref) => {
  const height = size === 'sm' ? 'py-1.5' : 'py-2';
  return (
    <div className={`relative w-full ${className}`}>
      <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true" />
      <input
        ref={ref}
        type="search"
        value={value}
        autoFocus={autoFocus}
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={(event) => {
          onKeyDown?.(event);
          if (event.defaultPrevented) return;
          if (event.key === 'Enter' && !event.nativeEvent.isComposing) {
            event.preventDefault();
            onSubmit?.();
          } else if (event.key === 'Escape' && value) {
            event.preventDefault();
            onClear?.();
          }
        }}
        onCompositionStart={onCompositionStart}
        onCompositionEnd={onCompositionEnd}
        placeholder={placeholder}
        aria-label={ariaLabel || placeholder}
        autoComplete="off"
        spellCheck={false}
        className={`search-box w-full pl-10 pr-16 ${height} bg-gray-50 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary-200`}
      />
      <div className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center gap-1">
        {pending && <Loader2 className="w-4 h-4 text-gray-400 animate-spin" aria-label="Đang tìm" />}
        {value && (
          <button type="button" onClick={onClear} aria-label="Xoá từ khoá"
            className="p-1 rounded-md text-gray-400 hover:text-gray-700 hover:bg-gray-200">
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </div>
    </div>
  );
});
SearchBox.displayName = 'SearchBox';

export default SearchBox;
