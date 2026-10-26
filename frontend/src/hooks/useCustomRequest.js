import { useCallback, useEffect, useState } from 'react';
import customRequestApi from '../services/customRequestApi';

/**
 * Detail + timeline of one custom request (customer or staff view, decided by the backend).
 * reload({ silent: true }) refreshes without switching back to the loading state.
 */
export function useCustomRequest(customRequestId) {
  const [request, setRequest] = useState(null);
  const [histories, setHistories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const reload = useCallback(async ({ silent = false } = {}) => {
    if (!customRequestId) {
      setRequest(null);
      setHistories([]);
      setLoading(false);
      return;
    }
    if (!silent) setLoading(true);
    setError(null);
    try {
      const [detail, timeline] = await Promise.all([
        customRequestApi.getDetail(customRequestId),
        customRequestApi.getHistories(customRequestId),
      ]);
      setRequest(detail);
      setHistories(timeline || []);
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, [customRequestId]);

  useEffect(() => {
    reload();
  }, [reload]);

  return { request, histories, loading, error, reload, setRequest };
}

export default useCustomRequest;
