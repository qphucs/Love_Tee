import { AlertTriangle, RotateCw } from 'lucide-react';

export const ErrorState = ({ title = 'Đã có lỗi xảy ra', message, onRetry }) => (
  <div className="text-center py-12 px-6 bg-white rounded-3xl border border-red-100 shadow-sm max-w-lg mx-auto">
    <div className="w-14 h-14 bg-red-50 text-red-500 rounded-2xl flex items-center justify-center mx-auto mb-4">
      <AlertTriangle className="w-7 h-7" />
    </div>
    <h3 className="text-lg font-bold text-gray-900 mb-2">{title}</h3>
    {message && <p className="text-gray-500 mb-6 text-sm">{message}</p>}
    {onRetry && (
      <button
        type="button"
        onClick={onRetry}
        className="inline-flex items-center gap-2 px-5 py-2.5 bg-gray-900 hover:bg-gray-800 text-white text-sm font-semibold rounded-xl transition-colors"
      >
        <RotateCw className="w-4 h-4" /> Thử lại
      </button>
    )}
  </div>
);

export default ErrorState;
