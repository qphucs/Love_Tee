import { useRef, useState } from 'react';
import { Star, EyeOff, Eye, Plus, Loader2, ImageOff, ImagePlus } from 'lucide-react';
import { adminProductApi, adminUploadApi } from '../../../services/adminApi';
import { assetUrl } from '../../../services/apiClient';
import useAttributeOptions from '../../../hooks/useAttributeOptions';
import { inputClass } from './productFormOptions';

const sameText = (a, b) => (a || '').trim().toLowerCase() === (b || '').trim().toLowerCase();

/** One image: "removing" sets isActive = false, it stays in the database and can be restored. */
const ImageTile = ({ image, busy, onThumbnail, onToggle, small }) => (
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
 * Images of an existing product. Main images show in lists and when the chosen colour has none; images of a colour are shared
 * by every size of it and the customer sees them when choosing that colour. Upload: JPG / PNG / WEBP, 5MB.
 */
const ProductImagesSection = ({ product, onChanged, onNotice }) => {
  const { productId, images = [], colorImages = [], variants = [] } = product;
  const { colors } = useAttributeOptions();
  const [imageUrl, setImageUrl] = useState('');
  const [busyId, setBusyId] = useState(null);
  const [adding, setAdding] = useState(false);
  const fileRef = useRef(null);
  const uploadColorId = useRef(null); // the colour the next chosen file is for; null = main image

  // one row per colour that has a variant (the catalogue gives it its id, also when it is hidden from the form)
  const colorRows = [...new Set(variants.map((variant) => variant.color))].map((name) => {
    const color = colors.find((item) => sameText(item.name, name));
    const group = colorImages.find((item) => sameText(item.color, name));
    return { name, colorId: color?.colorId, hexCode: color?.hexCode, images: group?.images || [] };
  });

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

  const chooseFile = (colorId) => {
    uploadColorId.current = colorId;
    fileRef.current?.click();
  };

  const uploadFile = async (file) => {
    if (!file) return;
    setAdding(true);
    try {
      const { url } = await adminUploadApi.uploadImage(file, 'products');
      await adminProductApi.addImage(productId, { imageUrl: url, colorId: uploadColorId.current });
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
    <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-6 space-y-6">
      <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={(event) => uploadFile(event.target.files?.[0])} />
      <div>
        <h3 className="text-lg font-semibold text-gray-900 mb-1">Hình ảnh</h3>
        <p className="text-xs text-gray-500">Ảnh chính hiện ở danh sách và khi màu khách chọn chưa có ảnh. Ảnh theo màu dùng chung cho mọi size cùng màu. Ảnh bị gỡ chỉ ẩn khỏi cửa hàng, có thể khôi phục lại.</p>
      </div>

      <section>
        <h4 className="font-semibold text-gray-900 mb-3">Ảnh chính</h4>
        {images.length === 0 ? (
          <div className="py-8 text-center text-sm text-gray-500 border border-dashed border-gray-200 rounded-xl mb-4">
            <ImageOff className="w-8 h-8 mx-auto mb-2 text-gray-300" />
            Sản phẩm chưa có ảnh chính.
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 mb-4">
            {images.map((image) => (
              <ImageTile key={image.imageId} image={image} busy={busyId === image.imageId} onToggle={() => toggleActive(image)}
                onThumbnail={() => run(image.imageId, () => adminProductApi.updateImage(image.imageId, { isThumbnail: true }), 'Đã đặt ảnh đại diện.')} />
            ))}
          </div>
        )}
        <form onSubmit={handleAdd} className="flex flex-col sm:flex-row gap-2">
          <button type="button" disabled={adding} onClick={() => chooseFile(null)}
            className="shrink-0 px-4 py-2 rounded-xl border border-gray-200 text-gray-700 text-sm font-medium flex items-center gap-1 hover:bg-gray-50 disabled:opacity-50">
            <ImagePlus className="w-4 h-4" /> Tải ảnh chính
          </button>
          <input type="url" value={imageUrl} onChange={(event) => setImageUrl(event.target.value)} placeholder="hoặc dán đường dẫn https://..." className={inputClass} />
          <button type="submit" disabled={adding || !imageUrl.trim()}
            className="shrink-0 px-4 py-2 rounded-xl bg-gray-900 text-white text-sm font-medium flex items-center justify-center gap-1 disabled:opacity-50">
            {adding ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />} Thêm ảnh
          </button>
        </form>
      </section>

      <section>
        <h4 className="font-semibold text-gray-900 mb-3">Ảnh theo màu</h4>
        {colorRows.length === 0 ? (
          <p className="text-sm text-gray-500 border border-dashed border-gray-200 rounded-xl py-6 text-center">Sản phẩm chưa có biến thể, chưa có màu nào.</p>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-gray-100">
            <table className="w-full min-w-[560px] table-fixed text-sm text-left">
              <colgroup><col className="w-12" /><col className="w-[30%]" /><col /></colgroup>
              <thead className="bg-gray-50 text-gray-500 whitespace-nowrap">
                <tr>
                  <th className="px-3 py-3 font-medium">STT</th>
                  <th className="px-3 py-3 font-medium">Màu</th>
                  <th className="px-3 py-3 font-medium">Ảnh</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {colorRows.map((row, index) => {
                  const shown = row.images.filter((image) => image.isActive).length;
                  return (
                    <tr key={row.name} className="align-middle">
                      <td className="px-3 py-3 text-warm-500 tabular-nums">{index + 1}</td>
                      <td className="px-3 py-3">
                        <div className="flex items-center gap-2.5">
                          <span className="h-4 w-4 shrink-0 rounded-full border border-gray-300" style={{ backgroundColor: row.hexCode }} aria-hidden="true" />
                          <div className="min-w-0">
                            <p className="font-medium text-gray-900">{row.name}</p>
                            <p className="text-xs text-gray-500">{shown ? `${shown} ảnh` : 'Chưa có ảnh, khách sẽ thấy ảnh chính'}</p>
                          </div>
                        </div>
                      </td>
                      <td className="px-3 py-3">
                        <div className="flex flex-wrap items-center gap-2">
                          {row.images.map((image) => (
                            <ImageTile key={image.imageId} small image={image} busy={busyId === image.imageId} onToggle={() => toggleActive(image)} />
                          ))}
                          <button type="button" disabled={adding || row.colorId == null} onClick={() => chooseFile(row.colorId)}
                            title={row.colorId == null ? 'Màu này chưa có trong "Size & màu sắc"' : `Thêm ảnh màu ${row.name}`}
                            className="w-28 h-28 rounded-xl border border-dashed border-gray-300 text-gray-600 text-xs flex flex-col items-center justify-center gap-1 hover:border-primary-300 disabled:opacity-50">
                            <ImagePlus className="w-4 h-4" /> Thêm ảnh
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};

export default ProductImagesSection;
