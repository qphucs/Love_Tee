import axios from 'axios';
import { authStorage, AUTH_EXPIRED_EVENT } from '../utils/authStorage';
import toast from '../components/feedback/toastStore';

/**
 * Resolve baseURL from environment variable VITE_API_BASE_URL
 */
const rawBaseURL = (import.meta.env.VITE_API_BASE_URL || '').trim();

export const api = axios.create({
  baseURL: rawBaseURL || 'http://localhost:8080',
  timeout: 15000,
  headers: {
    'Content-Type': 'application/json',
    Accept: 'application/json',
  },
});

/**
 * Helper to extract meaningful, user-friendly error message from backend response
 */
function extractErrorMessage(error, defaultMessage) {
  const data = error.response?.data;
  if (!data) return defaultMessage;

  if (typeof data === 'string' && data.trim()) return data.trim();
  if (data.message && typeof data.message === 'string' && data.message.trim()) return data.message.trim();
  if (data.detail && typeof data.detail === 'string' && data.detail.trim()) return data.detail.trim();

  if (Array.isArray(data.errors) && data.errors.length > 0) {
    const first = data.errors[0];
    if (typeof first === 'string' && first.trim()) return first.trim();
    if (first?.message && typeof first.message === 'string') return first.message.trim();
  }

  if (Array.isArray(data.fieldErrors) && data.fieldErrors.length > 0) {
    const first = data.fieldErrors[0];
    if (first?.message && typeof first.message === 'string') return first.message.trim();
  }

  if (data.error && typeof data.error === 'string' && data.error.trim()) return data.error.trim();

  return defaultMessage;
}

/**
 * Centralized error handler using toast notifications
 */
function handleCentralizedError(error) {
  // If caller explicitly passed { silent: true }, skip the global toast
  if (error.config?.silent) {
    return;
  }

  // Network or Connection Error (No response received)
  if (!error.response) {
    if (error.code === 'ECONNABORTED' || error.message?.includes('timeout')) {
      toast.error('Kết nối tới máy chủ quá thời gian chờ (Timeout). Vui lòng thử lại.');
    } else {
      toast.error('Không thể kết nối đến máy chủ. Vui lòng kiểm tra kết nối mạng và thử lại.');
    }
    return;
  }

  const { status } = error.response;

  switch (status) {
    case 400: {
      const msg = extractErrorMessage(
        error,
        'Yêu cầu không hợp lệ hoặc dữ liệu gửi lên bị thiếu (400). Vui lòng kiểm tra lại.'
      );
      toast.error(msg);
      break;
    }

    case 401: {
      console.warn('[API 401 Unauthorized] Phiên đăng nhập hết hạn hoặc chưa xác thực.');

      // Clear all authentication session data
      if (typeof authStorage?.clear === 'function') {
        authStorage.clear('unauthorized_401');
      } else {
        localStorage.removeItem('token');
        localStorage.removeItem('lovetee_access_token');
        localStorage.removeItem('accessToken');
        localStorage.removeItem('lovetee_user');
      }

      toast.error('Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.');

      // Notify the application auth listeners
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new Event(AUTH_EXPIRED_EVENT));

        // Redirect to /login if current path requires authentication
        const currentPath = window.location.pathname;
        if (currentPath !== '/login' && currentPath !== '/register') {
          const redirectUrl = `/login?redirect=${encodeURIComponent(currentPath + window.location.search)}`;
          window.location.href = redirectUrl;
        }
      }
      break;
    }

    case 403: {
      const msg = extractErrorMessage(
        error,
        'Bạn không có quyền thực hiện thao tác này (403).'
      );
      toast.error(msg);
      break;
    }

    case 404: {
      const msg = extractErrorMessage(
        error,
        'Không tìm thấy dữ liệu hoặc tài nguyên yêu cầu (404).'
      );
      toast.error(msg);
      break;
    }

    case 500: {
      const msg = extractErrorMessage(
        error,
        'Máy chủ đang gặp sự cố nội bộ (500). Vui lòng thử lại sau giây lát.'
      );
      toast.error(msg);
      break;
    }

    default:
      if (status >= 500) {
        toast.error(`Máy chủ phản hồi lỗi (Mã ${status}). Vui lòng thử lại sau.`);
      }
      break;
  }
}

/**
 * Request Interceptor:
 * Automatically extracts JWT token from localStorage and attaches it
 * as Authorization Bearer header on all outgoing requests.
 */
api.interceptors.request.use(
  (config) => {
    const token =
      authStorage?.getAccessToken?.() ||
      localStorage.getItem('token') ||
      localStorage.getItem('lovetee_access_token') ||
      localStorage.getItem('accessToken');

    if (token) {
      if (config.headers && typeof config.headers.set === 'function') {
        config.headers.set('Authorization', `Bearer ${token}`);
      } else {
        config.headers = config.headers || {};
        config.headers.Authorization = `Bearer ${token}`;
      }
    }

    return config;
  },
  (error) => Promise.reject(error)
);

/**
 * Response Interceptor:
 * Centralized handling for success and error status codes (400, 401, 404, 500).
 */
api.interceptors.response.use(
  (response) => response,
  (error) => {
    handleCentralizedError(error);
    return Promise.reject(error);
  }
);

export default api;
