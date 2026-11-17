import { useEffect, useRef, useState } from 'react';
import { AlertCircle, AlertTriangle, CheckCircle2, Info, X } from 'lucide-react';
import { dismissToast, subscribeToasts } from './toastStore';

const STYLES = {
  success: { icon: CheckCircle2, box: 'border-green-200', icon_: 'text-green-600', bar: 'bg-green-500' },
  info: { icon: Info, box: 'border-blue-200', icon_: 'text-blue-600', bar: 'bg-blue-500' },
  warning: { icon: AlertTriangle, box: 'border-amber-200', icon_: 'text-amber-600', bar: 'bg-amber-500' },
  error: { icon: AlertCircle, box: 'border-red-200', icon_: 'text-red-600', bar: 'bg-red-500' },
};

/** One toast: closes itself after `duration`; the time stops while the pointer is on it (or it is touched / focused). */
const ToastItem = ({ item }) => {
  const [paused, setPaused] = useState(false);
  const remaining = useRef(item.duration);
  const startedAt = useRef(0);
  const style = STYLES[item.type] || STYLES.info;
  const Icon = style.icon;

  // a repeated message starts the time again
  useEffect(() => {
    remaining.current = item.duration;
  }, [item.version, item.duration]);

  useEffect(() => {
    if (paused) return undefined;
    startedAt.current = Date.now();
    const timer = setTimeout(() => dismissToast(item.id), remaining.current);
    return () => {
      clearTimeout(timer);
      remaining.current -= Date.now() - startedAt.current;
    };
  }, [paused, item.id, item.version]);

  return (
    <div
      role={item.type === 'error' ? 'alert' : 'status'}
      aria-live={item.type === 'error' ? 'assertive' : 'polite'}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onTouchStart={() => setPaused(true)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
      className={`toast-enter pointer-events-auto relative overflow-hidden w-full bg-white border ${style.box} rounded-xl shadow-lg`}
    >
      <div className="flex items-start gap-3 p-3 pr-2">
        <Icon className={`w-5 h-5 mt-0.5 shrink-0 ${style.icon_}`} aria-hidden="true" />
        <p className="flex-1 text-sm text-gray-800 break-words">{item.message}</p>
        <button type="button" onClick={() => dismissToast(item.id)} aria-label="Đóng thông báo"
          className="p-1 rounded-lg text-gray-400 hover:text-gray-700 hover:bg-gray-100 shrink-0">
          <X className="w-4 h-4" />
        </button>
      </div>
      <div key={item.version} className={`toast-progress absolute left-0 bottom-0 h-0.5 ${style.bar}`}
        style={{ animationDuration: `${item.duration}ms`, animationPlayState: paused ? 'paused' : 'running' }} />
    </div>
  );
};

/**
 * Shows the toasts of toastStore: top right, centred at the top on narrow screens (≤ 640px), below the header.
 * Lives outside the router, so a toast stays when the page changes.
 */
const ToastProvider = ({ children }) => {
  const [toasts, setToasts] = useState([]);
  useEffect(() => subscribeToasts(setToasts), []);

  return (
    <>
      {children}
      <div className="fixed z-[80] top-[4.5rem] inset-x-0 px-3 sm:px-0 sm:inset-x-auto sm:right-4 sm:w-96 flex flex-col gap-2 pointer-events-none items-center sm:items-stretch">
        {toasts.map((item) => <ToastItem key={item.id} item={item} />)}
      </div>
    </>
  );
};

export default ToastProvider;
