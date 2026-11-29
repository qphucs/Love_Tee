import { useCallback, useEffect, useRef, useState } from 'react';
import { Camera, Mail, Phone, Save, Sparkles, Trash2, Undo2, Video } from 'lucide-react';
import { Button, Card, Skeleton } from '../../components/ui';
import ErrorState from '../../components/shared/ErrorState';
import AvatarCropper from '../../components/account/AvatarCropper';
import CameraCaptureModal from '../../components/account/CameraCaptureModal';
import AvatarGalleryModal from '../../components/account/AvatarGalleryModal';
import LoveIdCard from '../../components/account/LoveIdCard';
import SensitiveChangeModal from '../../components/account/SensitiveChangeModal';
import useAuth from '../../hooks/useAuth';
import useConfirm from '../../hooks/useConfirm';
import useToast from '../../hooks/useToast';
import useUnsavedChanges from '../../hooks/useUnsavedChanges';
import { myProfileApi } from '../../services/myAccountApi';
import { CHECK_FIELDS_MESSAGE } from '../../services/apiClient';
import { ProfileAvatar } from './MyAccountLayout';

const GENDERS = [
  { value: 'female', label: 'Nữ' },
  { value: 'male', label: 'Nam' },
  { value: 'other', label: 'Khác' },
];
const MIN_AGE = 13;
const MAX_AGE = 100;
const AVATAR_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

const todayIso = () => new Date().toISOString().slice(0, 10);
const shiftYears = (years) => {
  const date = new Date();
  date.setFullYear(date.getFullYear() - years);
  return date.toISOString().slice(0, 10);
};
const toForm = (profile) => ({ fullName: profile.fullName || '', gender: profile.gender || '', dob: profile.dob || '' });

/** A masked value (email, phone) with its "Thay đổi" button; an empty value invites to add it. */
const SensitiveRow = ({ icon: Icon, label, value, emptyText, actionText, onChange }) => (
  <div className="flex items-center gap-3 py-3 border-b border-warm-100 last:border-0">
    <span className="w-9 h-9 rounded-xl bg-warm-50 text-warm-500 flex items-center justify-center shrink-0"><Icon className="w-4 h-4" /></span>
    <div className="flex-1 min-w-0">
      <p className="text-xs font-semibold text-warm-500">{label}</p>
      {value ? <p className="text-[15px] font-medium text-warm-900 truncate">{value}</p>
        : <p className="text-sm text-primary-700">{emptyText}</p>}
    </div>
    <Button size="sm" variant="outline" onClick={onChange}>{value ? 'Thay đổi' : actionText}</Button>
  </div>
);

/**
 * /me/profile — name, gender, date of birth (Save only when something changed; leaving with changes asks first),
 * profile picture (square crop), email and phone shown masked (changed in a modal with the password), ID LoveTee.
 */
