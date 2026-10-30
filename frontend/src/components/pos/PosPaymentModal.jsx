import { useEffect, useState } from 'react';
import { CheckCircle2, Layers, Loader2 } from 'lucide-react';
import Modal from '../ui/Modal';
import { MoneyInput } from '../ui/NumberInput';
import useConfirm from '../../hooks/useConfirm';
import { formatCurrency } from '../../utils/formatCurrency';
import { PAY_METHODS } from './payMethods';

const MODES = [...PAY_METHODS, { code: 'split', label: 'Kết hợp', icon: Layers }];

/** Notes a customer usually hands over for this amount: the exact amount, rounded up, then the next big notes. */
const cashSuggestions = (amount) => [
  amount,
  Math.ceil(amount / 10000) * 10000,
  Math.ceil(amount / 50000) * 50000,
  Math.ceil(amount / 100000) * 100000,
  Math.ceil(amount / 500000) * 500000,
  Math.ceil(amount / 1000000) * 1000000,
].filter((value, index, all) => value > 0 && all.indexOf(value) === index).slice(0, 5);

/**
 * Payment at the counter, the way a cashier works:
 * - one method (the one chosen in the counter panel): cash = type what the customer hands over, the change is computed
 *   and too little is refused; transfer / card = the money has to be seen received (tick) before paying;
 * - "Kết hợp": the amount split over several methods, which must add up exactly to the amount due.
 * "Thanh toán" asks "Bạn có chắc chắn muốn thanh toán?" with the summary before anything is saved.
 * reservedWarnings: selling goods held for pending online orders (asked again in the confirmation).
 */
