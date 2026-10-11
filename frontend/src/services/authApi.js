import { apiV2 } from './apiClient';

// API v2: each function returns the resource itself (no envelope).
export const authApi = {
  /** { accessToken, refreshToken, tokenType, expiresIn, user } */
  login: (email, password) => apiV2.post('/auth/login', { email, password }),

  /** 201, same shape as login: the new customer is signed in. */
  register: (payload) => apiV2.post('/auth/register', payload),

  logout: () => apiV2.post('/auth/logout'),

  getMe: () => apiV2.get('/me'),

  updateProfile: (payload) => apiV2.put('/me/profile', payload),

  changePassword: (oldPassword, newPassword) => apiV2.put('/me/password', { oldPassword, newPassword }),
};

export default authApi;
