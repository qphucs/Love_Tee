import { useEffect, useState } from 'react';
import { ShieldCheck } from 'lucide-react';
import { Button, Modal } from '../ui';
import PasswordField from './PasswordField';

/**
 * Change of a sensitive value (email, phone, ID LoveTee, bank account...): the new value (optional) and the current
 * password typed again. onSubmit({ value, password }) runs the request; a rejected promise with fieldErrors is shown on
 * the fields, any other error above the form.
 *  field: { label, type, inputMode, placeholder, hint, maxLength, normalize } or null when only the password is asked.
 */
const SensitiveChangeModal = ({ open, title, description, field = null, submitText = 'Xác nhận', onClose, onSubmit }) => {
  const [value, setValue] = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (open) {
      setValue('');
      setPassword('');
      setErrors({});
    }
  }, [open]);

  const submit = async (event) => {
    event.preventDefault();
    const found = {};
    if (field && !value.trim()) found.value = `Vui lòng nhập ${field.label.toLowerCase()}`;
    if (!password) found.password = 'Vui lòng nhập mật khẩu hiện tại';
    setErrors(found);
    if (Object.keys(found).length) return;
    setBusy(true);
    try {
      await onSubmit({ value: value.trim(), password });
    } catch (error) {
      const fields = Object.fromEntries((error.fieldErrors || []).map((item) => [item.field, item.message]));
      setErrors({
        password: fields.currentPassword,
        value: field ? fields[field.name] : undefined,
        form: !fields.currentPassword && !(field && fields[field.name]) ? error.message : undefined,
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal open={open} size="sm" title={title} description={description} onClose={onClose} closeDisabled={busy}
      footer={(
        <>
          <Button variant="outline" onClick={onClose} disabled={busy}>Huỷ</Button>
          <Button type="submit" form="sensitive-change" loading={busy} icon={ShieldCheck}>{submitText}</Button>
        </>
      )}>
      <form id="sensitive-change" onSubmit={submit} className="space-y-4" noValidate>
        {errors.form && <p className="text-sm text-danger-700 bg-danger-50 rounded-xl px-3 py-2" role="alert">{errors.form}</p>}
        {field && (
          <div>
            <label htmlFor="sensitive-value" className="block text-sm font-semibold text-warm-800 mb-1.5">{field.label}</label>
            <input id="sensitive-value" type={field.type || 'text'} inputMode={field.inputMode} value={value} autoFocus
              maxLength={field.maxLength} placeholder={field.placeholder}
              onChange={(event) => { setValue(field.normalize ? field.normalize(event.target.value) : event.target.value); setErrors((current) => ({ ...current, value: undefined, form: undefined })); }}
              aria-invalid={Boolean(errors.value)}
              className={`w-full h-11 px-3.5 rounded-xl border bg-white text-[15px] text-warm-900 outline-none focus-visible:ring-2 ${
                errors.value ? 'border-danger-400 focus-visible:ring-danger-500/20' : 'border-warm-200 focus-visible:border-primary-400 focus-visible:ring-primary-500/20'}`} />
            {errors.value ? <p className="mt-1.5 text-xs text-danger-600">{errors.value}</p>
              : field.hint && <p className="mt-1.5 text-xs text-warm-500">{field.hint}</p>}
          </div>
        )}
        <PasswordField value={password} onChange={(next) => { setPassword(next); setErrors((current) => ({ ...current, password: undefined, form: undefined })); }}
          error={errors.password} autoFocus={!field} hint="Vì lý do bảo mật, hãy nhập lại mật khẩu đăng nhập." />
      </form>
    </Modal>
  );
};

export default SensitiveChangeModal;
