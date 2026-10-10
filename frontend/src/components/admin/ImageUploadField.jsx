import { useRef, useState } from 'react';
import { ImageOff, ImagePlus, Loader2, X } from 'lucide-react';
import { assetUrl } from '../../services/apiClient';
import { adminUploadApi } from '../../services/adminApi';

const ACCEPT = 'image/jpeg,image/png,image/webp';
const MAX_MB = 5;

/**
 * One image: upload a file (JPG / PNG / WEBP, at most 5MB, checked again by the backend) or paste an http(s) link.
 * value is the stored path (/uploads/...) or the link; onChange receives the new value ('' when cleared).
 */
const ImageUploadField = ({ value, onChange, folder = 'products', label = 'Ảnh', required = false, error }) => {
  const inputRef = useRef(null);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState('');
  const [link, setLink] = useState('');

  const upload = async (file) => {
    if (!file) return;
    setUploadError('');
    if (!ACCEPT.split(',').includes(file.type)) {
      setUploadError('Chỉ nhận ảnh JPG, PNG hoặc WEBP');
      return;
    }
    if (file.size > MAX_MB * 1024 * 1024) {
      setUploadError(`Ảnh vượt quá ${MAX_MB}MB`);
      return;
    }
    setUploading(true);
    try {
      const result = await adminUploadApi.uploadImage(file, folder);
      onChange(result.url);
    } catch (err) {
      setUploadError(err.message);
    } finally {
      setUploading(false);
      if (inputRef.current) inputRef.current.value = '';
    }
  };

  const applyLink = () => {
    const url = link.trim();
    if (!/^https?:\/\/.+/.test(url)) {
      setUploadError('Đường dẫn ảnh phải bắt đầu bằng http:// hoặc https://');
      return;
    }
    setUploadError('');
    setLink('');
    onChange(url);
  };

  return (
    <div className="text-sm">
      <span className="block font-medium text-gray-700 mb-1">{label}{required && <span className="text-red-500"> *</span>}</span>
      <div className="flex gap-3 items-start">
        <div className="relative w-24 h-24 rounded-xl overflow-hidden border border-gray-200 bg-gray-50 flex items-center justify-center shrink-0">
          {value ? <img src={assetUrl(value)} alt="Ảnh đã chọn" className="w-full h-full object-cover" /> : <ImageOff className="w-6 h-6 text-gray-300" />}
          {uploading && <div className="absolute inset-0 bg-white/70 flex items-center justify-center"><Loader2 className="w-5 h-5 animate-spin text-primary-600" /></div>}
          {value && !uploading && (
            <button type="button" onClick={() => onChange('')} className="absolute top-1 right-1 p-0.5 rounded-md bg-white/90 text-gray-500 hover:text-red-600" aria-label="Bỏ ảnh">
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
        <div className="flex-1 space-y-2 min-w-0">
          <input ref={inputRef} type="file" accept={ACCEPT} className="hidden" onChange={(event) => upload(event.target.files?.[0])} />
          <button type="button" disabled={uploading} onClick={() => inputRef.current?.click()}
            className="px-3 py-2 rounded-xl border border-gray-200 text-gray-700 hover:bg-gray-50 inline-flex items-center gap-2 disabled:opacity-50">
            <ImagePlus className="w-4 h-4" /> Tải ảnh lên
          </button>
          <div className="flex gap-2">
            <input value={link} onChange={(event) => setLink(event.target.value)} placeholder="hoặc dán đường dẫn https://..."
              onKeyDown={(event) => { if (event.key === 'Enter') { event.preventDefault(); applyLink(); } }}
              className="flex-1 min-w-0 px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary-200" />
            <button type="button" onClick={applyLink} className="px-3 rounded-xl bg-gray-900 text-white text-xs">Dùng</button>
          </div>
          <p className="text-xs text-gray-400">JPG, PNG, WEBP · tối đa {MAX_MB}MB · tối thiểu 200×200 px</p>
        </div>
      </div>
      {(uploadError || error) && <p className="text-xs text-red-600 mt-1">{uploadError || error}</p>}
    </div>
  );
};

export default ImageUploadField;
