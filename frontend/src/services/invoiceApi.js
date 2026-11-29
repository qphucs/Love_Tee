import { apiV2 } from './apiClient';

// Orders (invoices) of the signed-in customer through API v2. Errors are thrown (ApiError) so pages can show them.
export const invoiceApi = {
  /** 201 with { invoiceId, invoiceCode, invoiceStatus, paymentStatus, grandTotal }. */
  createInvoice: (payload) => apiV2.post('/me/invoices', payload),

  /** params: status, page (zero-based), size. Returns { items, page, size, totalItems, totalPages }, newest first. */
  getMyInvoices: (params) => apiV2.get('/me/invoices', { params }),

  getInvoice: (invoiceId) => apiV2.get(`/me/invoices/${invoiceId}`),

  /** Only while pending or confirmed. Returns the cancelled invoice. */
  cancelInvoice: (invoiceId, reason) => apiV2.post(`/me/invoices/${invoiceId}/actions/cancel`, { reason }),

  /** Demo: simulate bank transfer QR settlement for an unpaid online invoice. */
  simulatePayment: (invoiceId) => apiV2.post(`/me/invoices/${invoiceId}/actions/simulate-paid`),

  /** Customer submits a return/refund request for a completed order within return window. */
  requestReturn: (invoiceId, payload) => apiV2.post(`/me/invoices/${invoiceId}/return-requests`, payload),

  /** Customer cancels a pending return request. */
  cancelReturnRequest: (invoiceId, requestId) => apiV2.post(`/me/invoices/${invoiceId}/return-requests/${requestId}/cancel`),
};

export default invoiceApi;
