import { useCallback, useEffect, useRef, useState } from 'react';
import notificationApi, { NOTIFICATIONS_CHANGED } from '../services/notificationApi';
import useAuth from './useAuth';

const POLL_INTERVAL_MS = 30000;

/**
 * Unread count polled every 30 s while signed in; polling pauses while the tab is hidden and refreshes
 * immediately when it becomes visible again. loadLatest() fetches the dropdown list on demand.
 */
export function useNotifications() {
  const { isAuthenticated } = useAuth();
  const [unreadCount, setUnreadCount] = useState(0);
  const [latest, setLatest] = useState([]);
  const [loadingLatest, setLoadingLatest] = useState(false);
  const [error, setError] = useState('');
  const timerRef = useRef(null);

  const refreshCount = useCallback(async () => {
    if (!isAuthenticated) return;
    try {
      setUnreadCount(await notificationApi.getUnreadCount());
    } catch {
      // keep the previous count; the bell must never break the page
    }
  }, [isAuthenticated]);

  useEffect(() => {
    if (!isAuthenticated) {
      setUnreadCount(0);
      setLatest([]);
      return undefined;
    }
    const start = () => {
      clearInterval(timerRef.current);
      timerRef.current = setInterval(refreshCount, POLL_INTERVAL_MS);
    };
    const handleVisibility = () => {
      if (document.hidden) {
        clearInterval(timerRef.current);
      } else {
        refreshCount();
        start();
      }
    };
    refreshCount();
    if (!document.hidden) start();
    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener(NOTIFICATIONS_CHANGED, refreshCount);
    return () => {
      clearInterval(timerRef.current);
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener(NOTIFICATIONS_CHANGED, refreshCount);
    };
  }, [isAuthenticated, refreshCount]);

  const loadLatest = useCallback(async (unreadOnly = false) => {
    setLoadingLatest(true);
    setError('');
    try {
      const page = await notificationApi.getMine(0, 10, unreadOnly);
      setLatest(page?.items || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoadingLatest(false);
    }
  }, []);

  const markAsRead = useCallback(async (notification) => {
    if (notification.isRead) return;
    await notificationApi.markAsRead(notification.notificationId);
    setLatest((items) => items.map((item) => (item.notificationId === notification.notificationId ? { ...item, isRead: true } : item)));
    setUnreadCount((count) => Math.max(0, count - 1));
  }, []);

  const markAllAsRead = useCallback(async () => {
    await notificationApi.markAllAsRead();
    setLatest((items) => items.map((item) => ({ ...item, isRead: true })));
    setUnreadCount(0);
  }, []);

  return { unreadCount, latest, loadingLatest, error, loadLatest, markAsRead, markAllAsRead, refreshCount };
}

export default useNotifications;
