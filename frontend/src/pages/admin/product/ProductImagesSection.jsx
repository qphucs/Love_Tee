import { useState } from 'react';
import { Star, EyeOff, Eye, Plus, Loader2, ImageOff } from 'lucide-react';
import { adminProductApi } from '../../../services/adminApi';
import { inputClass } from './productFormOptions';

/**
 * Images of an existing product. Images are added by URL; "removing" an image sets isActive = false
 * (it stays in the database and can be restored).
 */
const ProductImagesSection = ({ productId, images, onChanged, onNotice }) => {
  const [imageUrl, setImageUrl] = useState('');
  const [busyId, setBusyId] = useState(null);
  const [adding, setAdding] = useState(false);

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
    <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-6">
      <h3 className="text-lg font-semibold text-gray-900 mb-1">Hình ảnh</h3>
      <p className="text-xs text-gray-500 mb-5">Ảnh bị gỡ chỉ ẩn khỏi cửa hàng, có thể khôi phục lại.</p>

      {images.length === 0 ? (
        <div className="py-8 text-center text-sm text-gray-500 border border-dashed border-gray-200 rounded-xl mb-5">
          <ImageOff className="w-8 h-8 mx-auto mb-2 text-gray-300" />
          Sản phẩm chưa có ảnh.
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 mb-5">
          {images.map((image) => {
            const busy = busyId === image.imageId;
            return (
              <div
                key={image.imageId}
                className={`relative rounded-xl overflow-hidden border ${image.isThumbnail ? 'border-primary-400' : 'border-gray-100'} ${image.isActive ? '' : 'opacity-50'}`}
              >
                <img src={image.imageUrl} alt="Ảnh sản phẩm" className="w-full aspect-square object-cover bg-gray-100" />
                {image.isThumbnail && (
                  <span className="absolute top-2 left-2 bg-primary-600 text-white text-[10px] font-semibold px-2 py-0.5 rounded-full">
                    Ảnh đại diện
                  </span>
                )}
                {!image.isActive && (
                  <span className="absolute top-2 left-2 bg-gray-700 text-white text-[10px] font-semibold px-2 py-0.5 rounded-full">
                    Đã gỡ
                  </span>
                )}
                <div className="absolute bottom-0 inset-x-0 flex justify-end gap-1 p-2 bg-gradient-to-t from-black/50 to-transparent">
                  {busy && <Loader2 className="w-4 h-4 text-white animate-spin mr-auto" />}
                  {image.isActive && !image.isThumbnail && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => run(image.imageId,
                        () => adminProductApi.updateImage(image.imageId, { isThumbnail: true }),
                        'Đã đặt ảnh đại diện.')}
                      className="p-1.5 rounded-lg bg-white/90 text-gray-700 hover:text-primary-600"
                      title="Đặt làm ảnh đại diện"
                      aria-label="Đặt làm ảnh đại diện"
                    >
                      <Star className="w-3.5 h-3.5" />
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => run(image.imageId,
                      () => adminProductApi.updateImage(image.imageId, { isActive: !image.isActive }),
                      image.isActive ? 'Đã gỡ ảnh.' : 'Đã khôi phục ảnh.')}
                    className="p-1.5 rounded-lg bg-white/90 text-gray-700 hover:text-red-600"
                    title={image.isActive ? 'Gỡ ảnh' : 'Khôi phục ảnh'}
                    aria-label={image.isActive ? 'Gỡ ảnh' : 'Khôi phục ảnh'}
                  >
                    {image.isActive ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <form onSubmit={handleAdd} className="flex gap-2">
        <input
          type="url"
          value={imageUrl}
          onChange={(event) => setImageUrl(event.target.value)}
          placeholder="https://... đường dẫn ảnh"
          className={inputClass}
        />
        <button
          type="submit"
          disabled={adding || !imageUrl.trim()}
          className="shrink-0 px-4 py-2 rounded-xl bg-gray-900 text-white text-sm font-medium flex items-center gap-1 disabled:opacity-50"
        >
          {adding ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />} Thêm ảnh
        </button>
      </form>
    </div>
  );
};

export default ProductImagesSection;
