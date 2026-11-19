import { authStorage, AUTH_EXPIRED_EVENT } from '../utils/authStorage';
import toast from '../components/feedback/toastStore';

// The LoveTee POS desktop app sets window.__LOVETEE_CONFIG__.apiBaseUrl at runtime (it forwards /api to the server
// chosen in its settings); the web build uses VITE_API_BASE_URL.
const RUNTIME_BASE_URL = typeof window !== 'undefined' ? window.__LOVETEE_CONFIG__?.apiBaseUrl : undefined;
const rawEnvBase = (import.meta.env.VITE_API_BASE_URL || '').trim();
const rawBase = RUNTIME_BASE_URL || rawEnvBase;

function resolveBaseUrls(raw) {
  if (!raw) {
    return { v1: '/api/v1', v2: '/api/v2' };
  }
  const trimmed = raw.replace(/\/+$/, '');
  if (trimmed.endsWith('/api/v1')) {
    return { v1: trimmed, v2: trimmed.replace(/\/api\/v1$/, '/api/v2') };
  }
  if (trimmed.endsWith('/api')) {
    return { v1: `${trimmed}/v1`, v2: `${trimmed}/v2` };
  }
  return { v1: `${trimmed}/api/v1`, v2: `${trimmed}/api/v2` };
}

const resolvedUrls = resolveBaseUrls(rawBase);
const BASE_URL = resolvedUrls.v1;
/** A backend exposed through an ngrok tunnel shows an interstitial page to browsers unless this header is sent. */
const IS_NGROK = /ngrok/i.test(BASE_URL);

/** API v2 (same backend): resources without the { success, message, data } envelope, errors as Problem Details. */
const rawV2 = (!RUNTIME_BASE_URL && import.meta.env.VITE_API_V2_BASE_URL ? import.meta.env.VITE_API_V2_BASE_URL.trim() : '') || '';
const V2_BASE_URL = rawV2 ? rawV2.replace(/\/+$/, '') : resolvedUrls.v2;

/** Error thrown for every failed request. `message` is the backend message when there is one. */
export class ApiError extends Error {
  /**
   * fieldErrors: [{ field: 'items[1].textContent', message }] for validation errors (HTTP 400).
   * code: stable error code of API v2 (VALIDATION_FAILED, CONFLICT, NOT_FOUND...), null for v1.
   */
  constructor(message, status, errors = [], fieldErrors = [], code = null) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.errors = errors;
    this.fieldErrors = fieldErrors;
    this.code = code;
  }

  /** The request was cancelled (AbortController): nothing to show. */
  get aborted() {
    return this.code === 'ABORTED';
  }
}

export const SESSION_EXPIRED_MESSAGE = 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.';
const FORBIDDEN_MESSAGE = 'Bạn không có quyền thực hiện thao tác này.';
export const CHECK_FIELDS_MESSAGE = 'Vui lòng kiểm tra lại các trường được đánh dấu';

/**
 * One toast for every failed request, unless the call passes { silent: true } because the page reports it itself.
 * A GET answered 4xx (not found, bad filter...) is left to the page, which shows its own empty / error state.
 */
function reportError(error, method) {
  if (error.status === 0 || error.status >= 500) toast.error(error.message);
  else if (error.status === 403) toast.error(error.message || FORBIDDEN_MESSAGE);
  else if (method === 'GET') return;
  else if (error.fieldErrors?.length) toast.error(CHECK_FIELDS_MESSAGE);
  else toast.error(error.message);
}

/** Origin of the backend, e.g. http://localhost:8080, used for uploaded files (/uploads/...). */
export const API_ORIGIN = new URL(BASE_URL).origin;

/** Turns a stored path such as /uploads/custom-samples/... into a full URL; other URLs are returned as is. */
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
 *  - silent: true = no error toast (the page shows the error itself)
 *  - signal: AbortSignal; a cancelled request throws an ApiError with `aborted` true and shows nothing
 * version 1 resolves to the envelope { success, message, data }; version 2 to the resource itself (null for 204).
 */
async function request(version, endpoint, options = {}) {
  const { params, responseType = 'json', body, headers: extraHeaders, silent = false, ...fetchOptions } = options;
  const path = endpoint.startsWith('/') ? endpoint : `/${endpoint}`;
  const url = `${version === 2 ? V2_BASE_URL : BASE_URL}${path}${buildQueryString(params)}`;

  const headers = { Accept: 'application/json', ...(IS_NGROK ? { 'ngrok-skip-browser-warning': 'true' } : {}), ...(extraHeaders || {}) };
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

  const fail = (error) => {
    if (!silent && !error.aborted) reportError(error, fetchOptions.method);
    return error;
  };

  let response;
  try {
    response = await fetch(url, { ...fetchOptions, headers, body: requestBody });
  } catch (err) {
    if (err?.name === 'AbortError') throw new ApiError('Đã huỷ yêu cầu', -1, [], [], 'ABORTED');
    throw fail(new ApiError('Không thể kết nối tới máy chủ. Vui lòng kiểm tra kết nối và thử lại.', 0));
  }

  if (response.ok && responseType === 'blob') {
    const disposition = response.headers.get('Content-Disposition') || '';
    const match = /filename\*?=(?:UTF-8'')?"?([^";]+)"?/i.exec(disposition);
    return { blob: await response.blob(), fileName: match ? decodeURIComponent(match[1]) : null };
  }

  const data = await response.json().catch((err) => {
    if (err?.name === 'AbortError') throw new ApiError('Đã huỷ yêu cầu', -1, [], [], 'ABORTED');
    return null;
  });

  if (!response.ok) {
    if (response.status === 401 && token) {
      authStorage.clear();
      window.dispatchEvent(new Event(AUTH_EXPIRED_EVENT));
      // AuthProvider shows "Phiên đăng nhập đã hết hạn" once and the guards send the user to the login page
      throw new ApiError(SESSION_EXPIRED_MESSAGE, 401);
    }
    const fallback = `Yêu cầu thất bại (mã ${response.status})`;
    if (version === 2) {
      // Problem Details: { type, title, status, detail, instance, code, errors: [{ field, message }] }
      const fieldErrors = Array.isArray(data?.errors) ? data.errors : [];
      const message = data?.detail || data?.title || fallback;
      throw fail(new ApiError(message, response.status, fieldErrors.length ? fieldErrors.map((e) => e.message) : [message],
        fieldErrors, data?.code || null));
    }
    const message = data?.message || data?.errors?.[0] || fallback;
    throw fail(new ApiError(message, response.status, data?.errors || [], data?.fieldErrors || []));
  }

  return data;
}

const clientOf = (version) => ({
  get: (endpoint, options) => request(version, endpoint, { ...options, method: 'GET' }),
  post: (endpoint, body, options) => request(version, endpoint, { ...options, method: 'POST', body }),
  put: (endpoint, body, options) => request(version, endpoint, { ...options, method: 'PUT', body }),
  patch: (endpoint, body, options) => request(version, endpoint, { ...options, method: 'PATCH', body }),
  delete: (endpoint, options) => request(version, endpoint, { ...options, method: 'DELETE' }),
});

/** API v1: every call resolves to { success, message, data }. */
export const apiClient = clientOf(1);

/** API v2: every call resolves to the resource (or a page { items, page, size, totalItems, totalPages }), null for 204. */
export const apiV2 = clientOf(2);

export default apiClient;
