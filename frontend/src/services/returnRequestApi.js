// Return requests of online orders: the customer's own, and the admin's queue.
import { apiClient } from './apiClient';

const data = async (request) => (await request).data;

const returnRequestApi = {
  /** { eligible, reason, deadline, lines, request } of one of the customer's orders */
  state: (invoiceId, options) => data(apiClient.get(`/me/invoices/${invoiceId}/return-request`, options)),
  /** body: { lines, reasonType, reason, refundMethod, refundBankAccountId }; photos: File[] */
  create: (invoiceId, body, photos = []) => {
    const form = new FormData();
    form.append('data', new Blob([JSON.stringify(body)], { type: 'application/json' }));
    photos.forEach((photo) => form.append('images', photo));
    return data(apiClient.post(`/me/invoices/${invoiceId}/return-request`, form, { silent: true }));
  },
  cancel: (requestId) => data(apiClient.delete(`/me/return-requests/${requestId}`)),

  /** channel: online | counter, blank = both */
  list: ({ status, channel, page = 0, size = 20 } = {}, options) =>
    data(apiClient.get(`/admin/return-requests?page=${page}&size=${size}${status ? `&status=${status}` : ''}${channel ? `&channel=${channel}` : ''}`, options)),
  approve: (requestId) => data(apiClient.put(`/admin/return-requests/${requestId}/approve`)),
  reject: (requestId, reason) => data(apiClient.put(`/admin/return-requests/${requestId}/reject`, { reason })),
  image: (requestId, index) =>
    apiClient.get(`/admin/return-requests/${requestId}/images/${index}`, { responseType: 'blob', silent: true }),
};

export default returnRequestApi;
