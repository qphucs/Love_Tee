import apiClient from './apiClient';

// Orders (invoices) of the signed-in customer. Errors are thrown (ApiError) so pages can show them.
export const invoiceApi = {
  createInvoice: async (payload) => (await apiClient.post('/invoices', payload)).data,

  getMyInvoices: async () => (await apiClient.get('/me/invoices')).data || [],

  getInvoice: async (invoiceId) => (await apiClient.get(`/me/invoices/${invoiceId}`)).data,

  cancelInvoice: async (invoiceId, reason) =>
    (await apiClient.put(`/me/invoices/${invoiceId}/cancel`, { reason })).data,
};

export default invoiceApi;
