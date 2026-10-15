// Store counter API v2 (staff and admin): POS, invoices, stock and customers. One path for both roles; the backend
// applies the scope (staff: their own store). Admin staff management stays in staffApi.js.
import { apiV2 } from './apiClient';

/** Invoices of the shop: staff see online orders + POS invoices of their store, the admin everything (and refunds). */
export const storeInvoiceApi = {
  /**
   * params: keyword (code), customerPhone, status, paymentStatus, channel (online | pos), storeId (admin), fromDate,
   * toDate, sort (createdAt | grandTotal | code, asc | desc), page, size → { items, page, size, totalItems, totalPages }
   */
  getInvoices: (params, options) => apiV2.get('/staff/invoices', { params, ...options }),
  /** { invoice, customer, store, seller, vouchers, payments, allowedNextStatuses } */
  getInvoice: (invoiceId) => apiV2.get(`/staff/invoices/${invoiceId}`),
  /** payload: { status, note, carrierName, trackingCode } → the updated detail */
  updateStatus: (invoiceId, payload) => apiV2.patch(`/staff/invoices/${invoiceId}`, payload),
};

export const staffInvoiceApi = storeInvoiceApi;

/** Selling at the counter. The store is the seller's store (staff_profiles), never sent by the client. */
export const posApi = {
  /** The open shift of the signed-in seller or null (204). */
  getCurrentShift: () => apiV2.get('/pos/shifts/current'),
  openShift: (initialCash) => apiV2.post('/pos/shifts', { initialCash }),
  closeShift: (shiftId, actualCash, note) => apiV2.post(`/pos/shifts/${shiftId}/actions/close`, { actualCash, note }),
  /** Products with variants and the stock of the store. */
  getProducts: async (keyword, options) => (await apiV2.get('/pos/products', { params: { keyword }, ...options })) || [],
  /** Exact SKU or barcode (scanner + Enter); 404 when unknown. */
  lookup: (code, options) => apiV2.get(`/pos/variants/by-code/${encodeURIComponent(code)}`, options),
  /** order: { customerId, items: [{ variantId, quantity }], voucherCodes } → prices computed by the backend */
  quote: (order) => apiV2.post('/pos/quote', order),
  /** order + payments: [{ method, amount, cashGiven, note }] → invoice detail for the receipt (201) */
  checkout: (order) => apiV2.post('/pos/invoices', order),
};

/**
 * Stock of the stores. Staff: their own store (another storeId answers 403), receipts and stocktakes;
 * admin: storeId chooses the store (history and documents without storeId cover every store), disposals too.
 */
export const inventoryApi = {
  /**
   * params: storeId, keyword, filter (all | low | out), categoryId, sort (code | sku | name | stock, asc | desc), page, size
   * → { items, page, size, totalItems, totalPages, store: { storeId, storeCode, storeName }, counts: { total, low, out } }
   */
  getStock: (params, options) => apiV2.get('/staff/inventory', { params, ...options }),
  /** One SKU of the store: { variantId, productCode, productName, sku, size, color, stock, active } */
  getSku: (variantId, storeId) => apiV2.get(`/staff/inventory/${variantId}`, { params: { storeId } }),
  /** History: params storeId, variantId, productId, keyword, type, fromDate, toDate, actorId, page, size */
  searchMovements: (params, options) => apiV2.get('/staff/inventory/movements', { params, ...options }),
  /** [{ accountId, name }] who changed stock */
  getActors: (storeId) => apiV2.get('/staff/inventory/actors', { params: { storeId } }),
  /** Documents: params storeId, type (import | adjust | dispose), keyword, fromDate, toDate, actorId, page, size */
  getDocuments: (params, options) => apiV2.get('/staff/inventory/documents', { params, ...options }),
  /** { document, lines } */
  getDocument: (documentId) => apiV2.get(`/staff/inventory/documents/${documentId}`),
  /** { type, storeId, supplierName, note, lines: [{ variantId, quantity }] } (adjust: quantity = counted) → { document, lines } (201) */
  createDocument: (payload) => apiV2.post('/staff/inventory/documents', payload),
};

/** Customers: staff change name and phone and see their store's numbers; the admin edits everything and locks. */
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
