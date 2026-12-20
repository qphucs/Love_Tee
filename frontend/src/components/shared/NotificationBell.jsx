import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Bell, CheckCheck, Loader2 } from 'lucide-react';
import useAuth from '../../hooks/useAuth';
import useNotifications from '../../hooks/useNotifications';
import { unreadBadge } from '../../services/notificationApi';
import { NOTIFICATION_STYLE, notificationLink } from '../../utils/notificationLinks';
import { formatRelativeTime } from '../../utils/formatDate';

/** Bell with unread badge and the 10 latest notifications; used in the shop header and the admin header. */
const NotificationBell = () => {
  const { isAuthenticated, isAdmin, isStaff } = useAuth();
  const { unreadCount, latest, loadingLatest, error, loadLatest, markAsRead, markAllAsRead } = useNotifications();
  const [open, setOpen] = useState(false);
  const [unreadOnly, setUnreadOnly] = useState(false);
  const containerRef = useRef(null);
  const navigate = useNavigate();

  useEffect(() => {
    if (!open) return undefined;
    const handleClick = (event) => {
      if (containerRef.current && !containerRef.current.contains(event.target)) setOpen(false);
    };
    const handleKey = (event) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleClick);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleClick);
      document.removeEventListener('keydown', handleKey);
    };
  }, [open]);

  if (!isAuthenticated) return null;

  const toggle = () => {
    const next = !open;
    setOpen(next);
    if (next) loadLatest(unreadOnly);
  };

  const showFilter = (value) => {
    setUnreadOnly(value);
    loadLatest(value);
  };

  const openNotification = async (notification) => {
    try {
      await markAsRead(notification);
    } catch {
      // navigation still happens even if marking as read failed
    }
    setOpen(false);
    const link = notificationLink(notification, isAdmin, isStaff);
    if (link) navigate(link);
  };

  const allPath = isAdmin ? '/admin/notifications' : '/me/notifications';

  return (
    <div className="relative" ref={containerRef}>
      <button
        type="button"
        onClick={toggle}
        className="relative p-2 text-gray-600 hover:text-primary-600 transition-colors"
        aria-label={`Thông báo${unreadCount ? ` (${unreadCount} chưa đọc)` : ''}`}
        aria-haspopup="true"
        aria-expanded={open}
      >
        <Bell className="w-5 h-5" />
        {unreadCount > 0 && (
          <span className="absolute top-0.5 right-0.5 min-w-4 h-4 px-1 bg-primary-500 text-white text-[10px] font-bold rounded-full flex items-center justify-center">
            {unreadBadge(unreadCount)}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 mt-2 w-[22rem] max-w-[calc(100vw-1.5rem)] bg-white border border-gray-100 rounded-2xl shadow-xl z-50 overflow-hidden">
          <div className="flex items-center justify-between px-4 py-3 border-b border-gray-50">
            <p className="font-semibold text-gray-900 whitespace-nowrap">
              Thông báo
              {unreadCount > 0 && <span className="ml-1.5 px-1.5 py-0.5 rounded-full bg-primary-50 text-[11px] font-semibold text-primary-700">{unreadBadge(unreadCount)} mới</span>}
            </p>
            <button
              type="button"
              onClick={() => markAllAsRead().catch(() => {})}
              disabled={unreadCount === 0}
              className="text-xs font-medium text-primary-600 hover:text-primary-700 disabled:text-gray-300 flex items-center gap-1 whitespace-nowrap"
            >
              <CheckCheck className="w-3.5 h-3.5" /> Đánh dấu tất cả đã đọc
            </button>
          </div>
          <div className="flex gap-1 px-4 pt-2" role="tablist" aria-label="Lọc thông báo">
            {[[false, 'Tất cả'], [true, 'Chưa đọc']].map(([value, label]) => (
              <button key={label} type="button" role="tab" aria-selected={unreadOnly === value} onClick={() => showFilter(value)}
                className={`px-3 py-1 rounded-full text-xs font-medium ${unreadOnly === value ? 'bg-primary-600 text-white' : 'text-gray-600 hover:bg-gray-100'}`}>
                {label}
              </button>
            ))}
          </div>
          <div className="max-h-96 overflow-y-auto">
            {loadingLatest ? (
              <div className="py-8 flex justify-center text-gray-400"><Loader2 className="w-5 h-5 animate-spin" /></div>
            ) : error ? (
              <div className="py-6 text-center text-sm text-red-600">
                {error}
                <button type="button" onClick={() => loadLatest(unreadOnly)} className="block mx-auto mt-2 text-xs underline">Thử lại</button>
              </div>
            ) : latest.length === 0 ? (
              <p className="py-8 text-center text-sm text-gray-500">{unreadOnly ? 'Không còn thông báo chưa đọc.' : 'Bạn chưa có thông báo nào.'}</p>
            ) : (
              latest.map((notification, index) => {
                const style = NOTIFICATION_STYLE[notification.type] || NOTIFICATION_STYLE.system;
                const Icon = style.icon;
                return (
                  <button
                    key={notification.notificationId ?? notification.id ?? `notif-${index}`}
                    type="button"
                    onClick={() => openNotification(notification)}
                    className={`w-full text-left flex gap-3 px-4 py-3 border-b border-gray-50 hover:bg-gray-50 ${notification.isRead ? 'opacity-60' : 'bg-primary-50/60'}`}
                  >
                    <span className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${style.className}`}>
                      <Icon className="w-4 h-4" />
                    </span>
                    <span className="flex-1 min-w-0">
                      <span className={`block text-sm ${notification.isRead ? 'text-gray-700' : 'text-gray-900 font-semibold'}`}>
                        {notification.title}
                      </span>
                      {notification.content && <span className="block text-xs text-gray-500 line-clamp-2">{notification.content}</span>}
                      <span className="block text-[11px] text-gray-400 mt-0.5">{formatRelativeTime(notification.createdAt)}</span>
                    </span>
                    {!notification.isRead && <span className="w-2 h-2 mt-2 rounded-full bg-primary-500 shrink-0" aria-label="chưa đọc" />}
                  </button>
                );
              })
            )}
          </div>
          <Link to={allPath} onClick={() => setOpen(false)} className="block text-center text-sm font-medium text-primary-600 py-3 hover:bg-gray-50">
            Xem tất cả
          </Link>
        </div>
      )}
    </div>
  );
};

export default NotificationBell;
