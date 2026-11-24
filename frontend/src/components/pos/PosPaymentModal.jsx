import { useEffect, useState } from 'react';
import { CheckCircle2, Layers, Loader2, RefreshCw } from 'lucide-react';
import Modal from '../ui/Modal';
import { MoneyInput } from '../ui/NumberInput';
import useConfirm from '../../hooks/useConfirm';
import { formatCurrency } from '../../utils/formatCurrency';
import {
  buildPosPaymentLines,
  computePosPaymentState,
  evaluateTransferStatus,
} from '../../utils/posPayment';
import { PAY_METHODS } from './payMethods';
import { posApi } from '../../services/storeApi';

const MODES = [...PAY_METHODS, { code: 'split', label: 'Kết hợp', icon: Layers }];
/** "Kết hợp": where the rest of the amount goes first when the cashier types another method. */
const SPLIT_FILL_ORDER = ['bank_transfer', 'cash'];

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
 *   and too little is refused; transfer = dynamic VietQR for the exact amount due + confirmation before paying;
 * - "Kết hợp": the amount split over cash and bank transfer, generating a dynamic VietQR for the transfer portion.
 * "Thanh toán" asks "Bạn có chắc chắn muốn thanh toán?" with the summary before anything is saved.
 */
const PosPaymentModal = ({ open, total, method = 'cash', onClose, onPay, busy, error }) => {
  const [mode, setMode] = useState(method);
  const [amounts, setAmounts] = useState({ cash: null, bank_transfer: null });
  const [typed, setTyped] = useState([]);
  const [cashGiven, setCashGiven] = useState(null);
  const [received, setReceived] = useState(false);
  const [reference, setReference] = useState('');
  // QR transfer of the counter: opened when "Chuyển khoản" or split transfer is active, polled until settled
  const [transfer, setTransfer] = useState(null);
  const [transferError, setTransferError] = useState('');
  const [simulating, setSimulating] = useState(false);
  const [qrAttempt, setQrAttempt] = useState(0);
  const confirm = useConfirm();

  useEffect(() => {
    if (!open) return;
    setMode(method);
    setTyped([]);
    setAmounts({ cash: null, bank_transfer: null, [method]: total });
    setCashGiven(null);
    setReceived(false);
    setReference('');
    setTransfer(null);
    setTransferError('');
  }, [open, total, method]);

  const paymentState = computePosPaymentState({
    total,
    mode,
    amounts,
    cashGiven,
    received,
    transfer,
  });

  const {
    split,
    lines,
    remaining,
    cash,
    given,
    change,
    nonCash,
    qrPaid,
    qrMismatch,
    actualReceived,
    problem,
    valid,
  } = paymentState;

  const expectedQrAmount = mode === 'bank_transfer'
    ? paymentState.total
    : (split ? nonCash : 0);
  const showQr = open && expectedQrAmount > 0 && (mode === 'bank_transfer' || (split && nonCash > 0));

  useEffect(() => {
    if (!showQr) {
      setTransfer(null);
      setTransferError('');
      return undefined;
    }
    let cancelled = false;
    setTransfer(null);
    setTransferError('');
    setReceived(false);

    const delayMs = split ? 250 : 0;
    const timer = setTimeout(() => {
      posApi.createTransfer(expectedQrAmount)
        .then((created) => {
          if (cancelled) return;
          setTransfer(created);
          setTransferError('');
          if (evaluateTransferStatus(created, expectedQrAmount).qrPaid) {
            setReceived(true);
          }
        })
        .catch((err) => {
          if (!cancelled) {
            setTransfer(null);
            setTransferError(err?.message || 'Không tạo được mã QR chuyển khoản tự động.');
          }
        });
    }, delayMs);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [showQr, expectedQrAmount, split, qrAttempt]);

  const transferId = transfer?.transferId;
  const transferPending = transfer?.status === 'pending';
  useEffect(() => {
    if (!showQr || !transferId || !transferPending) return undefined;
    const timer = setInterval(() => {
      posApi.getTransfer(transferId)
        .then((latest) => {
          setTransfer(latest);
          if (evaluateTransferStatus(latest, expectedQrAmount).qrPaid) {
            setReceived(true);
          }
        })
        .catch(() => {});
    }, 2000);
    return () => clearInterval(timer);
  }, [showQr, transferId, transferPending, expectedQrAmount]);

  const simulatePaid = async () => {
    if (!transferId) return;
    setSimulating(true);
    try {
      const latest = await posApi.simulateTransfer(transferId);
      setTransfer(latest);
      if (evaluateTransferStatus(latest, expectedQrAmount).qrPaid) {
        setReceived(true);
      }
    } catch {
      // apiClient showed the error
    } finally {
      setSimulating(false);
    }
  };

  /**
   * "Kết hợp": the cashier types some methods, the rest of the amount goes by itself into the first method not typed
   * (transfer, then cash). Typing 500.000 cash fills 880.000 transfer for a 1.380.000 order.
   */
  const setAmount = (code, value) => {
    const nowTyped = typed.includes(code) ? typed : [...typed, code];
    setTyped(nowTyped);
    setReceived(false);
    setAmounts((current) => {
      const next = { ...current, [code]: value };
      const target = SPLIT_FILL_ORDER.find((item) => !nowTyped.includes(item));
      if (!target) return next;
      const typedSum = nowTyped.reduce((sum, item) => sum + (next[item] || 0), 0);
      const rest = Math.max(0, paymentState.total - typedSum);
      PAY_METHODS.forEach(({ code: item }) => { if (!nowTyped.includes(item)) next[item] = null; });
      next[target] = rest > 0 ? rest : null;
      return next;
    });
  };
  const fillRest = (code) => setAmount(code, (amounts[code] || 0) + remaining);
  const chooseMode = (code) => {
    setMode(code);
    setReceived(false);
    setReference('');
    setTransfer(null);
    setTransferError('');
    if (code === 'split') {
      setTyped([]);
      setAmounts({ cash: null, bank_transfer: null });
      setCashGiven(null);
    }
  };

  const pay = async () => {
    const payments = buildPosPaymentLines({
      lines,
      given,
      split,
      transfer,
      qrPaid,
      reference,
    });
    await confirm({
      title: 'Bạn có chắc chắn muốn thanh toán?',
      message: `Khách cần trả ${formatCurrency(paymentState.total)}. Sau khi thanh toán, hoá đơn được ghi nhận và trừ hàng, không sửa được.`,
      details: [
        ...payments.map((payment) => `${payment.label}: ${formatCurrency(payment.amount)}`),
        cash > 0 && `Khách đưa ${formatCurrency(given)} · tiền thừa trả khách ${formatCurrency(change)}`,
        reference.trim() && `Mã giao dịch: ${reference.trim()}`,
      ].filter(Boolean),
      confirmText: 'Có, thanh toán',
      tone: 'default',
      onConfirm: () => onPay(payments.map(({ label: _label, ...line }) => line)),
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

  const renderTransferSection = (compact = false) => {
    if (expectedQrAmount <= 0) {
      return (
        <p className="text-sm text-amber-800 bg-amber-50 border border-amber-200 rounded-xl p-3">
          Chưa có số tiền cần chuyển khoản. Vui lòng kiểm tra lại giỏ hàng.
        </p>
      );
    }
    if (transfer?.qrImageUrl) {
      return (
        <div className="space-y-3">
          <div className="grid grid-cols-[auto,1fr] gap-4 items-start">
            <div className="relative">
              <img
                src={transfer.qrImageUrl}
                alt={`Mã QR chuyển khoản ${formatCurrency(expectedQrAmount)}`}
                className={`${compact ? 'w-36 h-36' : 'w-48 h-48'} rounded-xl border border-gray-200 bg-white object-contain ${qrPaid ? 'opacity-30' : ''}`}
              />
              {qrPaid && (
                <span className="absolute inset-0 flex flex-col items-center justify-center text-green-700 font-bold text-sm">
                  <CheckCircle2 className={compact ? 'w-9 h-9' : 'w-12 h-12'} /> Đã nhận tiền
                </span>
              )}
            </div>
            <div className="text-sm space-y-1.5 min-w-0">
              <p className="text-gray-500">Khách quét mã bằng app ngân hàng</p>
              <p><span className="text-gray-500">Ngân hàng:</span> <b>{transfer.bankName}</b></p>
              <p><span className="text-gray-500">Số tài khoản:</span> <b className="font-mono">{transfer.accountNumber}</b></p>
              <p className="truncate"><span className="text-gray-500">Chủ tài khoản:</span> <b>{transfer.accountHolder}</b></p>
              <p><span className="text-gray-500">Số tiền:</span> <b className="text-primary-600">{formatCurrency(transfer.amount)}</b></p>
              <p><span className="text-gray-500">Nội dung:</span> <b className="font-mono">{transfer.transferCode}</b></p>

              {transfer.status === 'pending' && (
                <p className="inline-flex items-center gap-1.5 text-amber-700 font-medium pt-1">
                  <Loader2 className="w-4 h-4 animate-spin" /> Đang chờ tiền về…
                </p>
              )}
              {qrPaid && (
                <p className="text-green-700 font-semibold pt-1">
                  Ngân hàng đã báo nhận {formatCurrency(actualReceived)}
                </p>
              )}
              {qrMismatch && (
                <div className="pt-1 space-y-1">
                  <p className="text-red-600 font-medium">
                    Khách chuyển {formatCurrency(actualReceived)}, khác số tiền cần trả ({formatCurrency(expectedQrAmount)}). Kiểm tra lại với khách.
                  </p>
                  <button type="button" onClick={() => setQrAttempt((n) => n + 1)} className="text-primary-600 font-medium underline inline-flex items-center gap-1">
                    <RefreshCw className="w-3.5 h-3.5" /> Tạo lại mã QR đúng số tiền
                  </button>
                </div>
              )}
              {transfer.status === 'expired' && (
                <button type="button" onClick={() => setQrAttempt((n) => n + 1)} className="text-primary-600 font-medium underline pt-1">
                  Mã đã hết hạn, tạo mã mới
                </button>
              )}
              {transfer.canSimulate && transfer.status === 'pending' && (
                <button type="button" onClick={simulatePaid} disabled={simulating}
                  className="mt-2 block text-xs px-3 py-1.5 rounded-lg border border-dashed border-gray-400 text-gray-600 hover:bg-gray-50 disabled:opacity-50">
                  {simulating ? 'Đang giả lập…' : 'Giả lập khách đã chuyển khoản (demo)'}
                </button>
              )}
            </div>
          </div>

          {/* the bank may be slow to notify: the cashier who saw the money in the shop's bank app ticks it */}
          {!qrPaid && (
            <>
              {receivedBox(`Đã chuyển khoản: tôi đã thấy ${formatCurrency(expectedQrAmount)} về tài khoản cửa hàng`)}
              {referenceInput}
            </>
          )}
        </div>
      );
    }

    return (
      <div className="space-y-3">
        <div className="text-sm text-gray-600 bg-gray-50 rounded-xl p-3 space-y-1">
          <p className="inline-flex items-center gap-2">
            {!transferError && <Loader2 className="w-4 h-4 animate-spin text-primary-600" />}
            <span>{transferError || `Đang tạo mã QR cho ${formatCurrency(expectedQrAmount)}…`}</span>
          </p>
          {transferError && (
            <div className="pt-1 space-y-2">
              <p>Khách chuyển khoản <b className="text-gray-900">{formatCurrency(expectedQrAmount)}</b>, kiểm tra app ngân hàng thấy tiền về rồi xác nhận bằng tay.</p>
              <button type="button" onClick={() => setQrAttempt((n) => n + 1)} className="text-xs font-medium text-primary-600 underline inline-flex items-center gap-1">
                <RefreshCw className="w-3.5 h-3.5" /> Thử tạo lại mã QR
              </button>
            </div>
          )}
        </div>
        {transferError && receivedBox(`Đã thấy ${formatCurrency(expectedQrAmount)} về tài khoản cửa hàng`)}
        {transferError && referenceInput}
      </div>
    );
  };

  return (
    <Modal open={open} size="md" title="Thanh toán" onClose={onClose} closeDisabled={busy}
      footer={(
        <>
          <button type="button" onClick={onClose} disabled={busy} className="px-4 py-2 rounded-xl border border-gray-200 text-sm">Quay lại</button>
          <button type="button" onClick={pay} disabled={busy || !valid}
            className="px-5 py-2 rounded-xl bg-primary-600 text-white text-sm font-semibold inline-flex items-center gap-2 disabled:opacity-50">
            {busy && <Loader2 className="w-4 h-4 animate-spin" />} Thanh toán {formatCurrency(paymentState.total)}
          </button>
        </>
      )}>
      <div className="text-center mb-4">
        <p className="text-sm text-gray-500">Khách cần trả</p>
        <p className="text-3xl font-extrabold text-primary-600">{formatCurrency(paymentState.total)}</p>
      </div>

      <div className="grid grid-cols-3 gap-2 mb-4" role="radiogroup" aria-label="Phương thức thanh toán">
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
              {cashSuggestions(paymentState.total).map((value) => (
                <button key={value} type="button" onClick={() => setCashGiven(value)}
                  className={`text-xs px-3 py-1.5 rounded-full border ${given === value ? 'border-primary-600 bg-primary-50 text-primary-700' : 'border-gray-200 bg-white hover:border-primary-300'}`}>
                  {value === paymentState.total ? 'Đủ tiền' : formatCurrency(value)}
                </button>
              ))}
            </div>
          </>
        )}

        {mode === 'bank_transfer' && renderTransferSection(false)}

        {split && (
          <>
            {PAY_METHODS.map(({ code, label, icon: Icon }) => (
              <div key={code} className="flex items-center gap-3">
                <span className="w-32 shrink-0 inline-flex items-center gap-2 text-sm text-gray-700"><Icon className="w-4 h-4 text-primary-500" /> {label}</span>
                <MoneyInput value={amounts[code]} aria-label={`Số tiền ${label}`} min={0} label={`Số tiền ${label.toLowerCase()}`}
                  onValueChange={(value) => setAmount(code, value)} wrapperClassName="flex-1 min-w-0" className="input-field py-2 text-right font-semibold" />
                {remaining > 0 ? (
                  <button type="button" onClick={() => fillRest(code)}
                    className="w-20 shrink-0 text-xs px-2 py-2 rounded-lg border border-gray-200 text-gray-600 hover:bg-gray-50 whitespace-nowrap">+ Còn lại</button>
                ) : (
                  <span className="w-20 shrink-0 text-[11px] text-center text-gray-400">{typed.includes(code) || !amounts[code] ? '' : 'tự điền'}</span>
                )}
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
            {nonCash > 0 && (
              <div className="rounded-xl border border-gray-100 bg-gray-50/70 p-3">
                {renderTransferSection(true)}
              </div>
            )}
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
          : valid && <p className="text-sm font-semibold text-green-700 inline-flex items-center gap-1.5"><CheckCircle2 className="w-4 h-4" /> Sẵn sàng thanh toán</p>}
        {error && <p className="text-sm text-red-600 bg-red-50 rounded-xl px-3 py-2">{error}</p>}
      </div>
    </Modal>
  );
};

export default PosPaymentModal;
