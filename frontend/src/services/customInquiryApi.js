import apiClient from './apiClient';

// Custom T-shirt inquiries ("Gửi ý tưởng áo custom"). Every function returns the `data` part and throws ApiError.
const data = async (request) => (await request).data;

/** Multipart body of POST /custom-inquiries: part "data" (JSON) + one part "images" per reference image. */
export function buildInquiryForm(payload, images = []) {
  const form = new FormData();
  form.append('data', new Blob([JSON.stringify(payload)], { type: 'application/json' }));
  images.forEach((file) => form.append('images', file, file.name || 'anh.jpg'));
  return form;
}

export const customInquiryApi = {
  /** Public: { maxImages, maxImageMb, maxPendingPerCustomer, hotline, samples } */
  getOptions: () => data(apiClient.get('/custom-inquiries/options')),
  create: (form) => data(apiClient.post('/custom-inquiries', form, { silent: true })),
  getMine: (params, options) => data(apiClient.get('/me/custom-inquiries', { params, ...options })),
  getMyDetail: (id) => data(apiClient.get(`/me/custom-inquiries/${id}`, { silent: true })),
  /** Private image: fetched with the login token, shown through an object URL. */
  getMyImage: (id, imageId) => apiClient.get(`/me/custom-inquiries/${id}/images/${imageId}`, { responseType: 'blob', silent: true }),
};

export const adminCustomInquiryApi = {
  /** params: tab (pending | processed), status (accepted | cancelled), keyword, page, size */
  search: (params, options) => data(apiClient.get('/admin/custom-inquiries', { params, ...options })),
  getStats: () => data(apiClient.get('/admin/custom-inquiries/stats', { silent: true })),
  getDetail: (id) => data(apiClient.get(`/admin/custom-inquiries/${id}`, { silent: true })),
  getImage: (id, imageId) => apiClient.get(`/admin/custom-inquiries/${id}/images/${imageId}`, { responseType: 'blob', silent: true }),
  accept: (id) => data(apiClient.put(`/admin/custom-inquiries/${id}/accept`)),
  cancel: (id, reason) => data(apiClient.put(`/admin/custom-inquiries/${id}/cancel`, { reason })),
  getSamples: () => data(apiClient.get('/admin/custom-samples')),
  /** body: { title, imageUrl, displayOrder, isActive } */
  createSample: (body) => data(apiClient.post('/admin/custom-samples', body)),
  updateSample: (id, body) => data(apiClient.put(`/admin/custom-samples/${id}`, body)),
};

export default customInquiryApi;
