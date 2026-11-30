import { apiV2 } from './apiClient';

// Product reviews (table reviews). Only customers who bought a product (completed invoice) can review it.
export const reviewApi = {
  /** { productId, average (null when none), count, byStar: { 5: n, ..., 1: n } } — public */
  getSummary: (productId, options) => apiV2.get(`/products/${productId}/review-summary`, { silent: true, ...options }),
  /** params: rating (1..5), page, size → page of { reviewId, rating, comment, reviewerName, bought, createdAt } — public */
  getReviews: (productId, params, options) => apiV2.get(`/products/${productId}/reviews`, { params, silent: true, ...options }),
  /** The products of one of my invoices with my review: [{ productId, productName, bought, canReview, reviewId, rating, comment, hidden }] */
  getMyInvoiceReviews: async (invoiceId) => (await apiV2.get(`/me/invoices/${invoiceId}/reviews`)) || [],
  /** Creates or changes my review of a product of a completed invoice. */
  saveReview: (invoiceId, productId, rating, comment) =>
    apiV2.put(`/me/invoices/${invoiceId}/products/${productId}/review`, { rating, comment }),

  // admin
  /** params: rating, visible (true|false), keyword, page, size */
  getAdminReviews: (params, options) => apiV2.get('/admin/reviews', { params, ...options }),
  hide: (reviewId) => apiV2.post(`/admin/reviews/${reviewId}/actions/hide`),
  show: (reviewId) => apiV2.post(`/admin/reviews/${reviewId}/actions/show`),
};

export default reviewApi;
