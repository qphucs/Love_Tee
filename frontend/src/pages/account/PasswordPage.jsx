import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Check, KeyRound, X } from 'lucide-react';
import { Button, Card } from '../../components/ui';
import PasswordField from '../../components/account/PasswordField';
import useAuth from '../../hooks/useAuth';
import useConfirm from '../../hooks/useConfirm';
import useToast from '../../hooks/useToast';
import useUnsavedChanges from '../../hooks/useUnsavedChanges';
import { myProfileApi } from '../../services/myAccountApi';

const RULES = [
  { key: 'length', label: 'Ít nhất 8 ký tự', test: (value) => value.length >= 8 },
  { key: 'letter', label: 'Có chữ cái', test: (value) => /[A-Za-z]/.test(value) },
  { key: 'digit', label: 'Có chữ số', test: (value) => /\d/.test(value) },
];

/** 0–4: length, letters and digits, mixed case, a symbol or 12+ characters. */
const strengthOf = (value) => {
  if (!value) return 0;
  let score = RULES.filter((rule) => rule.test(value)).length;
  if (/[a-z]/.test(value) && /[A-Z]/.test(value)) score += 0.5;
  if (/[^A-Za-z0-9]/.test(value) || value.length >= 12) score += 0.5;
  return Math.min(4, Math.round(score));
};
const STRENGTH = [
  { label: 'Chưa nhập', bar: 'bg-warm-200', text: 'text-warm-500' },
  { label: 'Yếu', bar: 'bg-danger-500', text: 'text-danger-600' },
  { label: 'Trung bình', bar: 'bg-amber-500', text: 'text-amber-700' },
  { label: 'Khá', bar: 'bg-emerald-500', text: 'text-emerald-700' },
  { label: 'Mạnh', bar: 'bg-emerald-600', text: 'text-emerald-700' },
];

/** /me/password — current, new (rules and strength shown while typing), repeat. Afterwards every device signs in again. */
const PasswordPage = () => {
  const { user, logout } = useAuth();
  // signed up with Google: the first password is set without an old one
  const settingFirst = user?.hasPassword === false;
  const navigate = useNavigate();
  const confirm = useConfirm();
  const toast = useToast();
  const [form, setForm] = useState({ oldPassword: '', newPassword: '', repeat: '' });
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const dirty = Boolean(form.oldPassword || form.newPassword || form.repeat);
  const { release } = useUnsavedChanges(dirty);
  const strength = strengthOf(form.newPassword);

  const set = (field) => (value) => {
    setForm((current) => ({ ...current, [field]: value }));
    setErrors((current) => ({ ...current, [field]: undefined, form: undefined }));
  };

  const submit = async (event) => {
    event.preventDefault();
    const found = {};
    if (!settingFirst && !form.oldPassword) found.oldPassword = 'Vui lòng nhập mật khẩu hiện tại';
    if (!RULES.every((rule) => rule.test(form.newPassword))) found.newPassword = 'Mật khẩu mới chưa đạt các yêu cầu bên dưới';
    else if (!settingFirst && form.newPassword === form.oldPassword) found.newPassword = 'Mật khẩu mới phải khác mật khẩu hiện tại';
    if (form.repeat !== form.newPassword) found.repeat = 'Mật khẩu nhập lại không khớp';
    setErrors(found);
    if (Object.keys(found).length) return;
    setSaving(true);
    const ok = await confirm({
      title: settingFirst ? 'Đặt mật khẩu?' : 'Đổi mật khẩu?',
      message: settingFirst
        ? 'Sau khi đặt, bạn đăng nhập được bằng email + mật khẩu hoặc bằng Google. Các thiết bị đang đăng nhập sẽ phải đăng nhập lại.'
        : 'Sau khi đổi, bạn và tất cả thiết bị đang đăng nhập sẽ phải đăng nhập lại bằng mật khẩu mới.',
      confirmText: settingFirst ? 'Đặt mật khẩu' : 'Đổi mật khẩu',
      onConfirm: async () => {
        try {
          await myProfileApi.changePassword(settingFirst ? null : form.oldPassword, form.newPassword);
        } catch (error) {
          const fields = Object.fromEntries((error.fieldErrors || []).map((item) => [item.field, item.message]));
          if (/hiện tại không đúng/i.test(error.message)) fields.oldPassword = error.message;
          setErrors(fields);
          throw error;
        }
      },
    });
    setSaving(false);
    if (!ok) return;
    release();
    toast.success(settingFirst ? 'Đã đặt mật khẩu. Vui lòng đăng nhập lại.' : 'Đã đổi mật khẩu. Vui lòng đăng nhập lại.');
    logout();
    navigate('/login?redirect=%2Fme%2Fpassword', { replace: true });
  };

  return (
    <div className="space-y-5">
      <header>
        <h2 className="text-2xl font-bold text-warm-900">{settingFirst ? 'Đặt mật khẩu' : 'Đổi mật khẩu'}</h2>
        <p className="text-sm text-warm-600 mt-1">
          {settingFirst
            ? 'Bạn đang đăng nhập bằng Google. Đặt thêm mật khẩu để đăng nhập bằng email và để xác nhận các thay đổi quan trọng (số điện thoại, email, ví).'
            : 'Dùng mật khẩu riêng cho LoveTee, không trùng với mật khẩu email hay ngân hàng.'}
        </p>
      </header>
      <Card padding="md">
        <form onSubmit={submit} noValidate className="grid grid-cols-1 lg:grid-cols-3 gap-6 lg:gap-10 items-start">
          {!settingFirst && (
            <PasswordField label="Mật khẩu hiện tại" value={form.oldPassword} onChange={set('oldPassword')} error={errors.oldPassword} />
          )}
          <div>
            <PasswordField label="Mật khẩu mới" value={form.newPassword} onChange={set('newPassword')} error={errors.newPassword}
              autoComplete="new-password" />
            <div className="mt-2 flex items-center gap-3" aria-live="polite">
              <div className="flex-1 grid grid-cols-4 gap-1">
                {[1, 2, 3, 4].map((level) => (
                  <span key={level} className={`h-1.5 rounded-full transition-colors ${strength >= level ? STRENGTH[strength].bar : 'bg-warm-200'}`} />
                ))}
              </div>
              <span className={`text-xs font-semibold w-20 text-right ${STRENGTH[strength].text}`}>{STRENGTH[strength].label}</span>
            </div>
            <ul className="mt-2 space-y-1">
              {RULES.map((rule) => {
                const passed = rule.test(form.newPassword);
                return (
                  <li key={rule.key} className={`flex items-center gap-1.5 text-xs ${passed ? 'text-emerald-700' : 'text-warm-500'}`}>
                    {passed ? <Check className="w-3.5 h-3.5" /> : <X className="w-3.5 h-3.5" />} {rule.label}
                  </li>
                );
              })}
            </ul>
          </div>
          <div className="space-y-5">
            <PasswordField label="Nhập lại mật khẩu mới" value={form.repeat} onChange={set('repeat')} error={errors.repeat}
              autoComplete="new-password" />
            <Button type="submit" icon={KeyRound} loading={saving} disabled={!dirty}>{settingFirst ? 'Đặt mật khẩu' : 'Đổi mật khẩu'}</Button>
          </div>
        </form>
      </Card>
    </div>
  );
};

export default PasswordPage;
