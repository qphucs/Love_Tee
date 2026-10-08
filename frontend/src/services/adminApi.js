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

// Love Reward. Writes are allowed for manager / admin only (POS staff reads).
export const adminVoucherApi = {
  /** params: keyword, isActive, discountType, isPublic, page, size -> PageResponse with issuedCount, activeCount, linkedMilestones */
  search: (params) => data(apiClient.get('/admin/vouchers', { params })),
  /** { total, running, expiringSoon, totalUsed } */
  getStats: () => data(apiClient.get('/admin/vouchers/stats')),
  create: (payload) => data(apiClient.post('/admin/vouchers', payload)),
  update: (voucherId, payload) => data(apiClient.put(`/admin/vouchers/${voucherId}`, payload)),
  setStatus: (voucherId, isActive) => data(apiClient.put(`/admin/vouchers/${voucherId}/status`, { isActive })),
};

export const adminMilestoneApi = {
  /** All milestones by days, with achievedCount, claimedCount, voucher and locked. */
  list: () => data(apiClient.get('/admin/milestones')),
  create: (payload) => data(apiClient.post('/admin/milestones', payload)),
  update: (milestoneId, payload) => data(apiClient.put(`/admin/milestones/${milestoneId}`, payload)),
  setStatus: (milestoneId, isActive) => data(apiClient.put(`/admin/milestones/${milestoneId}/status`, { isActive })),
  /** Couples that reached the milestone: [{ rewardId, rewardStatus, achievedAt, claimedAt, fulfilledAt, coupleName, owner, partner }] */
  couples: (milestoneId) => data(apiClient.get(`/admin/milestones/${milestoneId}/couples`)),
  /** "Quà cần trao": claimed gifts not handed over yet. */
  gifts: () => data(apiClient.get('/admin/couple-milestone-rewards/gifts')),
  /** "Đã trao": fulfilled_at = now. */
  fulfill: (rewardId) => data(apiClient.put(`/admin/couple-milestone-rewards/${rewardId}/fulfill`)),
};

export const adminCoupleApi = {
  /** params: keyword, status (pending|active|declined|cancelled|expired|archived), page, size. Rows carry serverNow. */
  search: (params) => data(apiClient.get('/admin/couples', { params })),
  /** { couple, rewards, vouchers, pointLogs, serverNow } */
  get: (coupleId) => data(apiClient.get(`/admin/couples/${coupleId}`)),
};

export default { adminProductApi, adminCategoryApi, adminInvoiceApi, adminStoreApi, adminVoucherApi, adminMilestoneApi, adminCoupleApi };
