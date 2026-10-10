import { Loader2 } from 'lucide-react';

/**
 * Simple confirmation modal used before hiding/showing records. blocked: a reason why the action cannot be done
 * (shown instead of the confirm button, nothing is sent to the server).
 */
const ConfirmDialog = ({ open, title, message, confirmText = 'Xác nhận', danger = false, loading = false, blocked = null, onConfirm, onCancel }) => {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-gray-900/50" onClick={loading ? undefined : onCancel} />
      <div role="dialog" aria-modal="true" className="relative bg-white rounded-2xl shadow-xl max-w-md w-full p-6">
        <h3 className="text-lg font-semibold text-gray-900 mb-2">{title}</h3>
        <p className="text-sm text-gray-600 mb-6">{message}</p>
        {blocked && <p className="text-sm text-amber-800 bg-amber-50 border border-amber-200 rounded-xl p-3 -mt-3 mb-6">{blocked}</p>}
        <div className="flex justify-end gap-3">
          <button
            type="button"
            onClick={onCancel}
            disabled={loading}
            className="px-4 py-2 rounded-xl border border-gray-200 text-sm text-gray-600 hover:bg-gray-50 disabled:opacity-50"
          >
            {blocked ? 'Đóng' : 'Hủy'}
          </button>
          {!blocked && <button
            type="button"
            onClick={onConfirm}
            disabled={loading}
            className={`px-4 py-2 rounded-xl text-sm font-medium text-white flex items-center gap-2 disabled:opacity-60 ${danger
              ? 'bg-red-600 hover:bg-red-700'
              : 'bg-primary-600 hover:bg-primary-700'}`}
          >
            {loading && <Loader2 className="w-4 h-4 animate-spin" />}
            {confirmText}
          </button>}
        </div>
      </div>
    </div>
  );
};

export default ConfirmDialog;
