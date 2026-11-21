/**
 * Thanh bộ lọc trên đầu mọi bảng: ô tìm kiếm (SearchBox) + các select + khoảng ngày (DateRangeFilter), cùng một kiểu.
 * Ô tìm kiếm nên đặt đầu tiên và chiếm phần còn lại (className="flex-1" trên SearchBox).
 *   <FilterBar>
 *     <SearchBox {...list.search} className="flex-1" placeholder="…" />
 *     <select …>…</select>
 *     <DateRangeFilter … />
 *   </FilterBar>
 */
const FilterBar = ({ children, className = '' }) => (
  <div className={`bg-white rounded-2xl border border-gray-100 p-4 flex flex-col xl:flex-row gap-3 xl:items-center ${className}`}>
    {children}
  </div>
);

export default FilterBar;
