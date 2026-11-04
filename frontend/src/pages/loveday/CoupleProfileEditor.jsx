import { useRef, useState } from 'react';
import { CalendarHeart, ImagePlus, Loader2, Trash2, UsersRound } from 'lucide-react';
import { assetUrl } from '../../services/apiClient';
import coupleApi from '../../services/coupleApi';
import useConfirm from '../../hooks/useConfirm';
import useToast from '../../hooks/useToast';

const localToday = () => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
};

const CoupleProfileEditor = ({ couple, onUpdated }) => {
  const [date, setDate] = useState(couple.anniversaryDate || '');
  const [busy, setBusy] = useState(false);
  const fileInput = useRef(null);
  const confirm = useConfirm();
  const toast = useToast();

  const saveDate = async () => {
    if (!date || date === couple.anniversaryDate) return;
    if (date > localToday()) {
      toast.warning('Ngày bắt đầu yêu không được ở tương lai');
      return;
    }
    setBusy(true);
    try {
      await coupleApi.updateProfile(couple.coupleId, date);
      await onUpdated();
      toast.success('Đã cập nhật ngày bắt đầu yêu');
    } catch {
      // API reports the validation or milestone restriction message.
    } finally {
      setBusy(false);
    }
  };

  const uploadPhoto = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      toast.warning('Ảnh cặp đôi tối đa 5 MB');
      return;
    }
    setBusy(true);
    try {
      await coupleApi.uploadPhoto(couple.coupleId, file);
      await onUpdated();
      toast.success('Đã cập nhật ảnh cặp đôi');
    } catch {
      // API reports the image validation message.
    } finally {
      setBusy(false);
    }
  };

  const deletePhoto = async () => {
    const ok = await confirm({
      title: 'Gỡ ảnh cặp đôi?',
      message: 'Ảnh chung sẽ được gỡ khỏi hồ sơ Love Day.',
      confirmText: 'Gỡ ảnh',
      tone: 'danger',
    });
    if (!ok) return;
    setBusy(true);
    try {
      await coupleApi.deletePhoto(couple.coupleId);
      await onUpdated();
      toast.success('Đã gỡ ảnh cặp đôi');
    } catch {
      // API reports the server error.
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="bg-white rounded-3xl border border-pink-100 p-5 sm:p-6 shadow-sm">
      <div className="flex items-center gap-2 mb-4">
        <UsersRound className="w-5 h-5 text-primary-500" />
        <h2 className="text-lg font-bold text-gray-900">Hồ sơ cặp đôi</h2>
      </div>
      <div className="grid gap-6 md:grid-cols-[180px_1fr]">
        <div>
          {couple.couplePhotoUrl ? (
            <img src={assetUrl(couple.couplePhotoUrl)} alt={`Ảnh của ${couple.coupleName || 'cặp đôi'}`}
              className="w-full aspect-square rounded-2xl object-cover border border-pink-100" />
          ) : (
            <div className="w-full aspect-square rounded-2xl bg-pinky-50 text-primary-300 flex items-center justify-center border border-pink-100">
              <UsersRound className="w-12 h-12" />
            </div>
          )}
          <input ref={fileInput} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={uploadPhoto} />
          <div className="flex gap-2 mt-3">
            <button type="button" onClick={() => fileInput.current?.click()} disabled={busy}
              className="flex-1 justify-center px-3 py-2 rounded-xl bg-primary-50 text-primary-700 text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-50">
              {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <ImagePlus className="w-4 h-4" />}
              {couple.couplePhotoUrl ? 'Đổi ảnh' : 'Thêm ảnh'}
            </button>
            {couple.couplePhotoUrl && (
              <button type="button" onClick={deletePhoto} disabled={busy} aria-label="Gỡ ảnh cặp đôi"
                className="px-3 py-2 rounded-xl border border-red-100 text-red-600 hover:bg-red-50 disabled:opacity-50">
                <Trash2 className="w-4 h-4" />
              </button>
            )}
          </div>
          <p className="mt-2 text-xs text-gray-400">JPG, PNG hoặc WEBP · tối đa 5 MB · ảnh từ 200 × 200 px</p>
        </div>
        <div className="flex flex-col items-start">
          <label htmlFor="coupleStartDate" className="text-sm font-semibold text-gray-700 inline-flex items-center gap-2">
            <CalendarHeart className="w-4 h-4 text-primary-500" /> Ngày bắt đầu yêu
          </label>
          <input id="coupleStartDate" type="date" value={date}
            onChange={(event) => setDate(event.target.value)} disabled={busy}
            className="input-field h-11 mt-2 max-w-xs" />
          <p className="text-xs text-gray-500 mt-2">Dùng để tính ngày bên nhau và tiến độ các cột mốc Love Day.</p>
          <button type="button" onClick={saveDate} disabled={busy || !date || date === couple.anniversaryDate}
            className="mt-4 px-4 py-2 rounded-xl bg-primary-600 text-white text-sm font-semibold inline-flex items-center gap-2 disabled:opacity-50">
            {busy && <Loader2 className="w-4 h-4 animate-spin" />} Lưu ngày
          </button>
          <p className="text-xs text-gray-400 mt-auto pt-5">Ngày có thể được đổi trước khi đạt phần thưởng cột mốc đầu tiên.</p>
        </div>
      </div>
    </section>
  );
};

export default CoupleProfileEditor;
