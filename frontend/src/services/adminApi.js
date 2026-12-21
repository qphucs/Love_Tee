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
  /** Is this name free? excludeId: the product being edited → { available, productCode, productName, message } */
  checkName: (name, excludeId) => data(apiClient.get('/admin/products/name-check', { params: { name, excludeId }, silent: true })),
  /** One colour in several sizes, all or none: { color, sizes, priceOverride } → the new variants */
  addVariants: (productId, payload) => data(apiClient.post(`/admin/products/${productId}/variants/batch`, payload)),
  /**
   * params: keyword (name, code, SKU), categoryId (with sub-categories), status (active|inactive),
   * stock (in|low|out), allowCustomization, sort (createdAt|price|stock|name|code,asc|desc), page (zero-based), size
   */
  getProducts: (params, options) => data(apiClient.get('/admin/products', { params, ...options })),
  getStatistics: () => data(apiClient.get('/admin/products/statistics')),
  getProduct: (productId) => data(apiClient.get(`/admin/products/${productId}`)),
  createProduct: (payload) => data(apiClient.post('/admin/products', payload)),
  updateProduct: (productId, payload, options) => data(apiClient.put(`/admin/products/${productId}`, payload, options)),
  /** { code, name, skuWithStock, units, pendingInvoiceCodes, blocked } of "Ngừng kinh doanh" */
  checkDiscontinue: (productId) => data(apiClient.get(`/admin/products/${productId}/discontinue-check`)),
  /** false = ngừng kinh doanh (stock to 0 everywhere), true = kinh doanh lại (stock stays 0). Returns the full response (message). */
  updateProductStatus: (productId, isActive) => apiClient.put(`/admin/products/${productId}/status`, { isActive }),
  /** Recent sales (invoice lines) of the product. */
  getSales: (productId, params) => data(apiClient.get(`/admin/products/${productId}/sales`, { params })),

  addVariant: (productId, payload) => data(apiClient.post(`/admin/products/${productId}/variants`, payload)),
  updateVariant: (variantId, payload, options) => data(apiClient.put(`/admin/product-variants/${variantId}`, payload, options)),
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

/** Size and colour lists of "Size & màu sắc" (admin): never deleted, only turned off; a name cannot change. */
export const adminAttributeApi = {
  /** Every size { sizeId, name, displayOrder, isActive, variantCount, createdAt }. */
  getSizes: () => data(apiClient.get('/admin/product-sizes')),
  createSize: (payload) => data(apiClient.post('/admin/product-sizes', payload)), // { name, displayOrder? }
  updateSize: (sizeId, payload) => data(apiClient.put(`/admin/product-sizes/${sizeId}`, payload)), // { displayOrder }
  updateSizeStatus: (sizeId, isActive) => data(apiClient.put(`/admin/product-sizes/${sizeId}/status`, { isActive })),
  /** Every colour { colorId, name, hexCode, displayOrder, isActive, variantCount, createdAt }. */
  getColors: () => data(apiClient.get('/admin/product-colors')),
  createColor: (payload) => data(apiClient.post('/admin/product-colors', payload)), // { name, hexCode, displayOrder? }
  updateColor: (colorId, payload) => data(apiClient.put(`/admin/product-colors/${colorId}`, payload)), // { name, hexCode, displayOrder }
  updateColorStatus: (colorId, isActive) => data(apiClient.put(`/admin/product-colors/${colorId}/status`, { isActive })),
};

/** Every invoice, refunds included: the counter API v2 (refunds are checked by the backend). */
export const adminInvoiceApi = storeInvoiceApi;

/** Information of the one shop (admin): { storeName, phone, email, address, receiptFooter, updatedAt }. */
export const adminStoreSettingsApi = {
  get: () => data(apiClient.get('/admin/store-settings')),
  update: (payload) => data(apiClient.put('/admin/store-settings', payload)),
};

/**
 * Dashboard of the shop. range: 7d | 30d | 12m | custom (then dates = { from, to } as yyyy-MM-dd); channel: all | online | pos.
 */
const dashboardParams = (range, channel, dates = {}) => (
  range === 'custom' ? { range, channel, from: dates.from, to: dates.to } : { range, channel }
);

export const adminDashboardApi = {
  getOverview: (range, channel, options, dates) => data(apiClient.get('/admin/dashboard', { params: dashboardParams(range, channel, dates), ...options })),
  /** Downloads the revenue report of the period as .xlsx (the browser saves it). */
  exportExcel: async (range, channel, dates) => {
    const { blob, fileName } = await apiClient.get('/admin/dashboard/export', { params: dashboardParams(range, channel, dates), responseType: 'blob' });
    const url = window.URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', fileName || `bao-cao-doanh-thu-${range}.xlsx`);
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.URL.revokeObjectURL(url);
  },
};

