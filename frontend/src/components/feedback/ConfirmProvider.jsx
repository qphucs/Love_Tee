import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { AlertTriangle, HelpCircle, Loader2, OctagonAlert } from 'lucide-react';
import { ConfirmContext } from './confirmContext';
import toast from './toastStore';

const FOCUSABLE = 'button:not([disabled]), textarea:not([disabled]), input:not([disabled]), [href], [tabindex]:not([tabindex="-1"])';

/** Value of the "Lý do khác" choice (never sent: the text typed in the box is). */
const OTHER = '__other__';

const TONES = {
  danger: { icon: OctagonAlert, iconBox: 'bg-red-50 text-red-600', button: 'bg-red-600 hover:bg-red-700' },
  warning: { icon: AlertTriangle, iconBox: 'bg-amber-50 text-amber-600', button: 'bg-amber-600 hover:bg-amber-700' },
  default: { icon: HelpCircle, iconBox: 'bg-primary-50 text-primary-600', button: 'bg-primary-600 hover:bg-primary-700' },
};

/**
 * The confirmation box of the app (instead of the browser's native confirm dialog). Escape or a click outside = cancel; with tone "danger" the
 * focus starts on "Huỷ" so Enter does not confirm by accident. onConfirm runs inside the box: spinner, buttons locked,
 * the box stays open with the error if it fails.
 * input: { label, required, requiredMessage, placeholder, maxLength, defaultValue } is a text box; with choices (list of
 * texts) the person ticks one of them and "Lý do khác" (otherLabel) shows the text box; chooseMessage is shown when none is ticked.
 */
