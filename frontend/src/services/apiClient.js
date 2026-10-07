import { authStorage, AUTH_EXPIRED_EVENT } from '../utils/authStorage';

const BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:8080/api/v1';

/** Error thrown for every failed request. `message` is the backend message when there is one. */
export class ApiError extends Error {
  /** fieldErrors: [{ field: 'items[1].textContent', message }] for validation errors (HTTP 400). */
  constructor(message, status, errors = [], fieldErrors = []) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.errors = errors;
    this.fieldErrors = fieldErrors;
  }
}

/** Origin of the backend, e.g. http://localhost:8080, used for uploaded files (/uploads/...). */
export const API_ORIGIN = new URL(BASE_URL).origin;

/** Turns a stored path such as /uploads/custom-requests/... into a full URL; other URLs are returned as is. */
export const assetUrl = (path) => (path && path.startsWith('/') ? API_ORIGIN + path : path || null);

function buildQueryString(params) {
  if (!params) return '';
  const search = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value === undefined || value === null || value === '') return;
    if (Array.isArray(value)) {
      value.forEach((item) => search.append(key, item));
    } else {
      search.append(key, value);
    }
  });
  const queryString = search.toString();
  return queryString ? `?${queryString}` : '';
}

/**
 * options:
 *  - params: query string object
 *  - body: plain object (sent as JSON) or FormData (sent as multipart)
 *  - responseType: 'json' (default) or 'blob' (file download, returns { blob, fileName })
 */
async function request(endpoint, options = {}) {
  const { params, responseType = 'json', body, headers: extraHeaders, ...fetchOptions } = options;
  const path = endpoint.startsWith('/') ? endpoint : `/${endpoint}`;
  const url = `${BASE_URL}${path}${buildQueryString(params)}`;

  const headers = { Accept: 'application/json', ...(extraHeaders || {}) };
  const isFormData = typeof FormData !== 'undefined' && body instanceof FormData;
  let requestBody = body;
  if (body !== undefined && body !== null && !isFormData) {
    headers['Content-Type'] = 'application/json';
    requestBody = JSON.stringify(body);
  }
  // For FormData the browser sets multipart Content-Type with the boundary itself.

  const token = authStorage.getAccessToken();
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  let response;
  try {
    response = await fetch(url, { ...fetchOptions, headers, body: requestBody });
  } catch {
    throw new ApiError('Không thể kết nối tới máy chủ. Vui lòng kiểm tra kết nối và thử lại.', 0);
  }

  if (response.ok && responseType === 'blob') {
    const disposition = response.headers.get('Content-Disposition') || '';
    const match = /filename\*?=(?:UTF-8'')?"?([^";]+)"?/i.exec(disposition);
    return { blob: await response.blob(), fileName: match ? decodeURIComponent(match[1]) : null };
  }

  const data = await response.json().catch(() => null);

  if (!response.ok) {
    if (response.status === 401 && token) {
      authStorage.clear();
      window.dispatchEvent(new Event(AUTH_EXPIRED_EVENT));
    }
    const message = data?.message || data?.errors?.[0] || `Yêu cầu thất bại (mã ${response.status})`;
    throw new ApiError(message, response.status, data?.errors || [], data?.fieldErrors || []);
  }

  return data;
}

export const apiClient = {
  get: (endpoint, options) => request(endpoint, { ...options, method: 'GET' }),
  post: (endpoint, body, options) => request(endpoint, { ...options, method: 'POST', body }),
  put: (endpoint, body, options) => request(endpoint, { ...options, method: 'PUT', body }),
  patch: (endpoint, body, options) => request(endpoint, { ...options, method: 'PATCH', body }),
  delete: (endpoint, options) => request(endpoint, { ...options, method: 'DELETE' }),
};

export default apiClient;
