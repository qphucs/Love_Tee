import { useRef, useState } from 'react';
import { Star, EyeOff, Eye, Plus, Loader2, ImageOff, ImagePlus } from 'lucide-react';
import { adminProductApi, adminUploadApi } from '../../../services/adminApi';
import { assetUrl } from '../../../services/apiClient';
import { inputClass } from './productFormOptions';
import { DetailWindow } from '../../../components/ui';

/** One image: "removing" sets isActive = false, it stays in the database and can be restored. */
export const ImageTile = ({ image, busy, onThumbnail, onToggle, small }) => (
  <div className={`relative rounded-xl overflow-hidden border ${small ? 'w-28' : ''} ${image.isThumbnail ? 'border-primary-400' : 'border-gray-100'} ${image.isActive ? '' : 'opacity-50'}`}>
    <img src={assetUrl(image.imageUrl)} alt="Ảnh sản phẩm" className="w-full aspect-square object-cover bg-gray-100" />
    {image.isThumbnail && <span className="absolute top-2 left-2 bg-primary-600 text-white text-[10px] font-semibold px-2 py-0.5 rounded-full">Ảnh đại diện</span>}
    {!image.isActive && <span className="absolute top-2 left-2 bg-gray-700 text-white text-[10px] font-semibold px-2 py-0.5 rounded-full">Đã gỡ</span>}
    <div className="absolute bottom-0 inset-x-0 flex justify-end gap-1 p-1.5 bg-gradient-to-t from-black/50 to-transparent">
      {busy && <Loader2 className="w-4 h-4 text-white animate-spin mr-auto" />}
      {onThumbnail && image.isActive && !image.isThumbnail && (
        <button type="button" disabled={busy} onClick={onThumbnail} className="p-1.5 rounded-lg bg-white/90 text-gray-700 hover:text-primary-600"
          title="Đặt làm ảnh đại diện" aria-label="Đặt làm ảnh đại diện"><Star className="w-3.5 h-3.5" /></button>
      )}
      <button type="button" disabled={busy} onClick={onToggle} className="p-1.5 rounded-lg bg-white/90 text-gray-700 hover:text-red-600"
        title={image.isActive ? 'Gỡ ảnh' : 'Khôi phục ảnh'} aria-label={image.isActive ? 'Gỡ ảnh' : 'Khôi phục ảnh'}>
        {image.isActive ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
      </button>
    </div>
  </div>
);

/**
 * Small box beside the name / slug fields of "Thông tin sản phẩm": the cover image and how many main images there are.
 * It sits inside the product form, so it holds no form of its own; clicking opens MainImagesWindow (rendered outside the form).
 */
export const MainImagesPanel = ({ images = [], onOpen }) => {
  const shown = images.filter((image) => image.isActive);
  const cover = shown.find((image) => image.isThumbnail) || shown[0];
  return (
    <div className="w-36 shrink-0">
      <p className="block text-sm font-medium text-gray-700 mb-1">Ảnh chính</p>
      <button type="button" onClick={onOpen} title="Quản lý ảnh chính" aria-label={cover ? `Quản lý ảnh chính (${shown.length} ảnh)` : 'Thêm ảnh chính'}
        className={`group relative block h-[104px] w-full overflow-hidden rounded-xl bg-gray-50 ${cover ? 'border border-gray-200' : 'border border-dashed border-gray-300 hover:border-primary-400'}`}>
        {cover ? (
          <>
            <img src={assetUrl(cover.imageUrl)} alt="Ảnh đại diện" className="h-full w-full object-contain p-1" />
            <span className="absolute bottom-1.5 right-1.5 rounded-full bg-black/60 px-2 py-0.5 text-[10px] font-semibold text-white">{shown.length} ảnh</span>
            <span className="absolute inset-0 flex items-center justify-center bg-black/40 text-xs font-semibold text-white opacity-0 transition-opacity group-hover:opacity-100">Quản lý ảnh</span>
          </>
        ) : (
          <span className="flex h-full flex-col items-center justify-center gap-1 text-xs text-gray-500"><ImagePlus className="h-5 w-5" />Thêm ảnh chính</span>
        )}
      </button>
    </div>
  );
};

/**
 * Main images of an existing product: shown in lists and when the chosen colour has no image of its own (colour images are
 * managed next to the variant names, see ColorImages). Upload: JPG / PNG / WEBP, 5MB.
 */
export const MainImagesWindow = ({ open, onClose, product, onChanged, onNotice }) => {
  const { productId, images = [] } = product || {};
  const [imageUrl, setImageUrl] = useState('');
  const [busyId, setBusyId] = useState(null);
  const [adding, setAdding] = useState(false);
  const fileRef = useRef(null);

  const run = async (busyKey, action, successText) => {
    setBusyId(busyKey);
    try {
      await action();
      onNotice({ type: 'success', text: successText });
      await onChanged();
    } catch (err) {
      onNotice({ type: 'error', text: err.message });
    } finally {
      setBusyId(null);
    }
  };

  const toggleActive = (image) => run(image.imageId,
    () => adminProductApi.updateImage(image.imageId, { isActive: !image.isActive }),
    image.isActive ? 'Đã gỡ ảnh.' : 'Đã khôi phục ảnh.');

  const chooseFile = () => fileRef.current?.click();

  const uploadFile = async (file) => {
    if (!file) return;
    setAdding(true);
    try {
      const { url } = await adminUploadApi.uploadImage(file, 'products');
      await adminProductApi.addImage(productId, { imageUrl: url });
      onNotice({ type: 'success', text: 'Đã tải ảnh lên.' });
      await onChanged();
    } catch (err) {
      onNotice({ type: 'error', text: err.message });
    } finally {
      setAdding(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const handleAdd = async (event) => {
    event.preventDefault();
    const url = imageUrl.trim();
    if (!/^https?:\/\/.+/.test(url)) {
      onNotice({ type: 'error', text: 'Đường dẫn ảnh phải bắt đầu bằng http:// hoặc https://' });
      return;
    }
    setAdding(true);
    try {
      await adminProductApi.addImage(productId, { imageUrl: url });
      setImageUrl('');
      onNotice({ type: 'success', text: 'Đã thêm ảnh.' });
      await onChanged();
    } catch (err) {
      onNotice({ type: 'error', text: err.message });
    } finally {
      setAdding(false);
    }
  };

  return (
    <DetailWindow open={open} onClose={onClose} title="Ảnh chính"
      description="Hiện ở danh sách và khi màu khách chọn chưa có ảnh. Ảnh bị gỡ chỉ ẩn khỏi cửa hàng, có thể khôi phục lại.">
      <div className="space-y-4">
        <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={(event) => uploadFile(event.target.files?.[0])} />
        {images.length === 0 ? (
          <div className="py-8 text-center text-sm text-gray-500 border border-dashed border-gray-200 rounded-xl">
            <ImageOff className="w-8 h-8 mx-auto mb-2 text-gray-300" />
            Sản phẩm chưa có ảnh chính.
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            {images.map((image) => (
              <ImageTile key={image.imageId} image={image} busy={busyId === image.imageId} onToggle={() => toggleActive(image)}
                onThumbnail={() => run(image.imageId, () => adminProductApi.updateImage(image.imageId, { isThumbnail: true }), 'Đã đặt ảnh đại diện.')} />
            ))}
          </div>
        )}
        <form onSubmit={handleAdd} className="flex flex-col sm:flex-row gap-2">
          <button type="button" disabled={adding} onClick={chooseFile}
            className="shrink-0 px-4 py-2 rounded-xl border border-gray-200 text-gray-700 text-sm font-medium inline-flex items-center justify-center gap-1 hover:bg-gray-50 disabled:opacity-50">
            {adding ? <Loader2 className="w-4 h-4 animate-spin" /> : <ImagePlus className="w-4 h-4" />} Tải ảnh
          </button>
          <input type="url" value={imageUrl} onChange={(event) => setImageUrl(event.target.value)} placeholder="hoặc dán đường dẫn https://..." aria-label="Đường dẫn ảnh chính" className={inputClass} />
          <button type="submit" disabled={adding || !imageUrl.trim()}
            className="shrink-0 px-4 py-2 rounded-xl bg-gray-900 text-white text-sm font-medium inline-flex items-center justify-center gap-1 disabled:opacity-50">
            <Plus className="w-4 h-4" /> Thêm
          </button>
        </form>
      </div>
    </DetailWindow>
  );
};
