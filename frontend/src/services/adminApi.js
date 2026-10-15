import apiClient from './apiClient';
import { storeInvoiceApi } from './storeApi';

// Admin catalogue API. There are no delete calls: records are hidden with their status (isActive).
// Every function returns the `data` part of the backend ApiResponse and throws ApiError on failure.
const data = async (request) => (await request).data;

/** Image upload of the catalogue: { url } = stored path (/uploads/{folder}/...), folder: categories | products. */
export const adminUploadApi = {
  uploadImage: (file, folder = 'products') => {
    const form = new FormData();
    form.append('file', file);
    return data(apiClient.post('/admin/uploads/images', form, { params: { folder } }));
  },
};

export const adminProductApi = {
  /**
   * params: keyword (name, code, SKU, barcode), categoryId (with sub-categories), status (active|inactive),
   * stock (in|low|out), allowCustomization, sort (createdAt|price|stock|name|code,asc|desc), page (zero-based), size
   */
  getProducts: (params, options) => data(apiClient.get('/admin/products', { params, ...options })),
  getStatistics: () => data(apiClient.get('/admin/products/statistics')),
  getProduct: (productId) => data(apiClient.get(`/admin/products/${productId}`)),
  createProduct: (payload) => data(apiClient.post('/admin/products', payload)),
  updateProduct: (productId, payload) => data(apiClient.put(`/admin/products/${productId}`, payload)),
  /** { code, name, skuWithStock, units, pendingInvoiceCodes, blocked } of "Ngừng kinh doanh" */
  checkDiscontinue: (productId) => data(apiClient.get(`/admin/products/${productId}/discontinue-check`)),
  /** false = ngừng kinh doanh (stock to 0 everywhere), true = kinh doanh lại (stock stays 0). Returns the full response (message). */
  updateProductStatus: (productId, isActive) => apiClient.put(`/admin/products/${productId}/status`, { isActive }),
  /** Recent sales (invoice lines) of the product. */
  getSales: (productId, params) => data(apiClient.get(`/admin/products/${productId}/sales`, { params })),

  addVariant: (productId, payload) => data(apiClient.post(`/admin/products/${productId}/variants`, payload)),
  updateVariant: (variantId, payload) => data(apiClient.put(`/admin/product-variants/${variantId}`, payload)),
  checkVariantDiscontinue: (variantId) => data(apiClient.get(`/admin/product-variants/${variantId}/discontinue-check`)),
  updateVariantStatus: (variantId, isActive) => apiClient.put(`/admin/product-variants/${variantId}/status`, { isActive }),

  addImage: (productId, payload) => data(apiClient.post(`/admin/products/${productId}/images`, payload)),
  /** payload: { isThumbnail?, displayOrder?, isActive? } — isActive false removes the image (soft) */
  updateImage: (imageId, payload) => data(apiClient.put(`/admin/product-images/${imageId}`, payload)),
};

export const adminCategoryApi = {
  /** Paged: params keyword (code, name, slug), status (active|inactive), parentId (0 = top level), sort, page, size */
  getCategories: (params, options) => data(apiClient.get('/admin/categories', { params, ...options })),
  /** Every category for the drop-down lists. */
  getOptions: () => data(apiClient.get('/admin/categories/options')),
  /** { category, children } */
  getCategory: (categoryId) => data(apiClient.get(`/admin/categories/${categoryId}`)),
  createCategory: (payload) => data(apiClient.post('/admin/categories', payload)),
  updateCategory: (categoryId, payload) => data(apiClient.put(`/admin/categories/${categoryId}`, payload)),
  updateCategoryStatus: (categoryId, isActive) =>
    data(apiClient.put(`/admin/categories/${categoryId}/status`, { isActive })),
};

/** Every invoice of every store, refunds included: the store API v2 (the backend gives the admin the whole scope). */
export const adminInvoiceApi = storeInvoiceApi;

