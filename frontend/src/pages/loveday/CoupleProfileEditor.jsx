import { useState, useRef } from 'react';
import { CalendarHeart, Camera, Loader2, Trash2, Check } from 'lucide-react';
import coupleApi from '../../services/coupleApi';
import { assetUrl } from '../../services/apiClient';
import useToast from '../../hooks/useToast';

const toDateInputValue = (value) => {
  if (!value) return '';
  const str = String(value);
  return str.length >= 10 ? str.slice(0, 10) : str;
};

/**
 * Allows an active couple to update their anniversary date and couple cover photo.
 */
const CoupleProfileEditor = ({ couple, onUpdated }) => {
  const toast = useToast();
  const fileInputRef = useRef(null);
  const [anniversaryDate, setAnniversaryDate] = useState(() => toDateInputValue(couple?.anniversaryDate));
  const [savingDate, setSavingDate] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);

  if (!couple?.coupleId) return null;

  const photoSrc = couple.photoUrl ? assetUrl(couple.photoUrl) : null;

  const handleSaveDate = async (event) => {
    event.preventDefault();
    try {
      setSavingDate(true);
      await coupleApi.updateProfile(couple.coupleId, anniversaryDate || null);
      toast.success('Đã cập nhật ngày kỷ niệm của cặp đôi!');
      onUpdated?.();
    } catch (err) {
      toast.error(err?.message || 'Không thể cập nhật ngày kỷ niệm.');
    } finally {
      setSavingDate(false);
    }
  };

  const handlePhotoChange = async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    try {
      setUploadingPhoto(true);
      await coupleApi.uploadPhoto(couple.coupleId, file);
      toast.success('Đã cập nhật ảnh bìa cặp đôi!');
      onUpdated?.();
    } catch (err) {
      toast.error(err?.message || 'Không thể tải ảnh lên.');
    } finally {
      setUploadingPhoto(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleDeletePhoto = async () => {
    try {
      setUploadingPhoto(true);
      await coupleApi.deletePhoto(couple.coupleId);
      toast.success('Đã xóa ảnh cặp đôi.');
      onUpdated?.();
    } catch (err) {
      toast.error(err?.message || 'Không thể xóa ảnh.');
    } finally {
      setUploadingPhoto(false);
    }
  };

  return (
    <section className="rounded-3xl bg-white border border-warm-200 p-5 sm:p-6 shadow-sm">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-5">
        <div className="flex items-center gap-4">
          <div className="w-16 h-16 rounded-2xl bg-primary-50 border border-primary-100 overflow-hidden flex items-center justify-center shrink-0">
            {photoSrc ? (
              <img src={photoSrc} alt={couple.coupleName || 'Ảnh cặp đôi'} className="w-full h-full object-cover" />
            ) : (
              <Camera className="w-6 h-6 text-primary-500" aria-hidden="true" />
            )}
          </div>
          <div>
            <h3 className="text-base font-bold text-warm-900">Hồ sơ cặp đôi</h3>
            <p className="text-xs text-warm-500 mt-0.5">Cập nhật ảnh kỷ niệm và ngày bắt đầu yêu của hai bạn.</p>
            <div className="flex flex-wrap items-center gap-2 mt-2">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={handlePhotoChange}
                className="hidden"
                aria-label="Chọn ảnh cặp đôi"
              />
              <button
                type="button"
                disabled={uploadingPhoto}
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-warm-100 hover:bg-warm-200 px-3 py-1.5 text-xs font-semibold text-ink transition-colors disabled:opacity-60"
              >
                {uploadingPhoto ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Camera className="w-3.5 h-3.5" />}
                {photoSrc ? 'Đổi ảnh' : 'Tải ảnh lên'}
              </button>
              {photoSrc && (
                <button
                  type="button"
                  disabled={uploadingPhoto}
                  onClick={handleDeletePhoto}
                  className="inline-flex items-center gap-1 rounded-xl bg-red-50 hover:bg-red-100 px-3 py-1.5 text-xs font-semibold text-red-700 transition-colors disabled:opacity-60"
                >
                  <Trash2 className="w-3.5 h-3.5" /> Xóa ảnh
                </button>
              )}
            </div>
          </div>
        </div>

        <form onSubmit={handleSaveDate} className="flex flex-wrap items-end gap-2.5">
          <div>
            <label htmlFor="couple-anniversary-date" className="block text-xs font-semibold text-warm-700 mb-1">
              <span className="inline-flex items-center gap-1"><CalendarHeart className="w-3.5 h-3.5 text-primary-600" /> Ngày bắt đầu yêu</span>
            </label>
            <input
              id="couple-anniversary-date"
              type="date"
              value={anniversaryDate}
              onChange={(e) => setAnniversaryDate(e.target.value)}
              className="h-10 rounded-xl border border-warm-300 px-3 text-sm text-ink bg-white focus:outline-none focus:border-primary-500"
            />
          </div>
          <button
            type="submit"
            disabled={savingDate}
            className="h-10 inline-flex items-center gap-1.5 rounded-xl bg-btn hover:bg-btn-hover px-4 text-sm font-semibold text-white transition-colors disabled:opacity-60"
          >
            {savingDate ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
            Lưu ngày
          </button>
        </form>
      </div>
    </section>
  );
};

export default CoupleProfileEditor;
