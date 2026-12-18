import { apiV2 } from './apiClient';

// Product reviews (table reviews). Only customers who bought a product (completed invoice) can review it.
export const reviewApi = {
  /** { productId, average (null when none), count, byStar: { 5: n, ..., 1: n }, withImages } — public */
  getSummary: (productId, options) => apiV2.get(`/products/${productId}/review-summary`, { silent: true, ...options }),
  /** params: rating (1..5), withImages, page, size → page of { reviewId, rating, comment, reviewerName, bought, createdAt, edited, images } — public */
  getReviews: (productId, params, options) => apiV2.get(`/products/${productId}/reviews`, { params, silent: true, ...options }),
  /**
   * The products of one of my invoices with my review: [{ productId, productName, bought, canReview, blockedReason,
   * reviewId, rating, comment, hidden, createdAt, updatedAt, editableUntil, images: [{ imageId, url, hidden }] }]
   */
  getMyInvoiceReviews: async (invoiceId) => (await apiV2.get(`/me/invoices/${invoiceId}/reviews`)) || [],
  /**
   * Creates or changes my review of a product of a completed invoice. files = new images (File[]),
   * removeImageIds = images sent before that I take off. At most 5 images attached in all.
   */
  saveReview: (invoiceId, productId, { rating, comment, files = [], removeImageIds = [] }) => {
    const form = new FormData();
    form.append('data', new Blob([JSON.stringify({ rating, comment, removeImageIds })], { type: 'application/json' }));
    files.forEach((file) => form.append('images', file, file.name || 'anh.jpg'));
    return apiV2.put(`/me/invoices/${invoiceId}/products/${productId}/review`, form);
  },

  // admin
  /** params: rating, visible (true|false), withImages, keyword, page, size */
  getAdminReviews: (params, options) => apiV2.get('/admin/reviews', { params, ...options }),
  hide: (reviewId) => apiV2.post(`/admin/reviews/${reviewId}/actions/hide`),
  show: (reviewId) => apiV2.post(`/admin/reviews/${reviewId}/actions/show`),
  hideImage: (imageId) => apiV2.post(`/admin/reviews/images/${imageId}/actions/hide`),
  showImage: (imageId) => apiV2.post(`/admin/reviews/images/${imageId}/actions/show`),
};

export default reviewApi;
