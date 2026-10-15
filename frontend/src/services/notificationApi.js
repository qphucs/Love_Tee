import { apiV2 } from './apiClient';

// Notifications of the signed-in account (any role) through API v2.
export const notificationApi = {
  /** { items, page, size, totalItems, totalPages }, newest first. */
  getMine: (page = 0, size = 10) => apiV2.get('/me/notifications', { params: { page, size } }),
  getUnreadCount: async () => (await apiV2.get('/me/notifications/unread-count', { silent: true }))?.unreadCount ?? 0,
  markAsRead: (id) => apiV2.patch(`/me/notifications/${id}`, { read: true }),
  /** { updatedCount } */
  markAllAsRead: () => apiV2.post('/me/notifications/actions/mark-all-read'),
};

export default notificationApi;
