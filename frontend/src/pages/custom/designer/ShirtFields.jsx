import { useEffect, useRef, useState } from 'react';
import { Copy, ImagePlus, Sparkles, Trash2 } from 'lucide-react';
import formatCurrency from '../../../utils/formatCurrency';
import { FALLBACK_FONTS } from '../../../utils/customRequestConstants';
import { ensureFontLoaded, fontDefinition, resolveShirtColor } from '../../../components/custom/shirtRendering';
import { maxTextLength, textLength } from './customFormRules';

const FieldError = ({ id, message }) => (message ? <p id={id} className="mt-1 text-xs text-red-600">{message}</p> : null);

const sectionTitle = 'block text-sm font-semibold text-gray-800 mb-2';

/** Form of one shirt (one tab of the design page). Field ids follow the backend paths, e.g. "items-1-textContent". */
const ShirtFields = ({ index, form, onCopyFromFirst, showCoupleSuggestion }) => {
  const item = form.items[index];
  const { errors, limits, feeByKey, options, variants, colors } = form;
  const fileInputRef = useRef(null);
  const [dragging, setDragging] = useState(false);
  const path = (field) => `items[${index}].${field}`;
  const id = (field) => `items-${index}-${field}`;
  const fonts = options?.fonts?.length ? options.fonts : FALLBACK_FONTS;
  const placements = (options?.placements || []).filter((placement) => placement.customTypes.includes(item.customType));
  const sizes = variants.filter((variant) => variant.color === item.color);
  const maxText = maxTextLength(item.customType, limits);
  const textCount = textLength(item.textContent);
  const imageSrc = item.imageObjectUrl || (!item.removeImage ? item.existingImageUrl : null);

  // load every font once so the font buttons show their own typeface
  useEffect(() => {
    fonts.forEach((font) => ensureFontLoaded(font.key, 'Aa Ảnh yêu'));
  }, [fonts]);

  const handleFiles = (files) => {
    const file = files?.[0];
    if (file) form.selectImage(index, file);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap gap-2">
        {index === 1 && (
          <button type="button" onClick={onCopyFromFirst} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-gray-200 text-xs font-medium text-gray-700 hover:bg-gray-50">
            <Copy className="w-3.5 h-3.5" /> Áo 2 giống Áo 1
          </button>
        )}
        {showCoupleSuggestion && (
          <button type="button" onClick={() => form.suggestFromCouple(index)} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-pink-200 bg-pink-50 text-xs font-medium text-pink-700 hover:bg-pink-100">
            <Sparkles className="w-3.5 h-3.5" /> Gợi ý từ hồ sơ cặp đôi
          </button>
        )}
      </div>

      {/* 1. wearer */}
      <div>
        <label htmlFor={id('wearerLabel')} className={sectionTitle}>Tên người mặc</label>
        <div className="flex gap-2">
          <input
            id={id('wearerLabel')}
            value={item.wearerLabel}
            maxLength={limits.maxWearerLabel}
            onChange={(event) => form.updateItem(index, { wearerLabel: event.target.value })}
            className="input-field py-2"
            placeholder="VD: Anh, Em, Hải"
          />
          {['Anh', 'Em'].map((label) => (
            <button key={label} type="button" onClick={() => form.updateItem(index, { wearerLabel: label })} className="px-3 rounded-xl border border-gray-200 text-sm hover:border-primary-300">
              {label}
            </button>
          ))}
        </div>
        <FieldError message={errors[path('wearerLabel')]} />
      </div>

      {/* 2. colour then size */}
      <div id={id('variantId')}>
        <span className={sectionTitle}>Màu áo: <span className="font-normal text-gray-600">{item.color}</span></span>
        <div className="flex flex-wrap gap-3 mb-3" role="radiogroup" aria-label="Màu áo">
          {colors.map((color) => (
            <button
              key={color}
              type="button"
              role="radio"
              aria-checked={item.color === color}
              title={color}
              aria-label={`Màu ${color}`}
              onClick={() => form.selectColor(index, color)}
              className={`w-9 h-9 rounded-full border-2 shadow-sm transition-transform ${item.color === color ? 'border-primary-500 scale-110' : 'border-gray-200'}`}
              style={{ backgroundColor: resolveShirtColor(color) }}
            />
          ))}
        </div>
        <span className={sectionTitle}>Size</span>
        <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Size">
          {sizes.map((variant) => {
            const soldOut = variant.stockQuantity <= 0;
            const selected = variant.variantId === item.variantId;
            return (
              <button
                key={variant.variantId}
                type="button"
                role="radio"
                aria-checked={selected}
                aria-disabled={soldOut}
                disabled={soldOut}
                title={soldOut ? 'Size này tạm hết hàng' : `Còn ${variant.stockQuantity} áo`}
                aria-label={`Size ${variant.size}${soldOut ? ' (hết hàng)' : ''}`}
                onClick={() => form.updateItem(index, { variantId: variant.variantId })}
                className={`min-w-12 h-11 px-3 rounded-xl border text-sm font-medium transition-colors ${selected
                  ? 'border-primary-500 bg-primary-50 text-primary-700'
                  : 'border-gray-200 text-gray-700 hover:border-primary-300'} ${soldOut ? 'opacity-40 cursor-not-allowed line-through' : ''}`}
              >
                {variant.size}
              </button>
            );
          })}
        </div>
        <FieldError message={errors[path('variantId')]} />
      </div>

      {/* 3. type */}
      <div>
        <span className={sectionTitle}>Kiểu</span>
        <div className="grid grid-cols-2 gap-3" role="radiogroup" aria-label="Kiểu in thêu">
          {[
            { code: 'print', label: 'In', note: `Chữ ${formatCurrency(feeByKey.print_text)} · Hình ${formatCurrency(feeByKey.print_image)}` },
            { code: 'embroidery', label: 'Thêu', note: `Thêu chữ ${formatCurrency(feeByKey.embroidery_text)}` },
          ].map((type) => (
            <button
              key={type.code}
              type="button"
              role="radio"
              aria-checked={item.customType === type.code}
              aria-label={`${type.label}: ${type.note}`}
              onClick={() => form.updateItem(index, { customType: type.code })}
              className={`text-left p-3 rounded-xl border-2 transition-colors ${item.customType === type.code ? 'border-primary-500 bg-primary-50/50' : 'border-gray-100 hover:border-gray-200'}`}
            >
              <span className="block font-semibold text-gray-900">{type.label}</span>
              <span className="block text-xs text-gray-500">{type.note}</span>
            </button>
          ))}
        </div>
      </div>

      {/* 4. placement */}
      <div>
        <label htmlFor={id('placement')} className={sectionTitle}>Vị trí</label>
        <select
          id={id('placement')}
          value={item.placement}
          onChange={(event) => form.updateItem(index, { placement: event.target.value })}
          className="input-field py-2"
        >
          {placements.map((placement) => (
            <option key={placement.code} value={placement.code}>
              {placement.label}{placement.code === 'back_center' && feeByKey.surcharge_back_center ? ` (+${formatCurrency(feeByKey.surcharge_back_center)})` : ''}
            </option>
          ))}
        </select>
        <FieldError message={errors[path('placement')]} />
      </div>

      {/* 5. text, font, colour */}
      <div>
        <div className="flex items-center justify-between mb-2">
          <label htmlFor={id('textContent')} className="text-sm font-semibold text-gray-800">Chữ in/thêu</label>
          <span className={`text-xs ${textCount > maxText ? 'text-red-600 font-semibold' : 'text-gray-400'}`}>{textCount}/{maxText}</span>
        </div>
        <input
          id={id('textContent')}
          value={item.textContent}
          onChange={(event) => form.updateItem(index, { textContent: event.target.value })}
          aria-invalid={Boolean(errors[path('textContent')])}
          aria-describedby={errors[path('textContent')] ? `${id('textContent')}-error` : undefined}
          className={`input-field py-2 ${errors[path('textContent')] ? 'border-red-300' : ''}`}
          placeholder="VD: H & T 14.02.2023"
        />
        <FieldError id={`${id('textContent')}-error`} message={errors[path('textContent')]} />

        <span className={`${sectionTitle} mt-4`}>Font chữ</span>
        <div id={id('fontStyle')} className="grid grid-cols-2 sm:grid-cols-3 gap-2" role="radiogroup" aria-label="Font chữ">
          {fonts.map((font) => (
            <button
              key={font.key}
              type="button"
              role="radio"
              aria-checked={item.fontStyle === font.key}
              aria-label={`Font ${font.label}`}
              onClick={() => form.updateItem(index, { fontStyle: font.key })}
              className={`px-3 py-2 rounded-xl border text-left transition-colors ${item.fontStyle === font.key ? 'border-primary-500 bg-primary-50' : 'border-gray-200 hover:border-primary-300'}`}
            >
              <span className="block text-lg leading-tight truncate" style={{ fontFamily: fontDefinition(font.key).family }}>
                {item.textContent.trim() || 'Yêu thương'}
              </span>
              <span className="block text-[11px] text-gray-500">{font.label}</span>
            </button>
          ))}
        </div>
        <FieldError message={errors[path('fontStyle')]} />

        <span className={`${sectionTitle} mt-4`}>Màu chữ</span>
        <div className="flex flex-wrap items-center gap-2" role="radiogroup" aria-label="Màu chữ">
          <button
            type="button"
            role="radio"
            aria-checked={!item.textColor}
            onClick={() => form.updateItem(index, { textColor: '' })}
            className={`h-8 px-3 rounded-full border text-xs ${!item.textColor ? 'border-primary-500 bg-primary-50 text-primary-700' : 'border-gray-200 text-gray-600'}`}
          >
            Tự động
          </button>
          {(options?.textColors || []).map((color) => (
            <button
              key={color.hex}
              type="button"
              role="radio"
              aria-checked={item.textColor === color.hex}
              aria-label={`Màu chữ ${color.label}`}
              title={color.label}
              onClick={() => form.updateItem(index, { textColor: color.hex })}
              className={`w-8 h-8 rounded-full border-2 ${item.textColor === color.hex ? 'border-primary-500 scale-110' : 'border-gray-200'}`}
              style={{ backgroundColor: color.hex }}
            />
          ))}
        </div>
      </div>

      {/* 6. image (print only) */}
      {item.customType === 'print' ? (
        <div id={id('image')}>
          <span className={sectionTitle}>Ảnh in (không bắt buộc)</span>
          {imageSrc ? (
            <div className="flex items-center gap-3">
              <img src={imageSrc} alt={`Ảnh in áo ${index + 1}`} className="w-24 h-24 object-contain rounded-xl border border-gray-100 bg-gray-50" crossOrigin="anonymous" />
              <div className="flex flex-col gap-2">
                <button type="button" onClick={() => fileInputRef.current?.click()} className="text-sm text-primary-600 font-medium hover:underline text-left">Đổi ảnh</button>
                <button type="button" onClick={() => form.removeImage(index)} className="inline-flex items-center gap-1 text-sm text-red-600 hover:underline">
                  <Trash2 className="w-3.5 h-3.5" /> Xóa ảnh
                </button>
              </div>
            </div>
          ) : (
            <div
              onDragOver={(event) => { event.preventDefault(); setDragging(true); }}
              onDragLeave={() => setDragging(false)}
              onDrop={(event) => { event.preventDefault(); setDragging(false); handleFiles(event.dataTransfer.files); }}
              className={`rounded-2xl border-2 border-dashed p-6 text-center transition-colors ${dragging ? 'border-primary-400 bg-primary-50' : 'border-gray-200'}`}
            >
              <ImagePlus className="w-8 h-8 mx-auto text-gray-400 mb-2" />
              <p className="text-sm text-gray-600">Kéo thả ảnh vào đây hoặc{' '}
                <button type="button" onClick={() => fileInputRef.current?.click()} className="text-primary-600 font-semibold hover:underline">chọn file</button>
              </p>
              <p className="text-xs text-gray-400 mt-1">JPG, PNG, WEBP · tối đa {limits.maxImageMb}MB · tối thiểu {limits.minImagePx}x{limits.minImagePx}px</p>
            </div>
          )}
          <input
            ref={fileInputRef}
            type="file"
            accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
            className="hidden"
            aria-label={`Chọn ảnh in áo ${index + 1}`}
            onChange={(event) => { handleFiles(event.target.files); event.target.value = ''; }}
          />
          <FieldError message={errors[path('image')]} />
        </div>
      ) : (
        <p className="text-xs text-gray-500 bg-gray-50 rounded-xl p-3">Thêu chỉ áp dụng cho chữ, tối đa {limits.maxTextEmbroidery} ký tự.</p>
      )}
      <FieldError message={errors[path('preview')]} />
    </div>
  );
};

export default ShirtFields;