const PosPaymentModal = ({ open, total, method = 'cash', onClose, onPay, busy, error, reservedWarnings = [], reservedText }) => {
  const [mode, setMode] = useState(method);
  const [amounts, setAmounts] = useState({ cash: null, bank_transfer: null, card_pos: null });
  const [cashGiven, setCashGiven] = useState(null);
  const [received, setReceived] = useState(false);
  const [reference, setReference] = useState('');
  const confirm = useConfirm();

  useEffect(() => {
    if (!open) return;
    setMode(method);
    setAmounts({ cash: null, bank_transfer: null, card_pos: null, [method]: total });
    setCashGiven(null);
    setReceived(false);
    setReference('');
  }, [open, total, method]);

  const split = mode === 'split';
  const lines = split ? amounts : { cash: 0, bank_transfer: 0, card_pos: 0, [mode]: total };
  const paid = PAY_METHODS.reduce((sum, item) => sum + (lines[item.code] || 0), 0);
  const remaining = total - paid;
  const cash = lines.cash || 0;
  const given = cashGiven ?? (split ? cash : null);
  const change = given == null ? null : given - cash;
  const nonCash = (lines.bank_transfer || 0) + (lines.card_pos || 0);
  const cashOk = cash === 0 || (given != null && given >= cash);
  const valid = total > 0 && remaining === 0 && cashOk && (nonCash === 0 || received);

  const problem = remaining > 0 ? `Còn thiếu ${formatCurrency(remaining)}`
    : remaining < 0 ? `Thừa ${formatCurrency(-remaining)} so với số phải trả`
      : !cashOk ? (given == null ? 'Nhập số tiền khách đưa' : `Khách đưa thiếu ${formatCurrency(cash - given)}`)
        : nonCash > 0 && !received ? 'Xác nhận đã nhận tiền chuyển khoản / quẹt thẻ'
          : null;

  const setAmount = (code, value) => setAmounts((current) => ({ ...current, [code]: value }));
  const fillRest = (code) => setAmounts((current) => ({ ...current, [code]: (current[code] || 0) + remaining }));
  const chooseMode = (code) => {
    setMode(code);
    setReceived(false);
    if (code === 'split') setAmounts({ cash: total, bank_transfer: null, card_pos: null });
  };

  const pay = async () => {
    const payments = PAY_METHODS
      .filter((item) => (lines[item.code] || 0) > 0)
      .map((item) => ({
        method: item.code,
        label: item.label,
        amount: lines[item.code],
        cashGiven: item.code === 'cash' ? given : null,
        note: item.code !== 'cash' && reference.trim() ? `Mã giao dịch: ${reference.trim()}` : null,
      }));
    const lendsReserved = reservedWarnings.length > 0;
    await confirm({
      title: 'Bạn có chắc chắn muốn thanh toán?',
      message: `Khách cần trả ${formatCurrency(total)}. Sau khi thanh toán, hoá đơn được ghi nhận và trừ kho, không sửa được.`
        + (lendsReserved ? ' Lưu ý: đơn này bán cả hàng đang giữ cho đơn online chờ xác nhận.' : ''),
      details: [
        ...(lendsReserved && reservedText ? reservedWarnings.map(reservedText) : []),
        ...payments.map((payment) => `${payment.label}: ${formatCurrency(payment.amount)}`),
        cash > 0 && `Khách đưa ${formatCurrency(given)} · tiền thừa trả khách ${formatCurrency(change)}`,
        reference.trim() && `Mã giao dịch: ${reference.trim()}`,
      ].filter(Boolean),
      confirmText: 'Có, thanh toán',
      tone: lendsReserved ? 'warning' : 'default',
      onConfirm: () => onPay(payments.map(({ label: _label, ...line }) => line), lendsReserved),
    });
  };

  const receivedBox = (text) => (
    <label className={`flex items-start gap-2.5 rounded-xl border p-3 text-sm cursor-pointer ${received ? 'border-green-300 bg-green-50' : 'border-amber-300 bg-amber-50'}`}>
      <input type="checkbox" checked={received} onChange={(event) => setReceived(event.target.checked)} className="mt-0.5 w-4 h-4 accent-green-600" />
      <span className={received ? 'text-green-800' : 'text-amber-900'}>{text}</span>
    </label>
  );
  const referenceInput = (
    <input value={reference} onChange={(event) => setReference(event.target.value)} maxLength={60}
      placeholder="Mã giao dịch / mã chuẩn chi (không bắt buộc)" aria-label="Mã giao dịch"
      className="input-field py-2 text-sm" />
  );

  return (
    <Modal open={open} size="md" title="Thanh toán" onClose={onClose} closeDisabled={busy}
      footer={(
        <>
          <button type="button" onClick={onClose} disabled={busy} className="px-4 py-2 rounded-xl border border-gray-200 text-sm">Quay lại</button>
          <button type="button" onClick={pay} disabled={busy || !valid}
            className="px-5 py-2 rounded-xl bg-primary-600 text-white text-sm font-semibold inline-flex items-center gap-2 disabled:opacity-50">
            {busy && <Loader2 className="w-4 h-4 animate-spin" />} Thanh toán {formatCurrency(total)}
          </button>
        </>
      )}>
      <div className="text-center mb-4">
        <p className="text-sm text-gray-500">Khách cần trả</p>
        <p className="text-3xl font-extrabold text-primary-600">{formatCurrency(total)}</p>
      </div>

      <div className="grid grid-cols-4 gap-2 mb-4" role="radiogroup" aria-label="Phương thức thanh toán">
        {MODES.map(({ code, label, icon: Icon }) => (
          <button key={code} type="button" role="radio" aria-checked={mode === code} onClick={() => chooseMode(code)}
            className={`h-14 rounded-xl border text-xs font-semibold flex flex-col items-center justify-center gap-1 transition ${mode === code
              ? 'border-primary-600 bg-primary-50 text-primary-700 ring-1 ring-primary-600'
              : 'border-gray-200 text-gray-600 hover:bg-gray-50'}`}>
            <Icon className="w-4 h-4" /> {label.replace(' (máy POS)', '')}
          </button>
        ))}
      </div>

      <div className="space-y-3">
        {mode === 'cash' && (
          <>
            <div className="flex items-center gap-3">
              <span className="w-28 shrink-0 text-sm font-medium text-gray-700">Khách đưa</span>
              <MoneyInput value={cashGiven} placeholder="Nhập số tiền khách đưa" aria-label="Tiền khách đưa" min={0} label="Tiền khách đưa"
                onValueChange={setCashGiven} wrapperClassName="flex-1 min-w-0" className="input-field py-2.5 text-right text-lg font-semibold" autoFocus />
            </div>
            <div className="flex flex-wrap gap-2 pl-[7.75rem]">
              {cashSuggestions(total).map((value) => (
                <button key={value} type="button" onClick={() => setCashGiven(value)}
                  className={`text-xs px-3 py-1.5 rounded-full border ${given === value ? 'border-primary-600 bg-primary-50 text-primary-700' : 'border-gray-200 bg-white hover:border-primary-300'}`}>
                  {value === total ? 'Đủ tiền' : formatCurrency(value)}
                </button>
              ))}
            </div>
          </>
        )}

        {mode === 'bank_transfer' && (
          <>
            <p className="text-sm text-gray-600 bg-gray-50 rounded-xl p-3">
              Khách chuyển khoản <b className="text-gray-900">{formatCurrency(total)}</b> vào tài khoản của cửa hàng.
              Kiểm tra app ngân hàng thấy tiền về rồi mới xác nhận.
            </p>
            {receivedBox(`Đã thấy ${formatCurrency(total)} về tài khoản cửa hàng`)}
            {referenceInput}
          </>
        )}

        {mode === 'card_pos' && (
          <>
            <p className="text-sm text-gray-600 bg-gray-50 rounded-xl p-3">
              Nhập <b className="text-gray-900">{formatCurrency(total)}</b> trên máy POS và cho khách quẹt / chạm thẻ.
            </p>
            {receivedBox('Máy POS báo giao dịch thành công')}
            {referenceInput}
          </>
        )}

        {split && (
          <>
            {PAY_METHODS.map(({ code, label, icon: Icon }) => (
              <div key={code} className="flex items-center gap-3">
                <span className="w-32 shrink-0 inline-flex items-center gap-2 text-sm text-gray-700"><Icon className="w-4 h-4 text-primary-500" /> {label}</span>
                <MoneyInput value={amounts[code]} aria-label={`Số tiền ${label}`} min={0} label={`Số tiền ${label.toLowerCase()}`}
                  onValueChange={(value) => setAmount(code, value)} wrapperClassName="flex-1 min-w-0" className="input-field py-2 text-right font-semibold" />
                {remaining > 0 ? (
                  <button type="button" onClick={() => fillRest(code)}
                    className="w-24 shrink-0 text-xs px-2 py-1.5 rounded-lg border border-gray-200 text-gray-600 hover:bg-gray-50">+ phần còn lại</button>
                ) : <span className="w-24 shrink-0" />}
              </div>
            ))}
            {cash > 0 && (
              <div className="flex items-center gap-3">
                <span className="w-32 shrink-0 text-sm text-gray-700">Khách đưa (tiền mặt)</span>
                <MoneyInput value={cashGiven} placeholder={formatCurrency(cash)} aria-label="Tiền khách đưa" min={0} label="Tiền khách đưa"
                  onValueChange={setCashGiven} wrapperClassName="flex-1 min-w-0" className="input-field py-2 text-right font-semibold" />
                <span className="w-24 shrink-0" />
              </div>
            )}
            {nonCash > 0 && receivedBox('Đã nhận đủ phần chuyển khoản / quẹt thẻ')}
            {nonCash > 0 && referenceInput}
          </>
        )}

        {cash > 0 && change != null && change >= 0 && (
          <div className="flex justify-between items-baseline rounded-xl bg-green-50 text-green-800 px-4 py-3">
            <span className="text-sm font-medium">Tiền thừa trả khách</span>
            <span className="text-2xl font-extrabold">{formatCurrency(change)}</span>
          </div>
        )}

        {problem
          ? <p className="text-sm font-semibold text-amber-700">{problem}</p>
          : <p className="text-sm font-semibold text-green-700 inline-flex items-center gap-1.5"><CheckCircle2 className="w-4 h-4" /> Sẵn sàng thanh toán</p>}
        {error && <p className="text-sm text-red-600 bg-red-50 rounded-xl px-3 py-2">{error}</p>}
      </div>
    </Modal>
  );
};

export default PosPaymentModal;
