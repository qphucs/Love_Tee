import { useMemo, useState } from 'react';
import { PAGE_SIZES } from '../components/shared/Pagination';

/**
 * Pages a list already loaded in full (no server paging), with the same footer as the server-paged lists:
 * const { pageItems, pagination } = useClientPaging(items);  ...  <Pagination {...pagination} />
 * The page goes back to the last one when rows disappear (e.g. after "Đã trao").
 */
const useClientPaging = (items = [], defaultSize = PAGE_SIZES[0]) => {
  const [page, setPage] = useState(0);
  const [size, setSize] = useState(defaultSize);
  const totalItems = items.length;
  const totalPages = Math.ceil(totalItems / size);
  const current = Math.min(page, Math.max(totalPages - 1, 0));
  const pageItems = useMemo(() => items.slice(current * size, (current + 1) * size), [items, current, size]);

  return {
    pageItems,
    pagination: {
      page: current,
      size,
      totalItems,
      totalPages,
      onPageChange: setPage,
      onSizeChange: (value) => { setSize(value); setPage(0); },
    },
  };
};

export default useClientPaging;
