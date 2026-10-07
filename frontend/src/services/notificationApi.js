import apiClient from './apiClient';

// Notifications of the signed-in account (any role).
const data = async (request) => (await request).data;

export const notificationApi = {
  getMine: (page = 0, size = 10) => data(apiClient.get('/me/notifications', { params: { page, size } })),
  getUnreadCount: async () => (await data(apiClient.get('/me/notifications/unread-count')))?.unreadCount ?? 0,
  markAsRead: (id) => data(apiClient.put(`/me/notifications/${id}/read`)),
  markAllAsRead: () => data(apiClient.put('/me/notifications/read-all')),
};

export default notificationApi;