/** Stores and warehouses (admin). The code is generated (CH + number); a store is turned off, never deleted. */
export const adminStoreApi = {
  getActiveStores: () => data(apiClient.get('/admin/stores')),
  getAllStores: () => data(apiClient.get('/admin/stores', { params: { includeInactive: true } })),
  /** params: keyword, status (active|inactive), type (warehouse|store), sort, page, size */
  search: (params, options) => data(apiClient.get('/admin/stores/search', { params, ...options })),
  create: (payload) => data(apiClient.post('/admin/stores', payload)),
  update: (storeId, payload) => data(apiClient.put(`/admin/stores/${storeId}`, payload)),
  setStatus: (storeId, isActive) => data(apiClient.put(`/admin/stores/${storeId}/status`, { isActive })),
};

// Love Day (admin).
export const adminVoucherApi = {
  /**
   * params: keyword, isActive, discountType, isPublic, isCoupleOnly, state (running|upcoming|expired),
   * sort (code|startDate|endDate|usedCount,asc|desc), page, size -> PageResponse with issuedCount, activeCount, linkedMilestones
   */
  search: (params, options) => data(apiClient.get('/admin/vouchers', { params, ...options })),
  /** { voucher, stats: { issued, invoiceCount, totalDiscount } } */
  get: (voucherId) => data(apiClient.get(`/admin/vouchers/${voucherId}`)),
  /** Invoices that used the voucher (paged). */
  getInvoices: (voucherId, params) => data(apiClient.get(`/admin/vouchers/${voucherId}/invoices`, { params })),
  /** { total, running, expiringSoon, totalUsed } */
  getStats: () => data(apiClient.get('/admin/vouchers/stats')),
  create: (payload) => data(apiClient.post('/admin/vouchers', payload)),
  update: (voucherId, payload) => data(apiClient.put(`/admin/vouchers/${voucherId}`, payload)),
  setStatus: (voucherId, isActive) => data(apiClient.put(`/admin/vouchers/${voucherId}/status`, { isActive })),
};

export const adminMilestoneApi = {
  /** Paged: params keyword (code, name), status (active|inactive), rewardType, sort (days|code|name,asc|desc), page, size */
  list: (params, options) => data(apiClient.get('/admin/milestones', { params, ...options })),
  get: (milestoneId) => data(apiClient.get(`/admin/milestones/${milestoneId}`)),
  create: (payload) => data(apiClient.post('/admin/milestones', payload)),
  update: (milestoneId, payload) => data(apiClient.put(`/admin/milestones/${milestoneId}`, payload)),
  setStatus: (milestoneId, isActive) => data(apiClient.put(`/admin/milestones/${milestoneId}/status`, { isActive })),
  /** Couples that reached the milestone (paged): { rewardId, rewardStatus, achievedAt, claimedAt, fulfilledAt, coupleName, owner, partner } */
  couples: (milestoneId, params) => data(apiClient.get(`/admin/milestones/${milestoneId}/couples`, { params })),
  /** "Quà cần trao": claimed gifts not handed over yet. */
  gifts: () => data(apiClient.get('/admin/couple-milestone-rewards/gifts')),
  /** "Đã trao": fulfilled_at = now. */
  fulfill: (rewardId) => data(apiClient.put(`/admin/couple-milestone-rewards/${rewardId}/fulfill`)),
};

export const adminCoupleApi = {
  /** params: keyword, status (pending|active|declined|cancelled|expired|archived), page, size. Rows carry serverNow. */
  search: (params, options) => data(apiClient.get('/admin/couples', { params, ...options })),
  /** { couple, rewards, vouchers, pointLogs, serverNow } */
  get: (coupleId) => data(apiClient.get(`/admin/couples/${coupleId}`)),
};

export default { adminUploadApi, adminProductApi, adminCategoryApi, adminInvoiceApi, adminStoreApi, adminVoucherApi, adminMilestoneApi, adminCoupleApi };
