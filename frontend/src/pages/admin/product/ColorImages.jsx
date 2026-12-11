import { useRef, useState } from 'react';
import { ImagePlus, Loader2, Plus } from 'lucide-react';
import { adminProductApi, adminUploadApi } from '../../../services/adminApi';
import { assetUrl } from '../../../services/apiClient';
import { DetailWindow } from '../../../components/ui';
import { ImageTile } from './ProductImagesSection';
import { inputClass } from './productFormOptions';

/**
 * Small square next to the variant name: the first shown image of its colour (shared by every size of the colour),
 * or a dashed "add" box. The colour dot sits in the corner. Clicking opens the colour's image window.
 */
export const ColorThumb = ({ color, swatch, images, onClick }) => {
  const shown = images.find((image) => image.isActive);
  return (
    <button type="button" onClick={onClick} title={shown ? `Ảnh màu ${color}` : `Thêm ảnh màu ${color}`}
      aria-label={shown ? `Xem ảnh màu ${color}` : `Thêm ảnh màu ${color}`}
      className={`relative h-11 w-11 shrink-0 rounded-lg overflow-hidden ${shown ? 'border border-gray-200' : 'border border-dashed border-gray-300 hover:border-primary-400'} bg-gray-50`}>
      {shown
        ? <img src={assetUrl(shown.imageUrl)} alt="" className="h-full w-full object-cover" />
        : <ImagePlus className="m-auto h-4 w-4 text-gray-400" aria-hidden="true" />}
      <span className="absolute bottom-0.5 right-0.5 h-3 w-3 rounded-full border border-white shadow-xs" style={{ backgroundColor: swatch }} aria-hidden="true" />
    </button>
  );
};

/** Images of one colour: upload / paste a link, remove (hidden from the shop) or restore. */
export const ColorImagesWindow = ({ productId, color, colorId, images, onClose, onChanged, onNotice }) => {
  const [imageUrl, setImageUrl] = useState('');
  const [busyId, setBusyId] = useState(null);
  const [adding, setAdding] = useState(false);
  const fileRef = useRef(null);
  const missingColor = colorId == null;

  const add = async (getUrl, successText) => {
    setAdding(true);
    try {
      const url = await getUrl();
      await adminProductApi.addImage(productId, { imageUrl: url, colorId });
      onNotice({ type: 'success', text: successText });
      await onChanged();
      return true;
    } catch (err) {
      onNotice({ type: 'error', text: err.message });
      return false;
    } finally {
      setAdding(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const uploadFile = (file) => file && add(async () => (await adminUploadApi.uploadImage(file, 'products')).url, 'Đã tải ảnh lên.');

  const addLink = async (event) => {
    event.preventDefault();
    const url = imageUrl.trim();
    if (!/^https?:\/\/.+/.test(url)) {
      onNotice({ type: 'error', text: 'Đường dẫn ảnh phải bắt đầu bằng http:// hoặc https://' });
      return;
    }
    if (await add(async () => url, 'Đã thêm ảnh.')) setImageUrl('');
  };

  const toggle = async (image) => {
    setBusyId(image.imageId);
    try {
      await adminProductApi.updateImage(image.imageId, { isActive: !image.isActive });
      onNotice({ type: 'success', text: image.isActive ? 'Đã gỡ ảnh.' : 'Đã khôi phục ảnh.' });
      await onChanged();
    } catch (err) {
      onNotice({ type: 'error', text: err.message });
    } finally {
      setBusyId(null);
    }
  };

  return (
    <DetailWindow open={Boolean(color)} onClose={onClose} title={color ? `Ảnh màu ${color}` : ''}
      description={color ? `Dùng chung cho mọi size màu ${color}. Chưa có ảnh thì khách thấy ảnh chính.` : undefined}>
      <div className="space-y-4">
        <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={(event) => uploadFile(event.target.files?.[0])} />
        {images.length === 0
          ? <p className="py-6 text-center text-sm text-gray-500 border border-dashed border-gray-200 rounded-xl">Màu này chưa có ảnh.</p>
          : (
            <div className="grid grid-cols-3 gap-3">
              {images.map((image) => (
                <ImageTile key={image.imageId} image={image} busy={busyId === image.imageId} onToggle={() => toggle(image)} />
              ))}
            </div>
          )}
        {missingColor && <p className="text-xs text-amber-700">Màu này chưa có trong "Size & màu sắc", hãy thêm màu ở đó trước khi gắn ảnh.</p>}
        <form onSubmit={addLink} className="flex flex-col sm:flex-row gap-2">
          <button type="button" disabled={adding || missingColor} onClick={() => fileRef.current?.click()}
            className="shrink-0 px-4 py-2 rounded-xl border border-gray-200 text-gray-700 text-sm font-medium inline-flex items-center justify-center gap-1 hover:bg-gray-50 disabled:opacity-50">
            {adding ? <Loader2 className="w-4 h-4 animate-spin" /> : <ImagePlus className="w-4 h-4" />} Tải ảnh
          </button>
          <input type="url" value={imageUrl} onChange={(event) => setImageUrl(event.target.value)} disabled={missingColor}
            placeholder="hoặc dán đường dẫn https://..." aria-label={`Đường dẫn ảnh màu ${color}`} className={inputClass} />
          <button type="submit" disabled={adding || missingColor || !imageUrl.trim()}
            className="shrink-0 px-4 py-2 rounded-xl bg-gray-900 text-white text-sm font-medium inline-flex items-center justify-center gap-1 disabled:opacity-50">
            <Plus className="w-4 h-4" /> Thêm
          </button>
        </form>
      </div>
    </DetailWindow>
  );
};
