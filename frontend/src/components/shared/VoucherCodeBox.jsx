import { useState } from 'react';
import { X } from 'lucide-react';

/**
 * Voucher codes of an order (cart and checkout): the applied codes with a remove button, a box to type a code, the
 * "Chọn voucher" link to the picker and the reason a code was refused. The caller prices the order:
 * onApply(code) applies one typed code, onRemove(code) takes one off, onOpenPicker opens VoucherPickerModal.
 */
const VoucherCodeBox = ({ applied = [], onApply, onRemove, onOpenPicker, busy = false, message = '', pickerDisabled = false }) => {
  const [code, setCode] = useState('');

  const submit = async (event) => {
    event.preventDefault();
    const value = code.trim().toUpperCase();
    if (!value) return;
    const ok = await onApply(value);
    if (ok) setCode('');
  };

  return (
    <div className="round-ui flex flex-col gap-2">
      {applied.map((voucher) => (
        <div key={voucher.code} className="flex items-center gap-2 rounded-[14px] bg-warm-50 py-1.5 pl-3.5 pr-1.5">
          <span className="flex-1 font-mono text-sm font-bold text-ink">{voucher.label || voucher.code}</span>
          <span className="text-xs font-bold text-ok">Đã áp dụng</span>
          <button type="button" onClick={() => onRemove(voucher.code)} disabled={busy} aria-label={`Gỡ voucher ${voucher.code}`}
            className="inline-flex h-8 w-8 items-center justify-center rounded-[10px] text-warm-500 hover:bg-white hover:text-btn disabled:opacity-40">
            <X className="h-4 w-4" />
          </button>
        </div>
      ))}

      <form onSubmit={submit} className="flex gap-2">
        <input type="text" placeholder="Nhập mã voucher" value={code} aria-label="Mã voucher"
          onChange={(event) => setCode(event.target.value)} className="ds-input font-mono uppercase" />
        <button type="submit" disabled={busy || !code.trim()} className="ds-btn ds-btn-k shrink-0">{busy ? '...' : 'Áp dụng'}</button>
      </form>
      {onOpenPicker && (
        <button type="button" onClick={onOpenPicker} disabled={pickerDisabled}
          className="self-start text-xs font-semibold text-btn hover:underline disabled:opacity-40 disabled:no-underline max-md:h-10">
          Chọn voucher
        </button>
      )}
      {message && <p role="alert" className="text-xs text-btn">{message}</p>}
    </div>
  );
};

export default VoucherCodeBox;
