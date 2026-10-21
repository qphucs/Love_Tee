import { useId, useState } from 'react';
import { Eye, EyeOff, Lock } from 'lucide-react';

/** Password input with "Hiện / Ẩn", label, rule hint under it and the error of the field. */
const PasswordField = ({
  label = 'Mật khẩu hiện tại',
  value,
  onChange,
  error,
  hint,
  autoComplete = 'current-password',
  autoFocus = false,
  name,
}) => {
  const id = useId();
  const [visible, setVisible] = useState(false);
  return (
    <div>
      <label htmlFor={id} className="block text-sm font-semibold text-warm-800 mb-1.5">{label}</label>
      <div className="relative">
        <Lock className="w-4 h-4 text-warm-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true" />
        <input id={id} name={name} type={visible ? 'text' : 'password'} value={value} autoComplete={autoComplete} autoFocus={autoFocus}
          onChange={(event) => onChange(event.target.value)} aria-invalid={Boolean(error)}
          aria-describedby={error ? `${id}-error` : hint ? `${id}-hint` : undefined}
          className={`w-full h-11 pl-9 pr-11 rounded-xl border bg-white text-[15px] text-warm-900 outline-none transition focus-visible:ring-2 ${
            error ? 'border-danger-400 focus-visible:ring-danger-500/20' : 'border-warm-200 focus-visible:border-primary-400 focus-visible:ring-primary-500/20'}`} />
        <button type="button" onClick={() => setVisible((current) => !current)}
          className="absolute right-1.5 top-1/2 -translate-y-1/2 p-2 rounded-lg text-warm-500 hover:text-warm-800 hover:bg-warm-100"
          aria-label={visible ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'} aria-pressed={visible}>
          {visible ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
        </button>
      </div>
      {error ? <p id={`${id}-error`} className="mt-1.5 text-xs text-danger-600">{error}</p>
        : hint && <p id={`${id}-hint`} className="mt-1.5 text-xs text-warm-500">{hint}</p>}
    </div>
  );
};

export default PasswordField;
