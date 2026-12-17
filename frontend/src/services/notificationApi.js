import { apiV2 } from './apiClient';

/** Fired after something was marked read, so every bell refreshes its count without a reload. */
export const NOTIFICATIONS_CHANGED = 'lovetee:notifications-changed';
const changed = (result) => {
  window.dispatchEvent(new Event(NOTIFICATIONS_CHANGED));
  return result;
};

// Notifications of the signed-in account (any role) through API v2.
export const notificationApi = {
  /** { items, page, size, totalItems, totalPages }, newest first; unreadOnly = filter "Chưa đọc". */
  getMine: (page = 0, size = 10, unreadOnly = false) =>
    apiV2.get('/me/notifications', { params: { page, size, ...(unreadOnly ? { unread: true } : {}) } }),
  getUnreadCount: async () => (await apiV2.get('/me/notifications/unread-count', { silent: true }))?.unreadCount ?? 0,
  markAsRead: (id) => apiV2.patch(`/me/notifications/${id}`, { read: true }).then(changed),
  /** { updatedCount } */
  markAllAsRead: () => apiV2.post('/me/notifications/actions/mark-all-read').then(changed),
};

/** Badge text of an unread count: nothing at 0, "99+" above 99. */
export const unreadBadge = (count) => (count > 99 ? '99+' : count > 0 ? String(count) : '');

export default notificationApi;
