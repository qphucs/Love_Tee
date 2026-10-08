import { useEffect, useState } from 'react';
import InventoryBoard from '../../components/inventory/InventoryBoard';
import Loading from '../../components/shared/Loading';
import { adminStoreApi } from '../../services/adminApi';

/** /admin/inventory — stock of any store or warehouse (admin chooses the store). */
const Inventory = () => {
  const [stores, setStores] = useState(null);

  useEffect(() => {
    adminStoreApi.getActiveStores().then((list) => setStores(list || [])).catch(() => setStores([]));
  }, []);

  if (!stores) return <Loading text="Đang tải cửa hàng..." />;
  return <InventoryBoard stores={stores} />;
};

export default Inventory;
