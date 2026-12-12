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
  /** Lịch sử ca: params staffId (admin), from, to (yyyy-MM-dd), page, size -> page of shifts, newest first. */
  getShifts: (params, options) => apiV2.get('/pos/shifts', { params, ...options }),
  /** Đổi / trả: the counter invoice of a code with what can still come back. */
  getReturnable: (invoiceCode) => apiV2.get(`/pos/returns/invoices/${encodeURIComponent(invoiceCode)}`),
  /** { invoiceId, lines: [{ invoiceDetailId, quantity }], reason, refundMethod, exchangeItems?, payments? } -> { returned, exchangeInvoice } */
  createReturn: (payload) => apiV2.post('/pos/returns', payload),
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
  simulateTransfer: (transferId) => apiV2.post(`/pos/transfers/${transferId}/actions/simulate-paid`),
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
