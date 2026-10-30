import { useCallback, useEffect, useMemo, useState } from 'react';
import { adminAttributeApi } from '../services/adminApi';

/**
 * The size and colour lists of "Size & màu sắc" (admin): every entry in sizes / colors, and activeSizes / activeColors
 * (what the product form offers, in the order the admin set). reload() reads them again, e.g. after adding one in
 * another tab.
 */
export function useAttributeOptions() {
  const [state, setState] = useState({ sizes: [], colors: [], loading: true, error: null });

  const load = useCallback(async () => {
    setState((current) => ({ ...current, loading: true }));
    try {
      const [sizes, colors] = await Promise.all([adminAttributeApi.getSizes(), adminAttributeApi.getColors()]);
      setState({ sizes: sizes || [], colors: colors || [], loading: false, error: null });
    } catch (error) {
      setState((current) => ({ ...current, loading: false, error }));
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const activeSizes = useMemo(() => state.sizes.filter((size) => size.isActive), [state.sizes]);
  const activeColors = useMemo(() => state.colors.filter((color) => color.isActive), [state.colors]);

  return { ...state, activeSizes, activeColors, reload: load };
}

export default useAttributeOptions;
