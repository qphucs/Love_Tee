import { forwardRef, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Minus, Plus } from 'lucide-react';
import { formatNumber, groupThousands, rangeError } from '../../utils/numberFormat';

// One input for every number of the app (money, percent, quantity, days, points, weight...).
// type="text" + inputMode: no wheel / arrow surprises, no "e" "+" "-"; the text typed is kept as typed (even empty),
// min / max / rounding are only checked on blur (and again by the form on submit, and by the backend).

/**
 * Keeps the digits (and one decimal mark when allowed) of what was typed or pasted.
 * Money: "." and "," are thousand marks ("250.000 ₫", "250,000" → "250000"). Decimal numbers: "," or "." is the mark.
 */
const sanitize = (raw, { allowDecimal, grouping }) => {
  if (!allowDecimal || grouping) return raw.replace(/\D/g, '');
  let seenMark = false;
  let result = '';
  for (const char of raw) {
    if (/\d/.test(char)) result += char;
    else if ((char === ',' || char === '.') && !seenMark) {
      seenMark = true;
      result += ',';
    }
  }
  return result;
};

/** Text shown for the sanitized string. */
const display = (clean, { grouping }) => {
  if (!grouping || !clean) return clean;
  const digits = clean.replace(/^0+(?=\d)/, '');
  return groupThousands(digits);
};

const toNumber = (clean) => {
  if (clean === '' || clean === ',') return null;
  const number = Number(clean.replace(',', '.'));
  return Number.isFinite(number) ? number : null;
};

// The caret is put back after the same digit (or decimal mark) it was after, whatever dots were added or removed.
const DIGITS_ONLY = /\d/g;
const DIGITS_AND_MARK = /[\d.,]/g;
const countBefore = (text, position, pattern) => (text.slice(0, position).match(pattern) || []).length;
const positionAfter = (text, count, pattern) => {
  if (count <= 0) return 0;
  let seen = 0;
  for (let index = 0; index < text.length; index++) {
    if (text[index].match(pattern)) seen++;
    if (seen === count) return index + 1;
  }
  return text.length;
};

const textOf = (value, options) => {
  if (value === null || value === undefined || value === '') return '';
  const number = Number(value);
  if (!Number.isFinite(number)) return '';
  const plain = options.allowDecimal ? String(number).replace('.', ',') : String(Math.trunc(number));
  return display(plain, options);
};

/**
 * props: value (number | null), onValueChange(number | null), min, max, step, allowDecimal, allowEmpty, suffix ("₫", "%"),
 * money (thousand dots, default when suffix is "₫"), label (for the messages), messages { min, max, range, required },
 * placeholder, disabled, error (shown instead of the own blur message), id, name, className, wrapperClassName, onBlur,
 * onEnter, arrows (↑/↓ change the value by `step` while focused).
 */
