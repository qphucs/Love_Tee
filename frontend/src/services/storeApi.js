// Counter and back-office API v2 of the one shop (staff and admin): POS, invoices, stock and customers. One path for
// both roles; the backend checks the admin-only actions (refund, disposal, locking customers). Admin staff management
// stays in staffApi.js.
import { apiClient, apiV2 } from './apiClient';

/** Invoices of the shop: staff and admin see every online order and counter invoice; only the admin refunds. */
export const storeInvoiceApi = {
  /**
   * params: keyword (code), customerPhone, status, paymentStatus, channel (online | pos), fromDate,
   * toDate, sort (createdAt | grandTotal | code, asc | desc), page, size → { items, page, size, totalItems, totalPages }
   */
  getInvoices: (params, options) => apiV2.get('/staff/invoices', { params, ...options }),
  /** { invoice, customer, store, seller, vouchers, payments, allowedNextStatuses } */
  getInvoice: (invoiceId) => apiV2.get(`/staff/invoices/${invoiceId}`),
  /** payload: { status, note, carrierName (a code of detail.shippingCarriers; the tracking code is generated) } → the updated detail */
  updateStatus: (invoiceId, payload) => apiV2.patch(`/staff/invoices/${invoiceId}`, payload),
  /** The shop received the bank transfer the order waits for: payload { transferReference } (bank reference) → the updated detail */
  confirmPayment: (invoiceId, payload) => apiV2.post(`/staff/invoices/${invoiceId}/payment-confirmation`, payload),
};

export const staffInvoiceApi = storeInvoiceApi;

