import apiClient from './apiClient';

// API documentation (admin only). The backend generates the OpenAPI spec from the code; the page reads it at runtime.
export const apiDocsApi = {
  /** OpenAPI 3 document (served as is, without the { success, data } envelope). */
  getSpec: () => apiClient.get('/admin/api-docs'),
};

export default apiDocsApi;
