// "Tài khoản của tôi" (API v1, envelope { success, message, data }). The customer always comes from the token.
import { apiClient } from './apiClient';

const data = async (request) => (await request).data;

export const myProfileApi = {
  /** { fullName, emailMasked, phoneMasked, hasPhone, gender, dob, avatarUrl, loveId, loveIdChangesLeftToday, ... } */
  get: () => data(apiClient.get('/me/profile')),
  /** { fullName, gender, dob } */
  update: (payload) => apiClient.put('/me/profile', payload),
  /** JPG / PNG / WEBP, ≤ 2MB, ≥ 200x200 (the page crops it square first). */
  uploadAvatar: (file) => {
    const form = new FormData();
    form.append('file', file);
    return data(apiClient.post('/me/avatar', form));
  },
  removeAvatar: () => data(apiClient.delete('/me/avatar')),
  changeEmail: (email, currentPassword) => data(apiClient.put('/me/email', { email, currentPassword }, { silent: true })),
  changePhone: (phone, currentPassword) => data(apiClient.put('/me/phone', { phone, currentPassword }, { silent: true })),
  /** → { loveId, changesLeftToday } */
  regenerateLoveId: (currentPassword) => data(apiClient.post('/me/love-id/regenerate', { currentPassword }, { silent: true })),
  changePassword: (oldPassword, newPassword) => apiClient.put('/me/password', { oldPassword, newPassword }, { silent: true }),
};

export const myAddressApi = {
  list: () => data(apiClient.get('/me/addresses')),
  /** { recipientName, phone, provinceCode, wardCode, streetAddress, label, labelName, isDefault } */
  create: (payload) => data(apiClient.post('/me/addresses', payload, { silent: true })),
  update: (addressId, payload) => data(apiClient.put(`/me/addresses/${addressId}`, payload, { silent: true })),
  setDefault: (addressId) => data(apiClient.put(`/me/addresses/${addressId}/default`)),
  /** Soft delete; returns the new address book. */
  remove: (addressId) => data(apiClient.put(`/me/addresses/${addressId}/status`, { isActive: false })),
};

// Provinces / wards never change during a session: loaded once.
let provincesPromise = null;
const wardsByProvince = new Map();

export const addressCatalogApi = {
  /** [{ code, name, fullName, type, wardCount }] */
  provinces: () => {
    if (!provincesPromise) {
      provincesPromise = data(apiClient.get('/address/provinces')).catch((error) => {
        provincesPromise = null;
        throw error;
      });
    }
    return provincesPromise;
  },
  /** [{ code, name, fullName, type }] */
  wards: (provinceCode) => {
    if (!wardsByProvince.has(provinceCode)) {
      wardsByProvince.set(provinceCode, data(apiClient.get(`/address/provinces/${provinceCode}/wards`)).catch((error) => {
        wardsByProvince.delete(provinceCode);
        throw error;
      }));
    }
    return wardsByProvince.get(provinceCode);
  },
};

export const myOverviewApi = {
  /** { profile, wallet, orders: { counts, recent }, couple, vouchers, unreadNotifications, openCustomInquiries, suggestions } */
  get: () => data(apiClient.get('/me/overview')),
};

export const myOrdersApi = {
  /** tab: all | pending | processing | shipping | completed | cancelled; fromDate / toDate: ngày đặt (yyyy-MM-dd) → { tab, keyword, counts, page } */
  search: ({ tab = 'all', keyword = '', fromDate, toDate, page = 0, size = 10 } = {}, options = {}) => {
    const params = new URLSearchParams({ tab, page, size });
    if (keyword.trim()) params.set('keyword', keyword.trim());
    if (fromDate) params.set('fromDate', fromDate);
    if (toDate) params.set('toDate', toDate);
    return data(apiClient.get(`/me/orders?${params}`, options));
  },
  /** "Mua lại" → { addedLines, addedQuantity, skipped: [{ productName, reason }] } */
  reorder: (invoiceId) => data(apiClient.post(`/me/orders/${invoiceId}/reorder`)),
};

export const myLoyaltyApi = {
  /** { totalPoints, lifetimeEarned, earnRateVnd, tier, checkedInToday, stats, missions, claimableCount, transactions } */
  get: () => data(apiClient.get('/me/loyalty')),
  checkin: () => data(apiClient.post('/me/loyalty/checkin')),
  claimMission: (missionId) => data(apiClient.post(`/me/loyalty/missions/${missionId}/claim`)),
};

