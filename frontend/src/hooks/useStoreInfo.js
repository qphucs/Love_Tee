import { useEffect, useSyncExternalStore } from 'react';
import { getStoreInfo, loadStoreInfo, subscribeStoreInfo } from '../services/storeInfo';

/** Information of the one shop ({ storeName, phone, email, address, receiptFooter }); defaults until loaded. */
const useStoreInfo = () => {
  const info = useSyncExternalStore(subscribeStoreInfo, getStoreInfo, getStoreInfo);
  useEffect(() => {
    loadStoreInfo();
  }, []);
  return info;
};

export default useStoreInfo;
