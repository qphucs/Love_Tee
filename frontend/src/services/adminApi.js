import apiClient from './apiClient';

// Admin catalogue API. There are no delete calls: records are hidden with their status (isActive).
// Every function returns the `data` part of the backend ApiResponse and throws ApiError on failure.
const data = async (request) => (await request).data;

export const adminProductApi = {
  /** params: keyword, categoryId, status (active|inactive), sort, page (zero-based), pageSize */
  getProducts: (params) => data(apiClient.get('/admin/products', { params })),
  getStatistics: () => data(apiClient.get('/admin/products/statistics')),
  getProduct: (productId) => data(apiClient.get(`/admin/products/${productId}`)),
  createProduct: (payload) => data(apiClient.post('/admin/products', payload)),
  updateProduct: (productId, payload) => data(apiClient.put(`/admin/products/${productId}`, payload)),
  updateProductStatus: (productId, isActive) =>
    data(apiClient.put(`/admin/products/${productId}/status`, { isActive })),

  addVariant: (productId, payload) => data(apiClient.post(`/admin/products/${productId}/variants`, payload)),
  updateVariant: (variantId, payload) => data(apiClient.put(`/admin/product-variants/${variantId}`, payload)),
  updateVariantStatus: (variantId, isActive) =>
    data(apiClient.put(`/admin/product-variants/${variantId}/status`, { isActive })),

  addImage: (productId, payload) => data(apiClient.post(`/admin/products/${productId}/images`, payload)),
  /** payload: { isThumbnail?, displayOrder?, isActive? } — isActive false removes the image (soft) */
  updateImage: (imageId, payload) => data(apiClient.put(`/admin/product-images/${imageId}`, payload)),

  /** payload: { storeId, variantId, stockQuantity, shelfLocation? } — 0 means out of stock */
  updateInventory: (payload) => data(apiClient.put('/admin/inventories', payload)),
};

export const adminCategoryApi = {
  /** params: keyword, status (active|inactive) */
  getCategories: (params) => data(apiClient.get('/admin/categories', { params })),
  createCategory: (payload) => data(apiClient.post('/admin/categories', payload)),
  updateCategory: (categoryId, payload) => data(apiClient.put(`/admin/categories/${categoryId}`, payload)),
  updateCategoryStatus: (categoryId, isActive) =>
    data(apiClient.put(`/admin/categories/${categoryId}/status`, { isActive })),
};

export const adminInvoiceApi = {
  /** params: keyword, customerPhone, invoiceStatus, paymentStatus, invoiceChannel, fromDate, toDate, page, size */
  getInvoices: (params) => data(apiClient.get('/admin/invoices', { params })),
  /** { invoice, customer, allowedNextStatuses } */
  getInvoice: (invoiceId) => data(apiClient.get('/admin/invoices/' + invoiceId)),
  updateStatus: (invoiceId, invoiceStatus, note) =>
    data(apiClient.put('/admin/invoices/' + invoiceId + '/status', { invoiceStatus, note })),
};

export const adminStoreApi = {
  getActiveStores: () => data(apiClient.get('/admin/stores')),
};

export default { adminProductApi, adminCategoryApi, adminInvoiceApi, adminStoreApi };
