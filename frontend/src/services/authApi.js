import { apiV2 } from './apiClient';

// API v2: each function returns the resource itself (no envelope).
export const authApi = {
  /** { accessToken, refreshToken, tokenType, expiresIn, user } */
  // the sign-in / sign-up pages show the error next to the form (no toast)
  login: (email, password) => apiV2.post('/auth/login', { email, password }, { silent: true }),

  /** Google sign-in */
  loginGoogle: (payload) => apiV2.post('/auth/google', payload, { silent: true }),

  /** 201, same shape as login: the new customer is signed in. */
  register: (payload) => apiV2.post('/auth/register', payload, { silent: true }),

  /** Google OAuth sign in / sign up */
  loginGoogle: (payload) => apiV2.post('/auth/google', payload, { silent: true }),

  logout: () => apiV2.post('/auth/logout', undefined, { silent: true }),

  getMe: () => apiV2.get('/me'),

  updateProfile: (payload) => apiV2.put('/me/profile', payload),

  changePassword: (oldPassword, newPassword) => apiV2.put('/me/password', { oldPassword, newPassword }),
};

export default authApi;
