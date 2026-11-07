import { useCallback, useEffect, useRef, useState } from 'react';
import useListParams from './useListParams';

export const SEARCH_DEBOUNCE_MS = 300;

/**
 * The one hook of every server-paged list: keyword + filters + page + sort in the URL (F5 and Back keep them), and
 * the request of the list.
 *  - The search box keeps its own text (typing stays smooth, Vietnamese input methods are not disturbed); the keyword
 *    goes to the URL 300 ms after the last key, at once on Enter, never during an IME composition. Trimmed; a new
 *    keyword goes back to page 1.
 *  - Each new query cancels the previous request (AbortController): an old answer never replaces a newer one, and a
 *    cancelled request shows no error.
 *  - The previous result stays on screen while the next one loads (`loading` dims it).
 *
 * const list = useListQuery({
 *   defaults: { status: '', sort: '' }, prefix: 'doc',
 *   fetcher: (query, { signal }) => api.search(query, { signal }),   // query = { keyword, ...filters, page, size }
 *   deps: [categoryId],                                               // other values the request depends on
 * });
 * <SearchBox {...list.search} placeholder="Tìm theo mã đơn, tên khách, SĐT…" />
 */
const useListQuery = ({ defaults = {}, prefix = '', defaultSize, fetcher, deps = [], enabled = true }) => {
  const list = useListParams({ keyword: '', ...defaults }, { prefix, defaultSize });
  const { params, page, size, setParams } = list;
  const keyword = params.keyword || '';

  // ---- search text ----
  const [text, setText] = useState(keyword);
  const [composing, setComposing] = useState(false);
  const appliedRef = useRef(keyword);

  // keyword changed from outside (Back button, a link, "Bỏ lọc"): show it; our own changes are ignored so a key typed
  // while the URL catches up is never lost
  useEffect(() => {
    if (keyword === appliedRef.current) return;
    appliedRef.current = keyword;
    setText(keyword);
  }, [keyword]);

  const apply = useCallback((value) => {
    const next = value.trim();
    appliedRef.current = next;
    setParams({ keyword: next });
  }, [setParams]);

  useEffect(() => {
    if (composing || text.trim() === keyword) return undefined;
    const timer = setTimeout(() => apply(text), SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [text, keyword, composing, apply]);

  // ---- request ----
  const fetcherRef = useRef(fetcher);
  useEffect(() => {
    fetcherRef.current = fetcher;
  });
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(Boolean(enabled));
  const [reloadKey, setReloadKey] = useState(0);
  const queryKey = JSON.stringify([params, page, size, deps, enabled]);

  // one request per query (queryKey = filters, page, size, deps), cancelled when the next one starts
  useEffect(() => {
    const [query, queryPage, querySize, , queryEnabled] = JSON.parse(queryKey);
    if (!queryEnabled || !fetcherRef.current) return undefined;
    const controller = new AbortController();
    setLoading(true);
    fetcherRef.current({ ...query, page: queryPage, size: querySize }, { signal: controller.signal })
      .then((data) => {
        if (controller.signal.aborted) return;
        setResult(data);
        setError(null);
      })
      .catch((err) => {
        if (controller.signal.aborted || err?.aborted || err?.name === 'AbortError') return;
        setError(err);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [queryKey, reloadKey]);

  const reload = useCallback(() => setReloadKey((key) => key + 1), []);

  /** Same query again in the background (no loading state, no error toast): for lists that follow new records. */
  const refresh = useCallback(async () => {
    const [query, queryPage, querySize, , queryEnabled] = JSON.parse(queryKey);
    if (!queryEnabled || !fetcherRef.current) return;
    try {
      setResult(await fetcherRef.current({ ...query, page: queryPage, size: querySize }, { silent: true }));
    } catch {
      // the next refresh tries again; the list on screen stays as it was
    }
  }, [queryKey]);

  return {
    ...list,
    keyword,
    result,
    setResult,
    error,
    loading,
    reload,
    refresh,
    search: {
      value: text,
      onChange: setText,
      onSubmit: () => apply(text),
      onClear: () => { setText(''); apply(''); },
      pending: (text.trim() !== keyword && !composing) || (loading && Boolean(keyword)),
      onCompositionStart: () => setComposing(true),
      onCompositionEnd: (event) => { setComposing(false); setText(event.currentTarget.value); },
    },
  };
};

export default useListQuery;