/** Selling at the counter. One stock shared with the online shop. */
export const posApi = {
  /** The open shift of the signed-in seller or null (204: no shift open, the counter shows "Mở ca"). */
  getCurrentShift: async () => (await apiV2.get('/pos/shifts/current')) || null,
  /** Sales (tabs) still open of the seller with their 30-minute hold → [{ holdKey, createdAt, expiresAt, extendedCount, expired }] */
  openHolds: async () => (await apiClient.get('/pos/holds', { silent: true })).data || [],
  /** Opens the 30-minute hold of a tab (key = the tab's id); an open one is returned as it is. */
  startHold: async (key) => (await apiClient.post(`/pos/holds/${encodeURIComponent(key)}`, undefined, { silent: true })).data,
  /** Gives the tab 30 more minutes. */
  extendHold: async (key) => (await apiClient.post(`/pos/holds/${encodeURIComponent(key)}/extend`)).data,
  /** The tab is closed or paid: the hold closes. */
  closeHold: (key) => apiClient.delete(`/pos/holds/${encodeURIComponent(key)}`, { silent: true }),
  openShift: (initialCash) => apiV2.post('/pos/shifts', { initialCash }),
  /** The seller closes their own shift, the admin any open one; a difference needs a note. */
  closeShift: (shiftId, actualCash, note) => apiV2.post(`/pos/shifts/${shiftId}/actions/close`, { actualCash, note }),
  /** Thu / chi trong ca: type 'in' (thu) or 'out' (chi), amount, reason -> the open shift, drawer recomputed. */
  recordCashMovement: (type, amount, reason) => apiV2.post('/pos/shifts/current/cash-movements', { type, amount, reason }),
  /** Báo cáo chốt ca: the shift with discounts, payments, categories, products, vouchers and cash in / out. */
  getShiftReport: (shiftId) => apiV2.get(`/pos/shifts/${shiftId}/report`),
  /** Movements of a shift, oldest first. */
  getCashMovements: (shiftId) => apiV2.get(`/pos/shifts/${shiftId}/cash-movements`),
  /** Lịch sử ca: params staffId (admin), from, to (yyyy-MM-dd), page, size -> page of shifts, newest first. */
  getShifts: (params, options) => apiV2.get('/pos/shifts', { params, ...options }),
  /**
   * Đổi / trả (always approved by the admin): a counter invoice or a delivered online order by code, with what can
   * still come back, the customer's verified bank accounts and the open request if any.
   */
  lookupReturn: async (invoiceCode) =>
    (await apiClient.get(`/pos/return-requests/lookup/${encodeURIComponent(invoiceCode)}`, { silent: true })).data,
  /** { invoiceId, lines: [{ invoiceDetailId, quantity, defective }], reason, refundMethod, bankAccountId | refundBank*, exchangeItems?, customerId? } */
  sendReturnRequest: async (payload) => (await apiClient.post('/pos/return-requests', payload, { silent: true })).data,
  /** The seller's own counter requests (the admin: all). */
  getReturnRequests: async ({ status, page = 0, size = 10 } = {}, options) =>
    (await apiClient.get('/pos/return-requests', { params: { status, page, size }, ...options })).data,
  /** Approved request: goods back to stock, money out of the open shift / refund slip, exchange invoice. body { payments, confirmReserved } */
  completeReturnRequest: async (requestId, body) =>
    (await apiClient.post(`/pos/return-requests/${requestId}/complete`, body || {}, { silent: true })).data,
  cancelReturnRequest: async (requestId) => (await apiClient.delete(`/pos/return-requests/${requestId}`)).data,
  /** Products with variants: stock on hand and reserved (held for pending online orders). */
  getProducts: async (keyword, options) => (await apiV2.get('/pos/products', { params: { keyword }, ...options })) || [],
  /** Exact SKU (scanner + Enter); 404 when unknown. */
  lookup: (code, options) => apiV2.get(`/pos/variants/by-code/${encodeURIComponent(code)}`, options),
  /** order: { customerId, items: [{ variantId, quantity }], voucherCodes } → prices computed by the backend */
  quote: (order) => apiV2.post('/pos/quote', order),
  /** Vouchers of the customer for this subtotal: [{ code, title, summary, eligible, discountAmount, reason, recommended }] */
  getVouchers: (customerId, subtotal, options) => apiV2.get('/pos/vouchers', { params: { customerId, subtotal }, silent: true, ...options }),
  /** QR transfer at the counter: { transferId, transferCode, amount, status, qrImageUrl, bankName, accountNumber, accountHolder, expiresAt, canSimulate } */
  createTransfer: (amount) => apiV2.post('/pos/transfers', { amount }, { silent: true }),
  getTransfer: (transferId, options) => apiV2.get(`/pos/transfers/${transferId}`, { silent: true, ...options }),
  /** demo only: the bank notification the provider would send for this QR */
  /** order + payments: [{ method, amount, cashGiven, note, transferId }] → invoice detail for the receipt (201) */
  checkout: (order) => apiV2.post('/pos/invoices', order),
};

/**
 * The one stock of the shop ("Xuất nhập tồn"). stock = on hand, reserved = held for online orders waiting for
 * confirmation, available = stock - reserved. Staff: receipts; the admin: issues and disposals too.
 */
export const inventoryApi = {
  /**
   * params: keyword, filter (all | low | out), categoryId, sort (code | sku | name | stock, asc | desc), page, size
   * → { items, page, size, totalItems, totalPages, counts: { total, low, out } }
   */
  getStock: (params, options) => apiV2.get('/staff/inventory', { params, ...options }),
  /** One SKU: { variantId, productCode, productName, sku, size, color, stock, reserved, available, active } */
  getSku: (variantId) => apiV2.get(`/staff/inventory/${variantId}`),
  /** History: params variantId, productId, keyword, type, fromDate, toDate, actorId, page, size */
  searchMovements: (params, options) => apiV2.get('/staff/inventory/movements', { params, ...options }),
  /** [{ accountId, name }] who changed stock */
  getActors: () => apiV2.get('/staff/inventory/actors'),
  /** Documents: params type (import | export | dispose | out = every issue), keyword, fromDate, toDate, actorId, page, size */
  getDocuments: (params, options) => apiV2.get('/staff/inventory/documents', { params, ...options }),
  /** { document, lines } */
  getDocument: (documentId) => apiV2.get(`/staff/inventory/documents/${documentId}`),
  /** { type, supplierName, note, declaredQuantity (import), lines: [{ variantId, quantity, unitCost }] }, type import | export | dispose → { document, lines } (201) */
  createDocument: (payload) => apiV2.post('/staff/inventory/documents', payload),
};

