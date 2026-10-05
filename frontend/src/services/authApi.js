import apiClient from './apiClient';

// Every function returns the `data` part of the backend ApiResponse.
export const authApi = {
  login: async (email, password) => (await apiClient.post('/auth/login', { email, password })).data,

  register: async (payload) => (await apiClient.post('/auth/register', payload)).data,

  logout: () => apiClient.post('/auth/logout'),

  getMe: async () => (await apiClient.get('/me')).data,

  updateProfile: async (payload) => (await apiClient.put('/me/profile', payload)).data,

  changePassword: (oldPassword, newPassword) => apiClient.put('/me/password', { oldPassword, newPassword }),
};

export default authApi;