const ProfilePage = () => {
  const { refreshUser } = useAuth();
  const confirm = useConfirm();
  const toast = useToast();
  const [profile, setProfile] = useState(null);
  const [form, setForm] = useState({ fullName: '', gender: '', dob: '' });
  const [errors, setErrors] = useState({});
  const [loadError, setLoadError] = useState(null);
  const [saving, setSaving] = useState(false);
  const [changing, setChanging] = useState(null); // 'email' | 'phone'
  const [cropSource, setCropSource] = useState(null);
  const [cameraOpen, setCameraOpen] = useState(false);
  const [galleryOpen, setGalleryOpen] = useState(false);
  const [uploading, setUploading] = useState(false);
  const fileInput = useRef(null);
  const dirty = Boolean(profile) && JSON.stringify(form) !== JSON.stringify(toForm(profile));
  const { release } = useUnsavedChanges(dirty);

  const load = useCallback(() => {
    setLoadError(null);
    myProfileApi.get().then((data) => { setProfile(data); setForm(toForm(data)); }).catch(setLoadError);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const applyProfile = (data) => {
    setProfile(data);
    refreshUser().catch(() => {});
  };

  const set = (field, value) => {
    setForm((current) => ({ ...current, [field]: value }));
    setErrors((current) => ({ ...current, [field]: undefined, form: undefined }));
  };

  const validate = () => {
    const found = {};
    const name = form.fullName.trim();
    if (name.length < 2 || name.length > 100) found.fullName = 'Họ tên từ 2 đến 100 ký tự';
    if (form.dob) {
      if (form.dob > todayIso()) found.dob = 'Ngày sinh không được ở tương lai';
      else if (form.dob > shiftYears(MIN_AGE) || form.dob < shiftYears(MAX_AGE)) found.dob = `Tuổi phải từ ${MIN_AGE} đến ${MAX_AGE}`;
    }
    setErrors(found);
    if (Object.keys(found).length) toast.error(CHECK_FIELDS_MESSAGE);
    return Object.keys(found).length === 0;
  };

  const save = async (event) => {
    event.preventDefault();
    if (!validate()) return;
    setSaving(true);
    const ok = await confirm({
      title: 'Lưu thay đổi hồ sơ?',
      message: 'Tên mới hiện ở đơn hàng mới, thẻ couple và lời mời ghép đôi.',
      confirmText: 'Lưu hồ sơ',
      onConfirm: async () => {
        try {
          await myProfileApi.update({ fullName: form.fullName.trim(), gender: form.gender || null, dob: form.dob || null });
        } catch (error) {
          const fields = Object.fromEntries((error.fieldErrors || []).map((item) => [item.field, item.message]));
          if (Object.keys(fields).length) setErrors(fields);
          throw error;
        }
      },
    });
    setSaving(false);
    if (!ok) return;
    release();
    const fresh = await myProfileApi.get();
    applyProfile(fresh);
    setForm(toForm(fresh));
    toast.success('Đã lưu hồ sơ');
  };

  const pickFile = (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (!AVATAR_TYPES.includes(file.type)) {
      toast.error('Chỉ nhận ảnh JPG, PNG hoặc WEBP');
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      toast.error('Ảnh quá lớn, hãy chọn ảnh dưới 10MB (ảnh sau khi cắt sẽ nhỏ hơn 2MB)');
      return;
    }
    const probe = new Image();
    const url = URL.createObjectURL(file);
    probe.onload = () => {
      URL.revokeObjectURL(url);
      if (probe.width < 200 || probe.height < 200) toast.error(`Ảnh quá nhỏ (${probe.width}x${probe.height}), cần tối thiểu 200x200 px`);
      else setCropSource(file);
    };
    probe.onerror = () => { URL.revokeObjectURL(url); toast.error('Không đọc được ảnh, file có thể bị hỏng'); };
    probe.src = url;
  };

  const uploadCropped = async (file) => {
    setUploading(true);
    try {
      applyProfile(await myProfileApi.uploadAvatar(file));
      setCropSource(null);
      toast.success('Đã cập nhật ảnh đại diện');
    } finally {
      setUploading(false);
    }
  };

  const removeAvatar = () => confirm({
    title: 'Gỡ ảnh đại diện?',
    message: 'Ảnh đại diện sẽ trở về chữ cái đầu của tên bạn.',
    confirmText: 'Gỡ ảnh',
    tone: 'danger',
    onConfirm: async () => {
      applyProfile(await myProfileApi.removeAvatar());
      toast.success('Đã gỡ ảnh đại diện');
    },
  });

  const changeSensitive = async ({ value, password }) => {
    const updated = changing === 'email'
      ? await myProfileApi.changeEmail(value, password)
      : await myProfileApi.changePhone(value, password);
    toast.success(changing === 'email' ? 'Đã đổi email. Lần sau hãy đăng nhập bằng email mới.' : 'Đã đổi số điện thoại');
    setChanging(null);
    applyProfile(updated);
  };

  if (loadError) return <ErrorState title="Không tải được hồ sơ" message={loadError.message} onRetry={load} />;
  if (!profile) {
    return (
      <Card padding="md" className="space-y-4">
        <Skeleton height="28px" width="160px" />
        <Skeleton height="44px" /><Skeleton height="44px" /><Skeleton height="44px" />
      </Card>
    );
  }

  return (
    <div className="space-y-5">
      <header>
        <h2 className="text-2xl font-bold text-warm-900">Hồ sơ</h2>
        <p className="text-sm text-warm-600 mt-1">Thông tin này giúp shop giao hàng đúng và giúp người ấy nhận ra bạn khi ghép đôi.</p>
      </header>

      <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] gap-5 items-start">
      <Card padding="md">
        <form onSubmit={save} noValidate className="grid grid-cols-1 md:grid-cols-[minmax(0,1fr)_220px] gap-8">
          <div className="space-y-5 order-2 md:order-1">
            {errors.form && <p className="text-sm text-danger-700 bg-danger-50 rounded-xl px-3 py-2">{errors.form}</p>}
            <div>
              <label htmlFor="fullName" className="block text-sm font-semibold text-warm-800 mb-1.5">Họ và tên</label>
              <input id="fullName" value={form.fullName} maxLength={100} onChange={(event) => set('fullName', event.target.value)}
                aria-invalid={Boolean(errors.fullName)} autoComplete="name"
                className={`w-full h-11 px-3.5 rounded-xl border text-[15px] text-warm-900 outline-none focus-visible:ring-2 ${
                  errors.fullName ? 'border-danger-400 focus-visible:ring-danger-500/20' : 'border-warm-200 focus-visible:border-primary-400 focus-visible:ring-primary-500/20'}`} />
              {errors.fullName ? <p className="mt-1.5 text-xs text-danger-600">{errors.fullName}</p>
                : <p className="mt-1.5 text-xs text-warm-500">Từ 2 đến 100 ký tự, dùng tên thật để shop giao hàng thuận tiện.</p>}
            </div>

            <fieldset>
              <legend className="block text-sm font-semibold text-warm-800 mb-1.5">Giới tính</legend>
              <div className="flex flex-wrap gap-2">
                {GENDERS.map((gender) => (
                  <label key={gender.value} className={`cursor-pointer px-4 h-10 inline-flex items-center rounded-xl border text-sm font-medium transition ${
                    form.gender === gender.value ? 'border-primary-400 bg-primary-50 text-primary-700' : 'border-warm-200 text-warm-700 hover:border-warm-300'}`}>
                    <input type="radio" name="gender" value={gender.value} checked={form.gender === gender.value}
                      onChange={() => set('gender', gender.value)} className="sr-only" />
                    {gender.label}
                  </label>
                ))}
              </div>
            </fieldset>

            <div>
              <label htmlFor="dob" className="block text-sm font-semibold text-warm-800 mb-1.5">Ngày sinh</label>
              <input id="dob" type="date" value={form.dob} min={shiftYears(MAX_AGE)} max={shiftYears(MIN_AGE)}
                onChange={(event) => set('dob', event.target.value)} aria-invalid={Boolean(errors.dob)}
                className={`w-full sm:w-60 h-11 px-3.5 rounded-xl border text-[15px] text-warm-900 outline-none focus-visible:ring-2 ${
                  errors.dob ? 'border-danger-400 focus-visible:ring-danger-500/20' : 'border-warm-200 focus-visible:border-primary-400 focus-visible:ring-primary-500/20'}`} />
              {errors.dob ? <p className="mt-1.5 text-xs text-danger-600">{errors.dob}</p>
                : <p className="mt-1.5 text-xs text-warm-500">{`${form.dob ? 'Từ' : 'Không bắt buộc · từ'} ${MIN_AGE} đến ${MAX_AGE} tuổi.`}</p>}
            </div>

            <div className="pt-1">
              <SensitiveRow icon={Mail} label="Email (đăng nhập)" value={profile.emailMasked} actionText="Thêm email"
                emptyText="Chưa có email" onChange={() => setChanging('email')} />
              <SensitiveRow icon={Phone} label="Số điện thoại" value={profile.phoneMasked} actionText="Thêm số"
                emptyText="Thêm số điện thoại để shop gọi xác nhận khi giao hàng" onChange={() => setChanging('phone')} />
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <Button type="submit" icon={Save} loading={saving} disabled={!dirty}>Lưu thay đổi</Button>
              {dirty && (
                <Button variant="ghost" icon={Undo2} onClick={() => { setForm(toForm(profile)); setErrors({}); }}>Hoàn tác</Button>
              )}
              {!dirty && <span className="text-xs text-warm-500">Chưa có thay đổi</span>}
            </div>
          </div>

          <div className="order-1 md:order-2 flex flex-col items-center text-center gap-3">
            <div className="relative">
              <ProfileAvatar name={profile.fullName} url={profile.avatarUrl} size={120} className="ring-4 ring-white shadow-md" />
              <button type="button" onClick={() => fileInput.current?.click()} aria-label="Đổi ảnh đại diện"
                className="absolute bottom-1 right-1 w-9 h-9 rounded-full bg-primary-600 text-white flex items-center justify-center shadow-md hover:bg-primary-700">
                <Camera className="w-4 h-4" />
              </button>
            </div>
            <input ref={fileInput} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={pickFile} />
            <div className="flex flex-wrap items-center justify-center gap-2">
              <Button size="sm" variant="outline" onClick={() => fileInput.current?.click()}>Tải ảnh lên</Button>
              <Button size="sm" variant="outline" icon={Video} onClick={() => setCameraOpen(true)}>Chụp camera</Button>
              <Button size="sm" variant="outline" icon={Sparkles} onClick={() => setGalleryOpen(true)}>Avatar AI</Button>
              {profile.avatarUrl && <Button size="sm" variant="ghost" icon={Trash2} onClick={removeAvatar}>Gỡ</Button>}
            </div>
            <p className="text-xs text-warm-500">JPG, PNG hoặc WEBP · tối đa 2MB · tối thiểu 200×200 px. Ảnh được cắt vuông.</p>
          </div>
        </form>
      </Card>

      <LoveIdCard loveId={profile.loveId} changesLeftToday={profile.loveIdChangesLeftToday}
        onChanged={(loveId, left) => applyProfile({ ...profile, loveId, loveIdChangesLeftToday: left })} />
      </div>

      <AvatarCropper source={cropSource} busy={uploading} onCancel={() => setCropSource(null)} onDone={uploadCropped} />
      <CameraCaptureModal open={cameraOpen} onClose={() => setCameraOpen(false)} onCapture={(file) => setCropSource(file)} />
      <AvatarGalleryModal open={galleryOpen} onClose={() => setGalleryOpen(false)} onSelect={(file) => setCropSource(file)} />
      <SensitiveChangeModal open={changing !== null}
        title={changing === 'email' ? 'Đổi email đăng nhập' : 'Đổi số điện thoại'}
        description={changing === 'email' ? `Email hiện tại: ${profile.emailMasked || 'chưa có'}. Email mới dùng để đăng nhập từ lần sau.`
          : `Số hiện tại: ${profile.phoneMasked || 'chưa có'}.`}
        field={changing === 'email'
          ? { name: 'email', label: 'Email mới', type: 'email', placeholder: 'ban@example.com', maxLength: 255, hint: 'Không trùng với tài khoản khác.' }
          : { name: 'phone', label: 'Số điện thoại mới', type: 'tel', inputMode: 'numeric', placeholder: '09xxxxxxxx', maxLength: 10,
            normalize: (value) => value.replace(/\D/g, ''), hint: 'Số di động Việt Nam 10 chữ số, bắt đầu bằng 03, 05, 07, 08 hoặc 09.' }}
        submitText="Lưu thay đổi" onClose={() => setChanging(null)} onSubmit={changeSensitive} />
    </div>
  );
};

export default ProfilePage;
