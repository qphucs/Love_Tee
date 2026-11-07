// One store of toast messages for the whole app. React code uses useToast(); code outside React (apiClient) imports
// `toast` directly. <ToastProvider> shows what is in the store.

const DURATIONS = { success: 5000, info: 5000, warning: 8000, error: 8000 };
const MAX_VISIBLE = 3;

let toasts = [];
let nextId = 1;
const listeners = new Set();

const emit = () => listeners.forEach((listener) => listener(toasts));

/** Subscribes to the list of toasts; returns the unsubscribe function. */
export const subscribeToasts = (listener) => {
  listeners.add(listener);
  listener(toasts);
  return () => listeners.delete(listener);
};

export const dismissToast = (id) => {
  toasts = toasts.filter((item) => item.id !== id);
  emit();
};

const show = (type, message, options = {}) => {
  const text = String(message ?? '').trim();
  if (!text) return null;
  // the same message already on screen (StrictMode double effects, a button clicked twice, the page and apiClient
  // both reporting one error): show it once and start its timer again
  const same = toasts.find((item) => item.type === type && item.message === text);
  if (same) {
    toasts = toasts.map((item) => (item.id === same.id ? { ...item, version: item.version + 1 } : item));
    emit();
    return same.id;
  }
  const item = { id: nextId++, type, message: text, duration: options.duration ?? DURATIONS[type], version: 0 };
  toasts = [...toasts, item].slice(-MAX_VISIBLE);
  emit();
  return item.id;
};

export const toast = {
  success: (message, options) => show('success', message, options),
  error: (message, options) => show('error', message, options),
  warning: (message, options) => show('warning', message, options),
  info: (message, options) => show('info', message, options),
  dismiss: dismissToast,
};

export default toast;
