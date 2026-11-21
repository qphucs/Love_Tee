// Information of the one shop (GET /store-info, public): name, phone, email, address, thank-you line of the receipt.
// Loaded once and shared by the footer, the staff header, the POS and the receipts; the admin settings page puts the
// saved value back here so every screen follows without a reload.
import { apiClient } from './apiClient';

export const DEFAULT_STORE_INFO = {
  storeName: 'LoveTee',
  phone: null,
  email: null,
  address: null,
  receiptFooter: 'Cảm ơn quý khách. Hẹn gặp lại!',
};

let info = null;
let loading = null;
const listeners = new Set();

const emit = () => listeners.forEach((listener) => listener(info));

/** Loads the shop information once (the default values while loading or when the request fails). */
export const loadStoreInfo = () => {
  if (!loading) {
    loading = apiClient.get('/store-info', { silent: true })
      .then((response) => {
        info = { ...DEFAULT_STORE_INFO, ...(response?.data || {}) };
        emit();
        return info;
      })
      .catch(() => {
        loading = null; // tried again by the next screen
        return info || DEFAULT_STORE_INFO;
      });
  }
  return loading;
};

export const getStoreInfo = () => info || DEFAULT_STORE_INFO;

/** After the admin saved the settings. */
export const setStoreInfo = (next) => {
  info = { ...DEFAULT_STORE_INFO, ...next };
  loading = Promise.resolve(info);
  emit();
};

export const subscribeStoreInfo = (listener) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};