const NumberInput = forwardRef(({
  value, onValueChange, min, max, step = 1, allowDecimal = false, allowEmpty = true, suffix, money, label, messages,
  placeholder, disabled, error, id, name, className = '', wrapperClassName = '', onBlur, onFocus, onEnter, arrows = true,
  inputClassName, ...rest
}, forwardedRef) => {
  const grouping = money ?? suffix === '₫';
  const options = { allowDecimal, grouping };
  const [text, setText] = useState(() => textOf(value, options));
  const [blurError, setBlurError] = useState('');
  const innerRef = useRef(null);
  const caretRef = useRef(null);
  const composingRef = useRef(false);
  const lastEmitted = useRef(value ?? null);

  const setRefs = (node) => {
    innerRef.current = node;
    if (typeof forwardedRef === 'function') forwardedRef(node);
    else if (forwardedRef) forwardedRef.current = node;
  };

  // a value set from outside (form reset, "+" button, another field) replaces the text; the value we sent does not
  useEffect(() => {
    const incoming = value ?? null;
    if (incoming === lastEmitted.current) return;
    lastEmitted.current = incoming;
    setText(textOf(incoming, { allowDecimal, grouping }));
    setBlurError('');
  }, [value, allowDecimal, grouping]);

  const applyCaret = () => {
    const input = innerRef.current;
    if (caretRef.current == null || !input || document.activeElement !== input) return;
    input.setSelectionRange(caretRef.current, caretRef.current);
    caretRef.current = null;
  };
  useLayoutEffect(applyCaret);

  const emit = (number) => {
    lastEmitted.current = number;
    onValueChange?.(number);
  };

  const handleChange = (event) => {
    const raw = event.target.value;
    if (composingRef.current) {
      setText(raw);
      return;
    }
    const caret = event.target.selectionStart ?? raw.length;
    const pattern = allowDecimal && !grouping ? DIGITS_AND_MARK : DIGITS_ONLY;
    let before = countBefore(raw, caret, pattern);
    let clean = sanitize(raw, options);
    // only a thousand dot was deleted: delete the digit next to it (Backspace: before it, Delete: after it)
    if (grouping && raw.length < text.length && clean === text.replace(/\./g, '') && clean.length > 0) {
      const index = event.nativeEvent?.inputType === 'deleteContentForward' ? before : before - 1;
      if (index >= 0 && index < clean.length) {
        clean = clean.slice(0, index) + clean.slice(index + 1);
        before = index;
      }
    }
    if (grouping) {
      // leading zeros are dropped ("0250" → "250"): the caret moves back with them
      const zeros = clean.length - clean.replace(/^0+(?=\d)/, '').length;
      before = Math.max(0, before - zeros);
    }
    const next = display(clean, options);
    caretRef.current = positionAfter(next, before, pattern);
    setText(next);
    setBlurError('');
    // same text (a letter was refused): React puts the old value back after this event, then we move the caret
    if (next === text) requestAnimationFrame(applyCaret);
    emit(toNumber(clean));
  };

  const handleBlur = (event) => {
    let number = toNumber(sanitize(text, options));
    if (number !== null && allowDecimal && typeof allowDecimal === 'number') {
      number = Number(number.toFixed(allowDecimal));
    }
    const normalized = textOf(number, options);
    if (normalized !== text) setText(normalized);
    if (number !== lastEmitted.current) emit(number);
    setBlurError(rangeError(number, { min, max, label, suffix, allowEmpty, messages }));
    onBlur?.(event);
  };

  const handleKeyDown = (event) => {
    if (event.key === 'Enter') onEnter?.(event);
    if (!arrows || (event.key !== 'ArrowUp' && event.key !== 'ArrowDown')) return;
    event.preventDefault();
    const current = toNumber(sanitize(text, options)) ?? (min ?? 0);
    let next = current + (event.key === 'ArrowUp' ? step : -step);
    if (min != null && next < min) next = min;
    if (max != null && next > max) next = max;
    next = Number(next.toFixed(6));
    setText(textOf(next, options));
    setBlurError('');
    emit(next);
  };

  const shownError = error || blurError;
  return (
    <div className={wrapperClassName}>
      <div className="relative">
        <input
          {...rest}
          ref={setRefs}
          id={id}
          name={name}
          type="text"
          inputMode={allowDecimal ? 'decimal' : 'numeric'}
          autoComplete="off"
          value={text}
          placeholder={placeholder}
          disabled={disabled}
          aria-invalid={shownError ? true : undefined}
          onChange={handleChange}
          onBlur={handleBlur}
          onFocus={onFocus}
          onKeyDown={handleKeyDown}
          onCompositionStart={() => { composingRef.current = true; }}
          onCompositionEnd={(event) => { composingRef.current = false; handleChange(event); }}
          className={`${inputClassName || className} ${suffix ? 'pr-9' : ''} ${shownError ? 'border-red-300 focus:ring-red-200' : ''}`}
        />
        {suffix && (
          <span className="absolute right-3 top-1/2 -translate-y-1/2 text-sm text-gray-400 pointer-events-none select-none">{suffix}</span>
        )}
      </div>
      {shownError && typeof shownError === 'string' && <p className="text-xs text-red-600 mt-1">{shownError}</p>}
    </div>
  );
});
NumberInput.displayName = 'NumberInput';

