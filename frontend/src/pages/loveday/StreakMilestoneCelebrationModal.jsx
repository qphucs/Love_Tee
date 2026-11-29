import { useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Award, Flame, Gift, Heart, Sparkles, X } from 'lucide-react';

const STREAK_MILESTONES = [7, 30, 50, 100, 365, 500, 1000];

export function checkStreakMilestoneReached(newCount, prevCount = 0) {
  return STREAK_MILESTONES.find((m) => newCount >= m && prevCount < m) || null;
}

/**
 * Celebration Overlay / Modal triggered when streak hits milestone targets (7, 30, 100, etc.)
 */
const StreakMilestoneCelebrationModal = ({ milestoneDays, currentStreak, onClose }) => {
  useEffect(() => {
    if (!milestoneDays) return;
    const audio = typeof window !== 'undefined' ? new Audio('https://assets.mixkit.co/active_storage/sfx/2869/2869-preview.mp3') : null;
    audio?.play().catch(() => {});
  }, [milestoneDays]);

  if (!milestoneDays) return null;

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
        <motion.div
          initial={{ opacity: 0, scale: 0.8, y: 20 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.8, y: 20 }}
          transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
          className="relative w-full max-w-md bg-white rounded-3xl border border-rose-200 p-6 sm:p-8 shadow-2xl text-center overflow-hidden"
          data-testid="streak-celebration-modal"
        >
          {/* Confetti floating accents */}
          <div className="absolute -top-12 -left-12 w-36 h-36 bg-rose-200/50 rounded-full blur-2xl pointer-events-none" />
          <div className="absolute -bottom-12 -right-12 w-36 h-36 bg-purple-200/50 rounded-full blur-2xl pointer-events-none" />

          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng"
            className="absolute top-4 right-4 p-2 text-gray-400 hover:text-gray-700 rounded-xl hover:bg-gray-100 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>

          <div className="mx-auto w-20 h-20 bg-gradient-to-tr from-rose-500 to-pink-500 text-white rounded-3xl shadow-lg flex items-center justify-center mb-5 rotate-3">
            <Sparkles className="w-10 h-10 animate-pulse" />
          </div>

          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-rose-50 text-rose-700 text-xs font-bold mb-2">
            <Award className="w-3.5 h-3.5" /> Chúc mừng cột mốc tình yêu
          </span>

          <h2 className="text-2xl sm:text-3xl font-extrabold text-gray-900">
            Cột mốc {milestoneDays} ngày!
          </h2>

          <p className="text-sm text-gray-600 mt-2 leading-relaxed">
            Tuyệt vời! Hai bạn đã duy trì chuỗi giữ tim liên tiếp <strong className="text-rose-600">{currentStreak} ngày</strong>. Tình yêu của hai ngày càng bền chặt và ngọt ngào hơn mỗi ngày.
          </p>

          <div className="mt-6 p-4 rounded-2xl bg-rose-50/70 border border-rose-100 flex items-center gap-3 text-left">
            <Gift className="w-8 h-8 text-rose-600 shrink-0" />
            <div className="text-xs text-rose-900">
              <p className="font-bold">Phần thưởng vinh danh</p>
              <p className="text-rose-700 mt-0.5">+50 điểm thưởng chung đã được cộng vào ví cặp đôi!</p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="btn-primary w-full mt-6 py-3.5 text-base font-bold shadow-lg"
          >
            Tuyệt vời, tiếp tục giữ chuỗi!
          </button>
        </motion.div>
      </div>
    </AnimatePresence>
  );
};

export default StreakMilestoneCelebrationModal;