const ConfirmBox = ({ request, onClose }) => {
  const { title, message, details, confirmText = 'Xác nhận', cancelText = 'Huỷ', tone = 'default', input, blocked } = request;
  const style = TONES[tone] || TONES.default;
  const Icon = style.icon;
  const titleId = useId();
  const messageId = useId();
  const boxRef = useRef(null);
  const cancelRef = useRef(null);
  const confirmRef = useRef(null);
  const inputRef = useRef(null);
  const [value, setValue] = useState(input?.defaultValue || '');
  const choices = input?.choices;
  const [choice, setChoice] = useState('');
  const [ticked, setTicked] = useState(false);
  const radioName = useId();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const busyRef = useRef(false);

  const cancel = useCallback(() => {
    if (!busyRef.current) onClose(false);
  }, [onClose]);

  const submit = async () => {
    if (busyRef.current || blocked) return;
    if (request.acknowledge && !ticked) {
      setError('Vui lòng tick ô xác nhận');
      return;
    }
    // with choices the answer is the ticked reason, or the text typed after "Lý do khác"
    const text = choices ? (choice === OTHER ? value.trim() : choice) : value.trim();
    if (input?.required && !text) {
      if (choices && !choice) {
        setError(input.chooseMessage || 'Vui lòng chọn một lý do');
      } else {
        setError(input.requiredMessage || `Vui lòng nhập ${String(input.label || 'nội dung').toLowerCase()}`);
        inputRef.current?.focus();
      }
      return;
    }
    if (request.onConfirm) {
      busyRef.current = true;
      setBusy(true);
      setError('');
      try {
        await request.onConfirm(input ? text : undefined);
      } catch (err) {
        const text = err?.message || 'Thao tác không thành công';
        setError(text);
        toast.error(text);
        return;
      } finally {
        busyRef.current = false;
        setBusy(false);
      }
    }
    onClose(input ? text : true);
  };

  useEffect(() => {
    const previous = document.activeElement;
    // danger / warning: Enter must not confirm by accident, the focus starts on the cancel button
    (input ? inputRef.current : tone !== 'default' || blocked ? cancelRef.current : confirmRef.current)?.focus();
    const handleKey = (event) => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        event.preventDefault();
        cancel();
        return;
      }
      if (event.key !== 'Tab' || !boxRef.current) return;
      const focusable = [...boxRef.current.querySelectorAll(FOCUSABLE)];
      if (!focusable.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    };
    // capture: the box is above every modal, its Escape must not also close the modal below
    document.addEventListener('keydown', handleKey, true);
    return () => {
      document.removeEventListener('keydown', handleKey, true);
      if (previous && document.contains(previous)) previous.focus?.();
    };
  }, [cancel, input, tone, blocked]);

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-gray-900/50" onClick={cancel} />
      <div ref={boxRef} role="alertdialog" aria-modal="true" aria-labelledby={titleId} aria-describedby={messageId}
        className="relative bg-white rounded-2xl shadow-xl max-w-md w-full p-6">
        <div className="flex gap-4">
          <div className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 ${style.iconBox}`}>
            <Icon className="w-5 h-5" aria-hidden="true" />
          </div>
          <div className="min-w-0 flex-1 space-y-3">
            <h2 id={titleId} className="text-lg font-semibold text-gray-900">{title}</h2>
            <div id={messageId} className="text-sm text-gray-600 space-y-3">
              {message && <p className="whitespace-pre-line">{message}</p>}
              {details?.length > 0 && (
                <ul className="list-disc pl-5 space-y-1 text-gray-700 bg-gray-50 rounded-xl py-2 pr-3">
                  {details.filter(Boolean).map((detail, index) => <li key={index}>{detail}</li>)}
                </ul>
              )}
            </div>
            {blocked && <p className="text-sm text-amber-800 bg-amber-50 border border-amber-200 rounded-xl p-3">{blocked}</p>}
            {request.acknowledge && !blocked && (
              <label className="flex items-start gap-2 text-sm text-gray-700">
                <input type="checkbox" className="mt-0.5 accent-primary-600" checked={ticked}
                  onChange={(event) => { setTicked(event.target.checked); setError(''); }} />
                {request.acknowledge}
              </label>
            )}
            {input && !blocked && choices && (
              <fieldset className="text-sm" disabled={busy}>
                <legend className="font-medium text-gray-700 mb-1.5">{input.label}{input.required && ' *'}</legend>
                <div className="space-y-1.5">
                  {[...choices.map((text) => ({ key: text, text })), { key: OTHER, text: input.otherLabel || 'Lý do khác' }].map((option, index) => (
                    <label key={option.key} className={`flex items-center gap-2.5 px-3 py-2 border cursor-pointer transition-colors ${choice === option.key
                      ? 'border-red-300 bg-red-50 text-gray-900' : 'border-gray-200 hover:bg-gray-50 text-gray-700'}`}>
                      <input ref={index === 0 ? inputRef : undefined} type="radio" name={radioName} value={option.key} checked={choice === option.key}
                        onChange={() => { setChoice(option.key); setError(''); }} className="accent-red-600" />
                      {option.text}
                    </label>
                  ))}
                </div>
                {choice === OTHER && (
                  <textarea autoFocus value={value} rows={3} maxLength={input.maxLength || 500} placeholder={input.placeholder || 'Nhập lý do của bạn'}
                    aria-label={input.otherLabel || 'Lý do khác'} onChange={(event) => { setValue(event.target.value); setError(''); }}
                    className="mt-2 w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary-200" />
                )}
              </fieldset>
            )}
            {input && !blocked && !choices && (
              <label className="block text-sm">
                <span className="font-medium text-gray-700">{input.label}{input.required && ' *'}</span>
                <textarea ref={inputRef} value={value} rows={3} maxLength={input.maxLength || 500} placeholder={input.placeholder}
                  disabled={busy} onChange={(event) => { setValue(event.target.value); setError(''); }}
                  className="mt-1 w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary-200" />
              </label>
            )}
            {error && <p role="alert" className="text-sm text-red-700 bg-red-50 border border-red-100 rounded-xl p-2">{error}</p>}
          </div>
        </div>
        <div className="flex flex-wrap justify-end gap-3 mt-6">
          <button ref={cancelRef} type="button" onClick={cancel} disabled={busy}
            className="px-4 py-2 rounded-xl border border-gray-200 text-sm text-gray-700 hover:bg-gray-50 disabled:opacity-50">
            {blocked ? 'Đóng' : cancelText}
          </button>
          {!blocked && (
            <button ref={confirmRef} type="button" onClick={submit} disabled={busy}
              className={`px-4 py-2 rounded-xl text-sm font-medium text-white flex items-center gap-2 disabled:opacity-70 ${style.button}`}>
              {busy && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
              {confirmText}
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

/** Wraps the app; useConfirm() opens the box. A new request while one is open cancels the old one. */
const ConfirmProvider = ({ children }) => {
  const [request, setRequest] = useState(null);
  const resolverRef = useRef(null);

  const confirm = useCallback((options) => new Promise((resolve) => {
    resolverRef.current?.(false);
    resolverRef.current = resolve;
    setRequest({ ...options, key: Date.now() });
  }), []);

  const close = useCallback((result) => {
    resolverRef.current?.(result);
    resolverRef.current = null;
    setRequest(null);
  }, []);

  return (
    <ConfirmContext.Provider value={confirm}>
      {children}
      {request && <ConfirmBox key={request.key} request={request} onClose={close} />}
    </ConfirmContext.Provider>
  );
};

export default ConfirmProvider;
