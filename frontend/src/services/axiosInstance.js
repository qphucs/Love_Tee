import axios from 'axios';

const rawBase = (import.meta.env.VITE_API_BASE_URL || '').trim();
let baseURL = '/api/v1';
if (rawBase) {
  const trimmed = rawBase.replace(/\/+$/, '');
  if (trimmed.endsWith('/api/v1')) {
    baseURL = trimmed;
  } else if (trimmed.endsWith('/api')) {
    baseURL = `${trimmed}/v1`;
  } else {
    baseURL = `${trimmed}/api/v1`;
  }
}

/**
 * Cấu hình Axios Instance tiêu chuẩn
 */
export const apiClient = axios.create({
  baseURL,
  timeout: 10000,
  headers: {
    'Content-Type': 'application/json',
    Accept: 'application/json',
  },
});

// Request Interceptor: Tự động gắn JWT Token
apiClient.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem('token');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

// Response Interceptor: Bắt lỗi 404 và các mã HTTP khác
apiClient.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response) {
      const { status, config } = error.response;
      const fullUrl = `${config.baseURL || ''}${config.url || ''}`;
      const method = (config.method || 'GET').toUpperCase();

      if (status === 404) {
        // Log nổi bật trong Developer Console với màu sắc rõ ràng
        console.group(
          '%c[API 404 NOT FOUND] Endpoint không tồn tại trên máy chủ!',
          'color: #ef4444; font-weight: bold; font-size: 13px;'
        );
        console.warn(`Method:  ${method}`);
        console.warn(`URL:     ${fullUrl}`);
        if (config.params && Object.keys(config.params).length > 0) {
          console.warn('Params: ', config.params);
        }
        if (config.data) {
          console.warn('Payload:', config.data);
        }
        console.warn('Backend Message:', error.response.data?.message || 'Resource Not Found');
        console.groupEnd();
      }
    } else if (error.request) {
      console.error('[API NETWORK ERROR] Không thể kết nối tới Backend server:', error.message);
    }

    return Promise.reject(error);
  }
);

export default apiClient;
