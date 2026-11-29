import { useEffect, useState } from 'react';
import { Bell, Heart, X } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';

/**
 * Daily Love Streak Reminder Banner / Notification:
 * - Appears subtly when the user has not clicked the heart check-in button today.
 * - Encourages mutual check-in before the daily streak timer expires.
 * - Allows dismissing for the session or triggering a browser notification permission prompt.
 */
const LoveStreakReminderBanner = ({ streak, onHeartClick }) => {
  const [dismissed, setDismissed] = useState(false);
  const [notifGranted, setNotifGranted] = useState(
    typeof window !== 'undefined' && 'Notification' in window ? Notification.permission === 'granted' : false
  );

  useEffect(() => {
    // If not granted yet, ask or offer subscription helper
  }, []);

  if (!streak || streak.myCheckedToday || dismissed || streak.status === 'broken') {
    return null;
  }

  const requestNotificationPermission = async () => {
    if (typeof window === 'undefined' || !('Notification' in window)) return;
    try {
      const permission = await Notification.requestPermission();
      setNotifGranted(permission === 'granted');
      if (permission === 'granted') {
        new Notification('LoveTee Love Day Reminder ❤️', {
          body: 'Hãy thả tim ngay hôm nay để giữ chuỗi ngày yêu cùng người ấy nhé!',
          icon: '/favicon.ico',
        });
      }
    } catch {
      // ignored
    }
  };

  return (
    <AnimatePresence>
      <motion.aside
        initial={{ opacity: 0, y: -12, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: -12, scale: 0.98 }}
        transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
        className="mb-6 rounded-2xl bg-gradient-to-r from-rose-500 via-pink-500 to-purple-600 p-4 sm:p-5 text-white shadow-lg relative overflow-hidden"
        aria-label="Nhắc nhở giữ chuỗi ngày yêu"
        data-testid="love-streak-reminder-banner"
      >
        <div className="absolute -right-8 -bottom-8 w-32 h-32 bg-white/10 rounded-full blur-2xl pointer-events-none" />
        
        <div className="relative flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3.5 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-white/20 backdrop-blur-sm shrink-0 flex items-center justify-center text-white shadow-inner">
              <Heart className="w-5 h-5 fill-white" />
            </div>
            <div className="min-w-0">
              <p className="text-xs uppercase tracking-wider font-semibold text-rose-100">Nhắc nhở hàng ngày</p>
              <h2 className="text-base sm:text-lg font-bold leading-tight mt-0.5">
                Bạn chưa thả tim hôm nay! Đừng để gián đoạn chuỗi {streak.count} ngày bên nhau.
              </h2>
              <p className="text-xs text-rose-100/90 mt-1">
                Chỉ cần 1 giây bấm nút trái tim để hoàn thành nhiệm vụ ngày.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0 w-full sm:w-auto justify-end">
            {!notifGranted && typeof window !== 'undefined' && 'Notification' in window && (
              <button
                type="button"
                onClick={requestNotificationPermission}
                className="px-3.5 py-2 rounded-xl bg-white/20 hover:bg-white/30 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
                title="Bật thông báo trình duyệt"
              >
                <Bell className="w-3.5 h-3.5" /> Bật thông báo
              </button>
            )}
            <button
              type="button"
              onClick={onHeartClick}
              className="px-4 py-2 rounded-xl bg-white text-rose-600 font-bold text-xs shadow-md hover:bg-rose-50 inline-flex items-center gap-1.5 transition-colors"
            >
              <Heart className="w-3.5 h-3.5 fill-rose-600" /> Thả tim ngay
            </button>
            <button
              type="button"
              onClick={() => setDismissed(true)}
              aria-label="Đóng nhắc nhở"
              className="p-1.5 rounded-lg text-white/80 hover:text-white hover:bg-white/10 transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      </motion.aside>
    </AnimatePresence>
  );
};

export default LoveStreakReminderBanner;
