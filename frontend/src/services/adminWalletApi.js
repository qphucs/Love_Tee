// "Ví & giao dịch" (admin only, API v1 envelope). Bank account numbers are shown in full here.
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

export const adminWalletApi = {
  /** { pendingWithdrawals, approvedWithdrawals, waitingWithdrawalAmount, mismatchTopups, lateTopups30Days, unmatchedTransfers30Days, totalWalletBalance } */
  summary: (options) => data(apiClient.get('/admin/wallet/summary', options)),

  /** fromDate / toDate (yyyy-MM-dd): ngày tạo yêu cầu, cả hai ngày đều được tính */
  withdrawals: ({ status, keyword, customerId, fromDate, toDate, page = 0, size = 20 } = {}, options) =>
    data(apiClient.get(`/admin/wallet/withdrawals${query({ status, keyword, customerId, fromDate, toDate, page, size })}`, options)),
  approve: (withdrawalId) => data(apiClient.put(`/admin/wallet/withdrawals/${withdrawalId}/approve`)),
  complete: (withdrawalId, transferReference) =>
    data(apiClient.put(`/admin/wallet/withdrawals/${withdrawalId}/complete`, { transferReference })),
  reject: (withdrawalId, reason, confirmNotTransferred = false) =>
    data(apiClient.put(`/admin/wallet/withdrawals/${withdrawalId}/reject`, { reason, confirmNotTransferred })),

  topups: ({ status, late, keyword, customerId, fromDate, toDate, page = 0, size = 20 } = {}, options) =>
    data(apiClient.get(`/admin/wallet/topups${query({ status, late, keyword, customerId, fromDate, toDate, page, size })}`, options)),
  /** action: credit (add the amount really received) | close (money given back outside LoveTee); note required */
  resolveTopup: (topupId, action, note) => apiClient.put(`/admin/wallet/topups/${topupId}/resolve`, { action, note }),

  /** open = only the transfers still waiting for the admin (money no order took) */
  transfers: ({ result, open, keyword, fromDate, toDate, page = 0, size = 20 } = {}, options) =>
    data(apiClient.get(`/admin/wallet/transfers${query({ result, open, keyword, fromDate, toDate, page, size })}`, options)),
  /** Returns of a delivered online order, line by line. */
  returnable: (invoiceId) => data(apiClient.get(`/admin/invoices/${invoiceId}/returnable`)),
  createOnlineReturn: (invoiceId, body) => data(apiClient.post(`/admin/invoices/${invoiceId}/returns`, body, { silent: true })),
  /** Refund slips of online orders: status pending (waiting for the shop's transfer) | completed | '' (all). */
  refunds: ({ status, page = 0, size = 20 } = {}, options) =>
    data(apiClient.get(`/admin/refunds${query({ status, page, size })}`, options)),
  /** The shop transferred a pending bank refund: the bank reference (used once). */
  /** One slip: full account, transferContent and qrImageUrl while it waits to be transferred. */
  refund: (refundId, options) => data(apiClient.get(`/admin/refunds/${refundId}`, options)),
  completeRefund: (refundId, transferReference) =>
    data(apiClient.put(`/admin/refunds/${refundId}/complete`, { transferReference }, { silent: true })),
  /** action: wallet (customerCode) | bank (reference, used once) | note; note required */
  resolveTransfer: (eventId, body) => data(apiClient.put(`/admin/wallet/transfers/${eventId}/resolve`, body, { silent: true })),

  /** { balance, totalTopup, totalWithdrawn, pendingWithdrawalCount, recentTransactions, bankAccounts } */
  customerWallet: (customerId) => data(apiClient.get(`/admin/customers/${customerId}/wallet`)),
  /** amount signed (+ adds, - takes), reason required */
  adjust: (customerId, amount, reason) => data(apiClient.post(`/admin/customers/${customerId}/wallet/adjust`, { amount, reason }, { silent: true })),
  bankAccounts: (customerId) => data(apiClient.get(`/admin/customers/${customerId}/bank-accounts`)),
  decideBankAccount: (customerId, bankAccountId, status) =>
    data(apiClient.put(`/admin/customers/${customerId}/bank-accounts/${bankAccountId}/status`, { status })),
};

export default adminWalletApi;
