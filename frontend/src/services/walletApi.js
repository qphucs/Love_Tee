// Ví LoveTee, linked bank accounts and spending (API v1, envelope { success, message, data }).
// The customer always comes from the token; money is VND without decimals.
import { apiClient } from './apiClient';

const data = async (request) => (await request).data;

const query = (params) => {
  const search = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== '') search.set(key, value);
  });
  const text = search.toString();
  return text ? `?${text}` : '';
};

export const walletApi = {
  /** { balance, totalTopup, totalWithdrawn, pendingWithdrawalCount, pendingWithdrawalAmount, pendingTopupCount, demoMode, limits } */
  overview: (options) => data(apiClient.get('/me/wallet', options)),
  /** type: topup | withdraw | ... ; from / to: yyyy-MM-dd → page of { type, typeLabel, amount (signed), balanceAfter, referenceCode, note, createdAt } */
  transactions: ({ type, from, to, page = 0, size = 10 } = {}) =>
    data(apiClient.get(`/me/wallet/transactions${query({ type, from, to, page, size })}`)),

  createTopup: (amount) => data(apiClient.post('/me/wallet/topups', { amount }, { silent: true })),
  topups: ({ page = 0, size = 10 } = {}) => data(apiClient.get(`/me/wallet/topups${query({ page, size })}`)),
  /** Polled every 5 s by the top-up screen (silent: no error toast for a poll). */
  topup: (topupId, options) => data(apiClient.get(`/me/wallet/topups/${topupId}`, options)),
  cancelTopup: (topupId) => data(apiClient.put(`/me/wallet/topups/${topupId}/cancel`)),
  /** Demo only (absent in prod). amount empty = exactly the order amount. */
  simulatePaid: (topupId, amount) => data(apiClient.post(`/me/wallet/topups/${topupId}/simulate-paid`, amount ? { amount } : {})),

  withdraw: ({ amount, bankAccountId, currentPassword }) =>
    data(apiClient.post('/me/wallet/withdrawals', { amount, bankAccountId, currentPassword }, { silent: true })),
  withdrawals: ({ page = 0, size = 10 } = {}) => data(apiClient.get(`/me/wallet/withdrawals${query({ page, size })}`)),
  cancelWithdrawal: (withdrawalId) => data(apiClient.put(`/me/wallet/withdrawals/${withdrawalId}/cancel`)),

  /** { orderCount, totalSpent, averageOrder, voucherSavings, months: [{ month, amount, orders }], methods: [{ method, label, amount, percent }] } */
  spending: ({ from, to } = {}) => data(apiClient.get(`/me/spending${query({ from, to })}`)),
};

// The bank list never changes during a session: loaded once.
let banksPromise = null;

export const bankAccountApi = {
  /** [{ code, bin, shortName, name }] */
  banks: () => {
    if (!banksPromise) {
      banksPromise = data(apiClient.get('/banks')).catch((error) => {
        banksPromise = null;
        throw error;
      });
    }
    return banksPromise;
  },
  /** [{ bankAccountId, bankName, accountNumberMasked, accountHolder, isDefault, status, statusLabel, canSimulateVerify }] */
  list: () => data(apiClient.get('/me/bank-accounts')),
  add: ({ bankCode, accountNumber, accountHolder, currentPassword }) =>
    data(apiClient.post('/me/bank-accounts', { bankCode, accountNumber, accountHolder, currentPassword }, { silent: true })),
  setDefault: (bankAccountId) => data(apiClient.put(`/me/bank-accounts/${bankAccountId}/default`)),
  /** Soft delete, password typed again. */
  remove: (bankAccountId, currentPassword) =>
    apiClient.put(`/me/bank-accounts/${bankAccountId}/status`, { isActive: false, currentPassword }, { silent: true }),
  /** Demo only: "Giả lập xác minh thành công / thất bại". */
  simulateVerification: (bankAccountId, status) => data(apiClient.put(`/me/bank-accounts/${bankAccountId}/verification`, { status })),
};
