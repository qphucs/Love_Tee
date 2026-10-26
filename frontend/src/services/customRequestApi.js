import apiClient from './apiClient';

// Custom Couple T-shirt requests. Every function returns the `data` part of the response and throws ApiError.
const data = async (request) => (await request).data;

/**
 * Builds the multipart body of POST/PUT /custom-requests:
 * part "data" (JSON) + optional files item1Image, item2Image, item1Preview, item2Preview.
 */
export function buildCustomRequestForm(payload, files = {}) {
  const form = new FormData();
  form.append('data', new Blob([JSON.stringify(payload)], { type: 'application/json' }));
  Object.entries(files).forEach(([name, file]) => {
    if (file) form.append(name, file, file.name || `${name}.png`);
  });
  return form;
}

export const customRequestApi = {
  getOptions: () => data(apiClient.get('/custom-requests/options')),
  create: (form) => data(apiClient.post('/custom-requests', form)),
  update: (id, form) => data(apiClient.put(`/custom-requests/${id}`, form)),
  cancel: (id, reason) => data(apiClient.put(`/custom-requests/${id}/cancel`, { reason })),
  /** params: status (comma separated), page, size */
  getMine: (params) => data(apiClient.get('/me/custom-requests', { params })),
  getDetail: (id) => data(apiClient.get(`/custom-requests/${id}`)),
  getHistories: (id) => data(apiClient.get(`/custom-requests/${id}/histories`)),
  /** body: receiverName, receiverPhone, receiverFullAddress, customerVoucherId */
  checkoutPreview: (id, body) => data(apiClient.post(`/custom-requests/${id}/checkout-preview`, body)),
  createInvoice: (id, body) => data(apiClient.post(`/custom-requests/${id}/invoice`, body)),
};

export const adminCustomRequestApi = {
  /** params: status, keyword, fromDate, toDate, queue (awaiting_invoice | ready_to_print), page, size */
  search: (params, options) => data(apiClient.get('/admin/custom-requests', { params, ...options })),
  getStats: () => data(apiClient.get('/admin/custom-requests/stats')),
  /** body: { status, extraFee?, staffNote? } */
  changeStatus: (id, body) => data(apiClient.put(`/admin/custom-requests/${id}/status`, body)),
  getFeeRules: () => data(apiClient.get('/admin/custom-fee-rules')),
  updateFeeRule: (ruleId, body) => data(apiClient.put(`/admin/custom-fee-rules/${ruleId}`, body)),
};

export default customRequestApi;