// Love Day (admin).
/**
 * "Chương trình giảm giá": percentage off a set of products during a window (price before vouchers).
 * state: upcoming | running | ended | off.
 */
export const adminPromotionApi = {
  search: (params, options) => data(apiClient.get('/admin/promotions', { params, ...options })),
  /** The campaign with its products (originalPrice → salePrice). */
  get: (promotionId) => data(apiClient.get(`/admin/promotions/${promotionId}`)),
  /** Campaigns not ended yet that hold the product. */
  ofProduct: (productId) => data(apiClient.get(`/admin/promotions/by-product/${productId}`, { silent: true })),
  create: (payload) => data(apiClient.post('/admin/promotions', payload)),
  update: (promotionId, payload) => data(apiClient.put(`/admin/promotions/${promotionId}`, payload)),
  setStatus: (promotionId, isActive) => data(apiClient.put(`/admin/promotions/${promotionId}/status`, { isActive })),
  remove: (promotionId) => data(apiClient.delete(`/admin/promotions/${promotionId}`)),
};

export const adminVoucherApi = {
  /**
   * params: keyword, isActive, group (discount|shipping|gift), discountType, channel (all|online|pos), firstOrderOnly,
   * isPublic, isCoupleOnly, state (running|upcoming|expired),
   * sort (code|startDate|endDate|usedCount,asc|desc), page, size -> PageResponse with issuedCount, activeCount, linkedMilestones
   */
  search: (params, options) => data(apiClient.get('/admin/vouchers', { params, ...options })),
  /** { voucher, stats: { issued, invoiceCount, totalDiscount } } */
  get: (voucherId) => data(apiClient.get(`/admin/vouchers/${voucherId}`)),
  /** Invoices that used the voucher (paged). */
  getInvoices: (voucherId, params) => data(apiClient.get(`/admin/vouchers/${voucherId}/invoices`, { params })),
  /** { total, running, expiringSoon, totalUsed, discountCount, shippingCount, giftCount } */
  getStats: () => data(apiClient.get('/admin/vouchers/stats')),
  create: (payload) => data(apiClient.post('/admin/vouchers', payload)),
  update: (voucherId, payload) => data(apiClient.put(`/admin/vouchers/${voucherId}`, payload)),
  setStatus: (voucherId, isActive) => data(apiClient.put(`/admin/vouchers/${voucherId}/status`, { isActive })),
};

/** "Quà tặng": items of the gift vouchers (one SKU at 0 ₫, stocked with the receipts). */
export const adminGiftApi = {
  /** Paged: params keyword, status (active|inactive), page, size */
  list: (params, options) => data(apiClient.get('/admin/gifts', { params, ...options })),
  /** Gifts switched on (voucher form). */
  options: () => data(apiClient.get('/admin/gifts/options')),
  get: (productId) => data(apiClient.get(`/admin/gifts/${productId}`)),
  create: (payload) => data(apiClient.post('/admin/gifts', payload)),
  update: (productId, payload) => data(apiClient.put(`/admin/gifts/${productId}`, payload)),
  setStatus: (productId, isActive) => data(apiClient.put(`/admin/gifts/${productId}/status`, { isActive })),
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
  /** { couple, rewards, vouchers, pointLogs, serverNow, insight: { spentTogether, ordersTogether, latestOrders, ownerSizes, partnerSizes, nextMoment... } } */
  get: (coupleId) => data(apiClient.get(`/admin/couples/${coupleId}`)),
  /** Active couple: love-day counter starts at 00:00 of loveStartDate (yyyy-MM-dd). Returns the new detail. */
  changeLoveStart: (coupleId, loveStartDate) => data(apiClient.put(`/admin/couples/${coupleId}/love-start`, { loveStartDate })),
  /** "Lịch kỷ niệm": [{ coupleId, coupleName, owner, partner, loveDays, momentName, momentDays, daysLeft, momentDate, greetedAt }] */
  getUpcoming: (days) => data(apiClient.get('/admin/couples/upcoming', { params: { days } })),
  /** Greets both members for their next moment: { message, voucherId? } (once per moment). */
  greet: (coupleId, payload) => data(apiClient.post(`/admin/couples/${coupleId}/greetings`, payload)),
};

export default { adminUploadApi, adminProductApi, adminCategoryApi, adminAttributeApi, adminInvoiceApi, adminStoreSettingsApi, adminDashboardApi, adminVoucherApi, adminGiftApi, adminMilestoneApi, adminCoupleApi };
