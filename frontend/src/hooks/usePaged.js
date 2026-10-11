import { useEffect, useRef, useState } from 'react';

/**
 * Server-paged loader of a sub-list (local state: the URL belongs to the main page). key: the filters as a string;
 * a new key goes back to the first page.
 */
const usePaged = (fetcher, key) => {
  const fetcherRef = useRef(fetcher);
  const [state, setState] = useState({ key, page: 0, size: 10 });
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null);
  const page = state.key === key ? state.page : 0;
  useEffect(() => {
    fetcherRef.current = fetcher;
  });
  useEffect(() => {
    let cancelled = false;
    fetcherRef.current(page, state.size)
      .then((data) => { if (!cancelled) { setResult(data); setError(null); } })
      .catch((err) => { if (!cancelled) setError(err); });
    return () => { cancelled = true; };
  }, [page, state.size, key]);
  return {
    result,
    error,
    setPage: (next) => setState((current) => ({ ...current, key, page: next })),
    setSize: (size) => setState({ key, page: 0, size }),
  };
};

export default usePaged;
