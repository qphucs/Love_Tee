import { useEffect, useRef, useState } from 'react';
import { ChevronDown, Search, X, Loader2 } from 'lucide-react';
import { Link } from 'react-router-dom';
import Modal from '../../../components/ui/Modal';

const chipClass = (on) => `inline-flex items-center justify-center gap-2 min-w-12 h-10 px-3.5 rounded-lg border text-sm ${on ? 'border-primary-600 bg-primary-50 text-primary-700 font-semibold' : 'border-gray-200 bg-white text-gray-700 hover:border-primary-300'}`;

/**
 * Colour picker as a combobox: the chosen colours stay as chips, the list (searchable, with checkboxes) opens on
 * demand, so a long colour catalogue never floods the form.
 */
export const ColorCombobox = ({ colors, selected, onToggle, onClear }) => {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const box = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    const close = (event) => { if (box.current && !box.current.contains(event.target)) setOpen(false); };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [open]);
  const text = query.trim().toLowerCase();
  const shown = colors.filter((color) => !text || color.name.toLowerCase().includes(text));
  const hexOf = (name) => colors.find((color) => color.name === name)?.hexCode;
  return (
    <div ref={box} className="relative">
      <div role="button" tabIndex={0} aria-haspopup="listbox" aria-expanded={open} onClick={() => setOpen((value) => !value)}
        onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); setOpen((value) => !value); } }}
        className={`min-h-11 w-full flex flex-wrap items-center gap-1.5 rounded-xl border bg-white px-3 py-2 text-left cursor-pointer ${open ? 'border-primary-400 ring-2 ring-primary-100' : 'border-gray-200 hover:border-primary-300'}`}>
        {selected.length === 0 && <span className="text-gray-400">Chọn màu…</span>}
        {selected.map((name) => (
          <span key={name} className="inline-flex items-center gap-1.5 rounded-full bg-primary-50 border border-primary-200 pl-2 pr-1 py-0.5 text-xs font-semibold text-primary-700">
            <span className="w-3 h-3 rounded-full border border-gray-300" style={{ backgroundColor: hexOf(name) }} aria-hidden="true" />
            {name}
            <button type="button" aria-label={`Bỏ màu ${name}`} onClick={(event) => { event.stopPropagation(); onToggle(name); }}
              className="rounded-full p-0.5 hover:bg-primary-100"><X className="w-3 h-3" /></button>
          </span>
        ))}
        <span className="ml-auto flex items-center gap-1 text-gray-400">
          {selected.length > 0 && (
            <button type="button" onClick={(event) => { event.stopPropagation(); onClear(); }} className="text-xs hover:text-red-600">Bỏ hết</button>
          )}
          <ChevronDown className={`w-4 h-4 transition-transform ${open ? 'rotate-180' : ''}`} />
        </span>
      </div>
      {open && (
        <div className="absolute z-20 mt-1 w-full rounded-xl border border-gray-200 bg-white shadow-lg">
          <div className="flex items-center gap-2 border-b border-gray-100 px-3 py-2">
            <Search className="w-4 h-4 text-gray-400" />
            <input autoFocus value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Tìm màu…"
              className="w-full bg-transparent text-sm outline-none" />
          </div>
          <ul role="listbox" aria-multiselectable="true" className="max-h-60 overflow-y-auto py-1">
            {shown.length === 0 && <li className="px-3 py-2 text-xs text-gray-400">Không có màu phù hợp.</li>}
            {shown.map((color) => {
              const on = selected.includes(color.name);
              return (
                <li key={color.colorId} role="option" aria-selected={on}>
                  <label className={`flex items-center gap-2.5 px-3 py-2 cursor-pointer hover:bg-gray-50 ${on ? 'bg-primary-50/60' : ''}`}>
                    <input type="checkbox" checked={on} onChange={() => onToggle(color.name)} className="rounded text-primary-600" />
                    <span className="w-4 h-4 rounded-full border border-gray-300" style={{ backgroundColor: color.hexCode }} aria-hidden="true" />
                    <span className={on ? 'font-semibold text-primary-700' : 'text-gray-700'}>{color.name}</span>
                  </label>
                </li>
              );
            })}
          </ul>
          <p className="border-t border-gray-100 px-3 py-1.5 text-[11px] text-gray-500">Đã chọn {selected.length} màu</p>
        </div>
      )}
    </div>
  );
};


