import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { PAGE_SIZES } from '../components/shared/Pagination';

/**
 * State of a server-paged list kept in the URL, so F5 and the back button keep the page, the size and the filters.
 * The URL holds page 1-based (?page=2&size=20) and only the values that differ from the defaults; `page` returned here
 * is zero-based for the API. prefix separates several lists of one page (tabs), e.g. prefix "doc" -> ?docPage=2.
 *
 * const { params, page, size, setParams, setPage, setSize } = useListParams({ keyword: '', status: '' });
 * setParams({ status: 'active' }) goes back to page 1; setPage(3) keeps the filters.
 */
const useListParams = (defaults, { prefix = '', defaultSize = PAGE_SIZES[0] } = {}) => {
  const [searchParams, setSearchParams] = useSearchParams();
  const key = useCallback((name) => (prefix ? `${prefix}${name.charAt(0).toUpperCase()}${name.slice(1)}` : name), [prefix]);
  const defaultsKey = JSON.stringify(defaults);

  const params = useMemo(() => {
    const base = JSON.parse(defaultsKey);
    return Object.fromEntries(Object.entries(base).map(([name, fallback]) => [name, searchParams.get(key(name)) ?? fallback]));
  }, [searchParams, defaultsKey, key]);

  const page = Math.max(0, (Number(searchParams.get(key('page'))) || 1) - 1);
  const rawSize = Number(searchParams.get(key('size')));
  const size = PAGE_SIZES.includes(rawSize) ? rawSize : defaultSize;

  const update = useCallback((changes, { resetPage = true } = {}) => {
    setSearchParams((current) => {
      const next = new URLSearchParams(current);
      const base = JSON.parse(defaultsKey);
      Object.entries(changes).forEach(([name, value]) => {
        const fallback = name === 'page' ? 1 : name === 'size' ? defaultSize : base[name];
        if (value === undefined || value === null || value === '' || String(value) === String(fallback ?? '')) {
          next.delete(key(name));
        } else {
          next.set(key(name), value);
        }
      });
      if (resetPage && !('page' in changes)) next.delete(key('page'));
      return next;
    }, { replace: true });
  }, [setSearchParams, defaultsKey, key, defaultSize]);

  return {
    params,
    page,
    size,
    /** Filters / keyword / sort: back to page 1. */
    setParams: update,
    /** Zero-based page. */
    setPage: useCallback((index) => update({ page: index + 1 }, { resetPage: false }), [update]),
    setSize: useCallback((value) => update({ size: value }), [update]),
  };
};

/** Text typed in a search box, applied to the list 350 ms after the last key. */
export const useDebouncedSearch = (value, onApply, delay = 350) => {
  const [text, setText] = useState(value || '');
  useEffect(() => {
    setText(value || '');
  }, [value]);
  useEffect(() => {
    if (text.trim() === (value || '')) return undefined;
    const timer = setTimeout(() => onApply(text.trim()), delay);
    return () => clearTimeout(timer);
  }, [text, value, onApply, delay]);
  return [text, setText];
};

export default useListParams;
