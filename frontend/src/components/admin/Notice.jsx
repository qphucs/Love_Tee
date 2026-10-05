import { CheckCircle2, AlertCircle, X } from 'lucide-react';

/** Inline success / error message for admin pages. notice: { type: 'success' | 'error', text } | null */
const Notice = ({ notice, onClose }) => {
  if (!notice) return null;
  const success = notice.type === 'success';
  return (
    <div
      role={success ? 'status' : 'alert'}
      className={`flex items-start gap-2 p-3 rounded-xl border text-sm ${success
        ? 'bg-green-50 border-green-200 text-green-700'
        : 'bg-red-50 border-red-200 text-red-700'}`}
    >
      {success ? <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0" /> : <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />}
      <span className="flex-1">{notice.text}</span>
      {onClose && (
        <button type="button" onClick={onClose} className="opacity-60 hover:opacity-100" aria-label="Đóng thông báo">
          <X className="w-4 h-4" />
        </button>
      )}
    </div>
  );
};

export default Notice;
