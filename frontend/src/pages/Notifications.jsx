import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Bell, CheckCheck, ChevronLeft, ChevronRight } from 'lucide-react';
import notificationApi from '../services/notificationApi';
import useAuth from '../hooks/useAuth';
import Loading from '../components/shared/Loading';
import ErrorState from '../components/shared/ErrorState';
import EmptyState from '../components/shared/EmptyState';
import { NOTIFICATION_STYLE, notificationLink } from '../utils/notificationLinks';
import { formatDateTime } from '../utils/formatDate';

const PAGE_SIZE = 15;

/** /me/notifications and /admin/notifications: every notification of the signed-in account, paged. */
const Notifications = () => {
  const { isAdminArea } = useAuth();
  const navigate = useNavigate();
  const [page, setPage] = useState(0);
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      setResult(await notificationApi.getMine(page, PAGE_SIZE));
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [page]);

  useEffect(() => {
    load();
  }, [load]);

  const open = async (notification) => {
    if (!notification.isRead) {
      await notificationApi.markAsRead(notification.notificationId).catch(() => {});
    }
    const link = notificationLink(notification, isAdminArea);
    if (link) navigate(link);
    else load();
  };

  const markAll = async () => {
    await notificationApi.markAllAsRead().catch(() => {});
    load();
  };

  const items = result?.items || [];

  return (
    <div className={isAdminArea ? 'space-y-6' : 'max-w-3xl mx-auto px-4 sm:px-6 py-10 space-y-6'}>
      <div className="flex items-center justify-between gap-4">
        <h1 className={isAdminArea ? 'text-xl font-bold text-gray-900' : 'text-3xl font-bold text-gray-900'}>Thông báo</h1>
        <button type="button" onClick={markAll} className="inline-flex items-center gap-1.5 text-sm font-medium text-primary-600 hover:text-primary-700">
          <CheckCheck className="w-4 h-4" /> Đánh dấu tất cả đã đọc
        </button>
      </div>

      {loading ? (
        <Loading text="Đang tải thông báo..." />
      ) : error ? (
        <ErrorState title="Không tải được thông báo" message={error} onRetry={load} />
      ) : items.length === 0 ? (
        <EmptyState icon={Bell} title="Chưa có thông báo" description="Các cập nhật về yêu cầu custom và đơn hàng sẽ xuất hiện tại đây." actionLink={null} />
      ) : (
        <ul className="bg-white rounded-2xl border border-gray-100 divide-y divide-gray-50 overflow-hidden">
          {items.map((notification) => {
            const style = NOTIFICATION_STYLE[notification.type] || NOTIFICATION_STYLE.system;
            const Icon = style.icon;
            return (
              <li key={notification.notificationId}>
                <button type="button" onClick={() => open(notification)}
                  className={`w-full text-left flex gap-3 px-5 py-4 hover:bg-gray-50 ${notification.isRead ? '' : 'bg-primary-50/40'}`}>
                  <span className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${style.className}`}><Icon className="w-5 h-5" /></span>
                  <span className="flex-1 min-w-0">
                    <span className={`block text-sm ${notification.isRead ? 'text-gray-700' : 'font-semibold text-gray-900'}`}>{notification.title}</span>
                    {notification.content && <span className="block text-sm text-gray-500">{notification.content}</span>}
                    <span className="block text-xs text-gray-400 mt-1">{formatDateTime(notification.createdAt)}</span>
                  </span>
                  {!notification.isRead && <span className="w-2 h-2 mt-2 rounded-full bg-primary-500 shrink-0" aria-label="chưa đọc" />}
                </button>
              </li>
            );
          })}
        </ul>
      )}

      {!loading && !error && result?.totalPages > 1 && (
        <div className="flex justify-center items-center gap-3">
          <button type="button" disabled={page === 0} onClick={() => setPage(page - 1)} className="p-2 rounded-xl border border-gray-200 bg-white disabled:opacity-40" aria-label="Trang trước"><ChevronLeft className="w-4 h-4" /></button>
          <span className="text-sm text-gray-600">Trang {page + 1}/{result.totalPages}</span>
          <button type="button" disabled={page >= result.totalPages - 1} onClick={() => setPage(page + 1)} className="p-2 rounded-xl border border-gray-200 bg-white disabled:opacity-40" aria-label="Trang sau"><ChevronRight className="w-4 h-4" /></button>
        </div>
      )}
    </div>
  );
};

export default Notifications;