/**
 * "Thêm biến thể" window shared by the add and the edit product forms: pick colours (combobox) and sizes, the
 * caller decides what to do with them on save. Shows how many variants the choice makes.
 */
export const VariantPickerModal = (props) => (props.open ? <PickerWindow {...props} /> : null);

/** Mounted only while open, so the choice always starts from the caller's current colours and sizes. */
const PickerWindow = ({ onClose, colors, sizes, initialColors, initialSizes, onSave, reload, loading, saving = false }) => {
  const [pickedColors, setPickedColors] = useState(initialColors);
  const [pickedSizes, setPickedSizes] = useState(initialSizes);
  const [error, setError] = useState('');
  const toggleSize = (name) => setPickedSizes((list) => (list.includes(name) ? list.filter((item) => item !== name) : [...list, name]));
  const save = () => {
    if (pickedColors.length === 0) { setError('Vui lòng chọn ít nhất một màu.'); return; }
    if (pickedSizes.length === 0) { setError('Vui lòng chọn ít nhất một size.'); return; }
    onSave(pickedColors, pickedSizes);
  };
  const count = pickedColors.length * pickedSizes.length;
  return (
    <Modal open size="xl" onClose={onClose} closeDisabled={saving} title="Thêm biến thể"
      footer={(
        <>
          <button type="button" onClick={onClose} disabled={saving} className="px-4 py-2 rounded-xl border border-gray-200 text-sm text-gray-600">Hủy</button>
          <button type="button" onClick={save} disabled={saving} className="px-4 py-2 rounded-xl bg-primary-600 text-white text-sm font-medium flex items-center gap-2 disabled:opacity-60">
            {saving && <Loader2 className="w-4 h-4 animate-spin" />} Lưu biến thể
          </button>
        </>
      )}>
      <div className="space-y-4 text-sm">
        {error && <p className="text-red-600 bg-red-50 rounded-lg p-2">{error}</p>}
        <div>
          <p className="font-semibold text-gray-800 mb-2">1. Chọn màu (được chọn nhiều) <span className="text-primary-600">*</span></p>
          <ColorCombobox colors={colors} selected={pickedColors}
            onToggle={(name) => setPickedColors((list) => (list.includes(name) ? list.filter((item) => item !== name) : [...list, name]))}
            onClear={() => setPickedColors([])} />
        </div>
        <div>
          <p className="font-semibold text-gray-800 mb-2">2. Chọn size (được chọn nhiều) <span className="text-primary-600">*</span></p>
          <div className="flex flex-wrap gap-2">
            {sizes.map((size) => (
              <button key={size.sizeId ?? size.name} type="button" aria-pressed={pickedSizes.includes(size.name)} onClick={() => toggleSize(size.name)}
                className={chipClass(pickedSizes.includes(size.name))}>{size.name}</button>
            ))}
          </div>
          <p className="mt-2 text-xs text-gray-500">
            Sẽ tạo: <strong className="text-gray-900">{count ? `${count} biến thể (${pickedColors.join(', ')} × ${pickedSizes.join(', ')})` : 'chưa đủ màu và size'}</strong>
          </p>
        </div>
        <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-gray-500">
          Chưa có size hoặc màu cần dùng?
          <Link to="/admin/product-attributes" target="_blank" rel="noopener" className="font-medium text-primary-600 hover:underline">Thêm trong "Size & màu sắc"</Link>
          <button type="button" onClick={reload} disabled={loading} className="font-medium text-gray-600 hover:text-primary-600 disabled:opacity-50">Tải lại danh sách</button>
        </p>
      </div>
    </Modal>
  );
};
