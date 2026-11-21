import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, Loader2, Search } from 'lucide-react';
import { matchesKeyword } from '../../utils/searchText';
import Highlight from '../shared/Highlight';

/**
 * Select with a search box in the list (accent-insensitive: "ben thanh" finds "Bến Thành"). Keyboard: ↑ ↓ to move,
 * Enter to choose, Escape to close. options: [{ value, label, hint }].
 */
const SearchableSelect = ({
  label, value, options = [], onChange, placeholder = 'Chọn...', searchPlaceholder = 'Tìm...', disabled = false,
  loading = false, error, hint, emptyText = 'Không có kết quả',
}) => {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [keyword, setKeyword] = useState('');
  const [active, setActive] = useState(0);
  const boxRef = useRef(null);
  const listRef = useRef(null);
  const safeOptions = options || [];
  const selected = safeOptions.find((option) => option.value === value);
  // options whose label matches come before those that only match in the hint ("vietcom" → Vietcombank first)
  const filtered = useMemo(() => (keyword.trim()
    ? [...safeOptions.filter((option) => matchesKeyword(keyword, option.label)),
      ...safeOptions.filter((option) => !matchesKeyword(keyword, option.label) && matchesKeyword(keyword, option.hint))]
    : safeOptions), [keyword, safeOptions]);

  useEffect(() => {
    if (!open) return undefined;
    const close = (event) => { if (!boxRef.current?.contains(event.target)) setOpen(false); };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [open]);

  useEffect(() => {
    listRef.current?.querySelector(`[data-index="${active}"]`)?.scrollIntoView({ block: 'nearest' });
  }, [active]);

  const toggle = () => {
    if (disabled) return;
    setKeyword('');
    setActive(Math.max(0, options.findIndex((option) => option.value === value)));
    setOpen((current) => !current);
  };

  const choose = (option) => {
    onChange(option.value, option);
    setOpen(false);
  };

  const onKeyDown = (event) => {
    if (event.key === 'ArrowDown') { event.preventDefault(); setActive((current) => Math.min(filtered.length - 1, current + 1)); }
    else if (event.key === 'ArrowUp') { event.preventDefault(); setActive((current) => Math.max(0, current - 1)); }
    else if (event.key === 'Enter') { event.preventDefault(); if (filtered[active]) choose(filtered[active]); }
    else if (event.key === 'Escape') { event.preventDefault(); setOpen(false); }
  };

  return (
    <div ref={boxRef} className="relative">
      <label htmlFor={id} className="block text-sm font-semibold text-warm-800 mb-1.5">{label}</label>
      <button id={id} type="button" onClick={toggle} disabled={disabled} aria-haspopup="listbox" aria-expanded={open}
        aria-invalid={Boolean(error)}
        className={`w-full h-11 px-3.5 rounded-xl border bg-white text-left text-[15px] flex items-center gap-2 outline-none focus-visible:ring-2 disabled:bg-warm-50 disabled:text-warm-400 ${
          error ? 'border-danger-400 focus-visible:ring-danger-500/20' : 'border-warm-200 focus-visible:border-primary-400 focus-visible:ring-primary-500/20'}`}>
        <span className={`flex-1 truncate ${selected ? 'text-warm-900' : 'text-warm-400'}`}>{selected ? selected.label : placeholder}</span>
        {loading ? <Loader2 className="w-4 h-4 animate-spin text-warm-400" /> : <ChevronDown className="w-4 h-4 text-warm-400" />}
      </button>
      {error ? <p className="mt-1.5 text-xs text-danger-600">{error}</p> : hint && <p className="mt-1.5 text-xs text-warm-500">{hint}</p>}
      {open && (
        <div className="absolute z-30 mt-1 w-full bg-white rounded-xl border border-warm-200 shadow-lg overflow-hidden">
          <div className="p-2 border-b border-warm-100 relative">
            <Search className="w-4 h-4 text-warm-400 absolute left-4 top-1/2 -translate-y-1/2" aria-hidden="true" />
            <input autoFocus value={keyword} onChange={(event) => { setKeyword(event.target.value); setActive(0); }} onKeyDown={onKeyDown}
              placeholder={searchPlaceholder} aria-label={searchPlaceholder} aria-controls={`${id}-list`}
              className="w-full h-9 pl-8 pr-3 rounded-lg bg-warm-50 text-sm outline-none focus:bg-white focus:ring-2 focus:ring-primary-500/20" />
          </div>
          <ul id={`${id}-list`} ref={listRef} role="listbox" className="max-h-64 overflow-y-auto py-1">
            {filtered.length === 0 && <li className="px-3 py-2 text-sm text-warm-500">{emptyText}</li>}
            {filtered.map((option, index) => (
              <li key={option.value} data-index={index} role="option" aria-selected={option.value === value}
                onMouseEnter={() => setActive(index)} onMouseDown={(event) => { event.preventDefault(); choose(option); }}
                className={`px-3 py-2 text-sm cursor-pointer flex items-center gap-2 ${index === active ? 'bg-primary-50' : ''}`}>
                <span className="flex-1">
                  <Highlight text={option.label} keyword={keyword} />
                  {option.hint && <span className="ml-1 text-xs text-warm-400">{option.hint}</span>}
                </span>
                {option.value === value && <Check className="w-4 h-4 text-primary-600" />}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
};

export default SearchableSelect;
