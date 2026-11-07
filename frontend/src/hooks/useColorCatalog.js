import { useEffect, useSyncExternalStore } from 'react';
import { colorCatalogVersion, loadColorCatalog, subscribeColorCatalog } from '../utils/colorSwatch';

/**
 * Call it in a component that draws colour swatches (colorSwatch(name)): it loads the colour codes the admin chose in
 * "Size & màu sắc" once for the whole app and draws the component again when they arrive.
 */
export function useColorCatalog() {
  useEffect(() => {
    loadColorCatalog();
  }, []);
  return useSyncExternalStore(subscribeColorCatalog, colorCatalogVersion);
}

export default useColorCatalog;
