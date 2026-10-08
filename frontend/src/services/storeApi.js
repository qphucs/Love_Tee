// Store counter API (staff and admin): POS, invoices, stock and customers. Admin staff management stays in staffApi.js.
import apiClient from './apiClient';

const data = async (request) => (await request).data;

/**
 * Invoices of the shop at a base path: '/staff/invoices' (store staff: online orders + POS of the own store) or
 * '/admin/invoices' (admin: everything, refunds). Same API, the backend applies the scope.
 */
export const invoiceApiAt = (base) => ({
  /** params: keyword, customerPhone, invoiceStatus, paymentStatus, invoiceChannel, storeId (admin), fromDate, toDate, page, size */
  getInvoices: (params) => data(apiClient.get(base, { params })),
  /** { invoice, customer, store, seller, vouchers, payments, allowedNextStatuses } */
  getInvoice: (invoiceId) => data(apiClient.get(`${base}/${invoiceId}`)),
  /** payload: { invoiceStatus, note, carrierName, trackingCode } */
  updateStatus: (invoiceId, payload) => data(apiClient.put(`${base}/${invoiceId}/status`, payload)),
});

export const staffInvoiceApi = invoiceApiAt('/staff/invoices');

/** Selling at the counter. The store is the seller's store (staff_profiles), never sent by the client. */
export const posApi = {
  /** The open shift of the signed-in seller or null. */
  getCurrentShift: () => data(apiClient.get('/pos/shifts/current')),
  openShift: (initialCash) => data(apiClient.post('/pos/shifts/open', { initialCash })),
  closeShift: (shiftId, actualCash, note) => data(apiClient.put(`/pos/shifts/${shiftId}/close`, { actualCash, note })),
  /** Products with variants and the stock of the store. */
  getProducts: async (keyword) => (await apiClient.get('/pos/products', { params: { keyword } })).data || [],
  /** Exact SKU or barcode (scanner + Enter). */
  lookup: (code) => data(apiClient.get('/pos/variants/lookup', { params: { code } })),
  /** order: { customerId, items: [{ variantId, quantity }], voucherCodes } → prices computed by the backend */
  quote: (order) => data(apiClient.post('/pos/quote', order)),
  /** order + payments: [{ method, amount, cashGiven, note }] → invoice detail for the receipt */
  checkout: (order) => data(apiClient.post('/pos/invoices', order)),
};

/** Stock of a store. Staff: their store (storeId ignored); admin: storeId chooses the store. */
export const inventoryApi = {
  /** params: storeId, keyword, filter (all | low | out), page, size → { storeId, storeName, page, counts } */
  getStock: (params) => data(apiClient.get('/staff/inventory', { params })),
  /** { storeId, variantId, quantity, reason, shelfLocation } */
  importStock: (payload) => data(apiClient.post('/staff/inventory/import', payload)),
  /** { storeId, variantId, actualQuantity, reason } */
  adjust: (payload) => data(apiClient.post('/staff/inventory/adjust', payload)),
  getMovements: (variantId, params) => data(apiClient.get(`/staff/inventory/${variantId}/movements`, { params })),
};

/** Customers at a base path: '/staff/customers' (store team) or '/admin/customers' (admin, + lock). */
export const customerApiAt = (base) => ({
  getCustomers: (params) => data(apiClient.get(base, { params })),
  /** { customer, gender, dob, invoiceCount, totalSpent, invoices } */
  getCustomer: (customerId) => data(apiClient.get(`${base}/${customerId}`)),
  /** { fullName, phone, email, gender } */
  createCustomer: (payload) => data(apiClient.post(base, payload)),
  /** { fullName, phone } */
  updateCustomer: (customerId, payload) => data(apiClient.put(`${base}/${customerId}`, payload)),
});

export const staffCustomerApi = customerApiAt('/staff/customers');

export const adminCustomerApi = {
  ...customerApiAt('/admin/customers'),
  /** status: active | blocked */
  setStatus: (customerId, status) => data(apiClient.put(`/admin/customers/${customerId}/status`, { status })),
};
