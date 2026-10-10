import { useCallback, useEffect, useState } from 'react';
import InventoryBoard from '../../components/inventory/InventoryBoard';
import Loading from '../../components/shared/Loading';
import ErrorState from '../../components/shared/ErrorState';
import { adminStoreApi } from '../../services/adminApi';

/** /admin/inventory — stock, documents and history of any store or warehouse, and the stores themselves. */
const Inventory = () => {
  const [stores, setStores] = useState(null);
  const [error, setError] = useState(null);

  const loadStores = useCallback(() => {
    adminStoreApi.getAllStores().then((list) => { setStores(list || []); setError(null); }).catch(setError);
  }, []);

  useEffect(() => {
    loadStores();
  }, [loadStores]);

  if (error) return <ErrorState title="Không tải được cửa hàng" message={error.message} onRetry={loadStores} />;
  if (!stores) return <Loading text="Đang tải cửa hàng..." />;
  return <InventoryBoard stores={stores} isAdmin onStoresChanged={loadStores} />;
};

export default Inventory;