/** Customers: staff change name and phone; the admin edits everything and locks (never the profile of an admin). */
export const storeCustomerApi = {
  /** params: keyword, status (active | blocked), type (online | counter), sort (code | name | createdAt | orders | spent | points, asc | desc), page, size */
  getCustomers: (params, options) => apiV2.get('/staff/customers', { params, ...options }),
  /** { customer, addresses, vouchers, couple } */
  getCustomer: (customerId) => apiV2.get(`/staff/customers/${customerId}`),
  getInvoices: (customerId, params) => apiV2.get(`/staff/customers/${customerId}/invoices`, { params }),
  /** { fullName, phone, email, gender, dob } (201) */
  createCustomer: (payload) => apiV2.post('/staff/customers', payload),
  /** { fullName, phone } (staff) + { email, gender, dob } (admin) */
  updateCustomer: (customerId, payload) => apiV2.put(`/staff/customers/${customerId}`, payload),
};

export const staffCustomerApi = storeCustomerApi;

export const adminCustomerApi = {
  ...storeCustomerApi,
  /** Admin only. status: active | blocked */
  setStatus: (customerId, status) => apiV2.patch(`/staff/customers/${customerId}`, { status }),
};

/** Lịch làm: the signed-in seller's schedule, shift requests and what "Mở ca" may open now. */
export const myScheduleApi = {
  templates: async () => (await apiClient.get('/staff/schedules/templates')).data || [],
  /** from, to: yyyy-MM-dd */
  mine: async (from, to, options) => (await apiClient.get('/staff/schedules/mine', { params: { from, to }, ...options })).data || [],
  register: async (payload) => (await apiClient.post('/staff/schedules', payload, { silent: true })).data,
  cancel: async (scheduleId) => (await apiClient.delete(`/staff/schedules/${scheduleId}`)).data,
  /** { canOpen, reason, schedule, today } */
  openable: async () => (await apiClient.get('/staff/schedules/openable', { silent: true })).data,
};

/** Admin: shift templates, the week schedule, requests and the timesheet. */
export const scheduleAdminApi = {
  templates: async () => (await apiClient.get('/admin/shift-templates')).data || [],
  saveTemplate: async (templateId, payload) => (templateId
    ? await apiClient.put(`/admin/shift-templates/${templateId}`, payload, { silent: true })
    : await apiClient.post('/admin/shift-templates', payload, { silent: true })).data,
  schedules: async (params, options) => (await apiClient.get('/admin/schedules', { params, ...options })).data || [],
  requests: async (options) => (await apiClient.get('/admin/schedules/requests', options)).data || [],
  assign: async (payload) => (await apiClient.post('/admin/schedules', payload, { silent: true })).data,
  remove: async (scheduleId) => (await apiClient.delete(`/admin/schedules/${scheduleId}`, { silent: true })).data,
  approve: async (scheduleId) => (await apiClient.put(`/admin/schedules/${scheduleId}/approve`, {}, { silent: true })).data,
  reject: async (scheduleId, note) => (await apiClient.put(`/admin/schedules/${scheduleId}/reject`, { note }, { silent: true })).data,
  copyWeek: async (fromMonday, toMonday) => (await apiClient.post('/admin/schedules/copy-week', { fromMonday, toMonday }, { silent: true })).data,
  timesheet: async (params, options) => (await apiClient.get('/admin/timesheets', { params, ...options })).data,
  /** Downloads the .xlsx timesheet (summary + every shift). */
  exportTimesheet: async (params) => {
    const { blob, fileName } = await apiClient.get('/admin/timesheets/export', { params, responseType: 'blob' });
    const url = window.URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', fileName || `bang-cong-${params.from}-${params.to}.xlsx`);
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.URL.revokeObjectURL(url);
  },
  adjust: async (payload) => (await apiClient.post('/admin/timesheets/adjustments', payload, { silent: true })).data,
};