/** Money in VND: thousand dots while typing, "₫" on the right. */
export const MoneyInput = forwardRef((props, ref) => <NumberInput ref={ref} suffix="₫" money label="Số tiền" {...props} />);
MoneyInput.displayName = 'MoneyInput';

/** Whole quantity (min 1 by default). */
export const QuantityInput = forwardRef((props, ref) => <NumberInput ref={ref} min={1} label="Số lượng" {...props} />);
QuantityInput.displayName = 'QuantityInput';

/**
 * Quantity with "-" / "+" buttons (cart, POS). Typing and the buttons change the number on screen at once;
 * onCommit(quantity) runs 400 ms after the last change or on blur, never on each key.
 */
export const QuantityStepper = ({ value, onCommit, min = 1, max, disabled, size = 'md', label = 'Số lượng', delay = 400, variant = 'default' }) => {
  const [draft, setDraft] = useState(value);
  const timer = useRef(null);
  const committed = useRef(value);

  useEffect(() => {
    committed.current = value;
    setDraft(value);
  }, [value]);
  useEffect(() => () => clearTimeout(timer.current), []);

  const commit = (next) => {
    clearTimeout(timer.current);
    if (next === null || next === committed.current) return;
    if (next < min || (max != null && next > max)) return;
    committed.current = next;
    onCommit(next);
  };
  const schedule = (next) => {
    setDraft(next);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => commit(next), delay);
  };

  // soft: the shop design (white 30px cells on a #f3f2f1 track, 40px on a phone); default: the bordered admin look
  const soft = variant === 'soft';
  const box = size === 'sm' ? 'h-8' : 'h-9';
  const button = soft
    ? 'round-ui min-w-[30px] h-[30px] max-md:min-w-10 max-md:h-10 rounded-[9px] bg-white flex items-center justify-center text-ink font-bold disabled:opacity-40'
    : `w-8 ${box} flex items-center justify-center text-gray-500 hover:text-primary-600 hover:bg-gray-50 disabled:opacity-40 disabled:hover:bg-transparent`;
  return (
    <div className="inline-flex flex-col">
      <div className={soft ? 'round-ui inline-flex items-center gap-2 rounded-[12px] bg-fill p-[3px]' : 'inline-flex items-center border border-gray-200 rounded-lg bg-white overflow-hidden'}>
        <button type="button" className={button} aria-label={`Giảm ${label.toLowerCase()}`}
          disabled={disabled || draft == null || draft <= min} onClick={() => schedule(Math.max(min, (draft ?? min) - 1))}>
          <Minus className="w-3.5 h-3.5" />
        </button>
        <NumberInput value={draft} min={min} max={max} label={label} aria-label={label} disabled={disabled} arrows={false}
          onValueChange={(next) => (next === null ? setDraft(null) : schedule(next))}
          onBlur={() => commit(draft)} onEnter={() => commit(draft)}
          inputClassName={soft ? 'w-8 h-[30px] bg-transparent text-center text-sm font-bold text-ink focus:outline-none' : `w-12 ${box} text-center text-sm font-medium text-gray-900 border-x border-gray-200 focus:outline-none focus:bg-primary-50`}
          messages={max != null ? { max: `Không vượt quá số tồn ${formatNumber(max)}` } : undefined} />
        <button type="button" className={button} aria-label={`Tăng ${label.toLowerCase()}`}
          disabled={disabled || (max != null && draft != null && draft >= max)} onClick={() => schedule((draft ?? 0) + 1)}>
          <Plus className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
};

export default NumberInput;
