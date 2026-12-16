import { apiV2 } from './apiClient';

// Orders (invoices) of the signed-in customer through API v2. Errors are thrown (ApiError) so pages can show them.
export const invoiceApi = {
  /** 201 with { invoiceId, invoiceCode, invoiceStatus, paymentStatus, grandTotal }. */
  createInvoice: (payload) => apiV2.post('/me/invoices', payload),

  /** params: status, page (zero-based), size. Returns { items, page, size, totalItems, totalPages }, newest first. */
  getMyInvoices: (params) => apiV2.get('/me/invoices', { params }),

  /** options.silent: no error toast (used by the polling while a bank transfer is awaited). */
  getInvoice: (invoiceId, { silent = false } = {}) => apiV2.get(`/me/invoices/${invoiceId}`, { silent }),

  /** Only while pending or confirmed. Returns the cancelled invoice. */
  cancelInvoice: (invoiceId, reason, refund = {}) => apiV2.post(`/me/invoices/${invoiceId}/actions/cancel`, {
    reason, refundMethod: refund.refundMethod || null, refundBankAccountId: refund.refundBankAccountId || null,
  }, { silent: Boolean(refund.refundMethod) }),

  /** Demo only (invoice.transfer.canSimulate): the bank notification of this order's transfer. Returns the invoice. */
  simulateTransfer: (invoiceId) => apiV2.post(`/me/invoices/${invoiceId}/actions/simulate-paid`),
};

export default invoiceApi;
