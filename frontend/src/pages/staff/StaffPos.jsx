import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle, Banknote, CreditCard, Landmark, Loader2, PackageX, Printer, ShoppingCart, Ticket,
  Trash2, UserPlus, UserRound, X,
} from 'lucide-react';
import Modal from '../../components/ui/Modal';
import { MoneyInput, QuantityStepper } from '../../components/ui/NumberInput';
import SearchBox from '../../components/shared/SearchBox';
import Highlight from '../../components/shared/Highlight';
import useConfirm from '../../hooks/useConfirm';
import useToast from '../../hooks/useToast';
import { SEARCH_DEBOUNCE_MS } from '../../hooks/useListQuery';
import Loading from '../../components/shared/Loading';
import ErrorState from '../../components/shared/ErrorState';
import MoneyText from '../../components/shared/MoneyText';
import Receipt from '../../components/invoices/Receipt';
import useReceiptPrinter, { PrintStatus } from '../../components/invoices/useReceiptPrinter';
import { CustomerFormModal } from '../../components/customers/CustomerBoard';
import { posApi, staffCustomerApi } from '../../services/storeApi';
import { assetUrl } from '../../services/apiClient';
import { formatCurrency } from '../../utils/formatCurrency';
import { formatDateTime } from '../../utils/formatDate';
import { useStaffShift } from '../../layouts/staffShiftContext';

/** "SKU (M / Đen): tồn 6, đang giữ 6, bán 1 sẽ còn 5" (a quote warning of the backend). */
const reservedText = (warning) => `${warning.sku} (${warning.size} / ${warning.color}): tồn ${warning.stock}, đang giữ cho đơn online ${warning.reserved}, bán ${warning.quantity} sẽ còn ${warning.stock - warning.quantity}`;

const PAY_METHODS = [
  { code: 'cash', label: 'Tiền mặt', icon: Banknote },
  { code: 'bank_transfer', label: 'Chuyển khoản', icon: Landmark },
  { code: 'card_pos', label: 'Thẻ (máy POS)', icon: CreditCard },
];

/** No open shift: the cash in the drawer at the start opens one. */
const OpenShift = ({ onOpened }) => {
  const [cash, setCash] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const toast = useToast();

  const open = async (event) => {
    event.preventDefault();
    if (cash === null) {
      setError('Vui lòng nhập tiền mặt đầu ca (có thể là 0)');
      return;
    }
    setBusy(true);
    try {
      const opened = await posApi.openShift(cash);
      toast.success(`Đã mở ca #${opened.shiftId} với ${formatCurrency(cash)} tiền đầu ca`);
      onOpened(opened);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={open} className="max-w-md mx-auto mt-10 bg-white rounded-3xl border border-pink-100 shadow-sm p-8 text-center space-y-4">
      <span className="mx-auto w-14 h-14 rounded-full bg-pinky-100 text-primary-600 flex items-center justify-center"><Banknote className="w-7 h-7" /></span>
      <h2 className="text-xl font-bold text-gray-900">Mở ca bán hàng</h2>
      <p className="text-sm text-gray-500">Đếm tiền mặt trong két và nhập số tiền đầu ca. Mỗi nhân viên chỉ có một ca đang mở.</p>
      <div className="text-left">
        <label htmlFor="initialCash" className="block text-sm font-medium text-gray-700 mb-1">Tiền mặt đầu ca (₫)</label>
        <MoneyInput id="initialCash" value={cash} autoFocus placeholder="VD: 1.000.000" min={0} label="Tiền đầu ca"
          onValueChange={(value) => { setCash(value); setError(''); }} error={error} className="input-field py-2.5 text-lg font-semibold" />
      </div>
      <button type="submit" disabled={busy} className="btn-primary w-full py-3 inline-flex items-center justify-center gap-2 disabled:opacity-60">
        {busy && <Loader2 className="w-4 h-4 animate-spin" />} Mở ca
      </button>
    </form>
  );
};

/** Closing: expected cash from the server, counted cash and a note; the difference is shown before and after. */
const CloseShiftModal = ({ open, shift, onClose, onClosed }) => {
  const [current, setCurrent] = useState(shift);
  const [actual, setActual] = useState(null);
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null);
  const confirm = useConfirm();

  useEffect(() => {
    if (!open) return;
    setActual(null);
    setNote('');
    setError('');
    setResult(null);
    posApi.getCurrentShift().then((fresh) => fresh && setCurrent(fresh)).catch(() => {});
  }, [open]);

  const expected = Number(current?.expectedCash ?? 0);
  const close = async () => {
    if (actual === null) {
      setError('Vui lòng nhập tiền mặt thực tế');
      return;
    }
    const difference = actual - expected;
    setBusy(true);
    let closed = null;
    const ok = await confirm({
      title: `Đóng ca #${shift.shiftId}?`,
      message: 'Sau khi đóng ca không bán thêm được trong ca này.',
      details: [
        `Tiền mặt dự kiến: ${formatCurrency(expected)}`,
        `Tiền mặt thực tế: ${formatCurrency(actual)}`,
        `Chênh lệch: ${difference > 0 ? '+' : ''}${formatCurrency(difference)}`,
      ],
      confirmText: 'Đóng ca',
      tone: difference === 0 ? 'warning' : 'danger',
      onConfirm: async () => { closed = await posApi.closeShift(shift.shiftId, actual, note.trim() || null); },
    });
    setBusy(false);
    if (ok) setResult(closed);
  };

  const diff = (result ? Number(result.difference) : actual === null ? null : actual - expected);
  return (
    <Modal open={open} size="sm" title={result ? `Đã đóng ca #${result.shiftId}` : `Đóng ca #${shift?.shiftId}`}
      onClose={result ? () => onClosed(result) : onClose} closeDisabled={busy}
      footer={result ? (
        <button type="button" onClick={() => onClosed(result)} className="px-4 py-2 rounded-xl bg-primary-600 text-white text-sm">Xong</button>
      ) : (
        <>
          <button type="button" onClick={onClose} disabled={busy} className="px-4 py-2 rounded-xl border border-gray-200 text-sm">Hủy</button>
          <button type="button" onClick={close} disabled={busy} className="px-4 py-2 rounded-xl bg-red-600 text-white text-sm font-medium inline-flex items-center gap-2 disabled:opacity-60">
            {busy && <Loader2 className="w-4 h-4 animate-spin" />} Đóng ca
          </button>
        </>
      )}>
      <dl className="text-sm space-y-1.5">
        <div className="flex justify-between"><dt className="text-gray-500">Mở lúc</dt><dd>{formatDateTime(current?.openedAt)}</dd></div>
        <div className="flex justify-between"><dt className="text-gray-500">Tiền đầu ca</dt><dd><MoneyText value={current?.initialCash} /></dd></div>
        <div className="flex justify-between"><dt className="text-gray-500">Tiền mặt thu trong ca</dt><dd><MoneyText value={current?.cashSales} /></dd></div>
        <div className="flex justify-between"><dt className="text-gray-500">Số hóa đơn / doanh thu</dt><dd>{current?.invoiceCount} · <MoneyText value={current?.totalSales} /></dd></div>
        <div className="flex justify-between font-semibold text-base pt-1 border-t border-gray-100"><dt>Tiền mặt dự kiến</dt><dd><MoneyText value={result ? result.expectedCash : expected} /></dd></div>
      </dl>
      {result ? (
        <div className="mt-3 text-sm space-y-1">
          <div className="flex justify-between"><span className="text-gray-500">Tiền mặt thực tế</span><MoneyText value={result.actualCash} /></div>
          <div className={`flex justify-between font-semibold ${diff === 0 ? 'text-emerald-600' : 'text-red-600'}`}>
            <span>Chênh lệch</span><span>{diff > 0 ? '+' : ''}{formatCurrency(diff)}</span>
          </div>
        </div>
      ) : (
        <div className="mt-4 space-y-3 text-sm">
          <div>
            <label htmlFor="actualCash" className="block text-gray-700 mb-1">Tiền mặt thực tế trong két *</label>
            <MoneyInput id="actualCash" value={actual} autoFocus min={0} label="Tiền mặt thực tế"
              onValueChange={(value) => { setActual(value); setError(''); }} className="input-field py-2 text-lg font-semibold" />
            {diff !== null && (
              <p className={`text-xs mt-1 ${diff === 0 ? 'text-emerald-600' : 'text-red-600'}`}>Chênh lệch: {diff > 0 ? '+' : ''}{formatCurrency(diff)}</p>
            )}
          </div>
          <div>
            <label htmlFor="closeNote" className="block text-gray-700 mb-1">Ghi chú</label>
            <textarea id="closeNote" rows={2} maxLength={1000} value={note} onChange={(event) => setNote(event.target.value)} className="input-field resize-y" />
          </div>
          {error && <p className="text-xs text-red-600">{error}</p>}
        </div>
      )}
    </Modal>
  );
};

/** Payment: several methods may be combined; the total must be exactly the amount due. Cash: change computed. */
const PaymentModal = ({ open, total, onClose, onPay, busy, error, reservedWarnings = [] }) => {
  // amounts are numbers (null = empty); <MoneyInput> shows them with thousand dots and keeps the caret in place
  const [amounts, setAmounts] = useState({ cash: null, bank_transfer: null, card_pos: null });
  const [cashGiven, setCashGiven] = useState(null);
  const confirm = useConfirm();

  useEffect(() => {
    if (!open) return;
    setAmounts({ cash: total, bank_transfer: null, card_pos: null });
    setCashGiven(null);
  }, [open, total]);

  const paid = PAY_METHODS.reduce((sum, method) => sum + (amounts[method.code] || 0), 0);
  const remaining = total - paid;
  const cash = amounts.cash || 0;
  const given = cashGiven === null ? cash : cashGiven;
  const change = given - cash;
  const valid = remaining === 0 && (cash === 0 || given >= cash);

  const setAmount = (code, value) => setAmounts((current) => ({ ...current, [code]: value }));
  const fillRest = (code) => setAmounts((current) => ({ ...current, [code]: (current[code] || 0) + remaining }));

  /** "Xác nhận thanh toán": the box repeats the total, the methods and the change; the sale runs inside it. */
  const pay = async () => {
    const payments = PAY_METHODS
      .filter((method) => (amounts[method.code] || 0) > 0)
      .map((method) => ({ method: method.code, label: method.label, amount: amounts[method.code], cashGiven: method.code === 'cash' ? given : null }));
    const lendsReserved = reservedWarnings.length > 0;
    await confirm({
      title: lendsReserved ? 'Bán cả hàng đang giữ cho đơn online?' : 'Xác nhận thanh toán?',
      message: lendsReserved
        ? `Khách cần trả ${formatCurrency(total)}. Sau khi bán, tồn kho sẽ ít hơn số đang giữ cho đơn online chờ xác nhận.`
        : `Khách cần trả ${formatCurrency(total)}.`,
      details: [
        ...reservedWarnings.map(reservedText),
        ...payments.map((payment) => `${payment.label}: ${formatCurrency(payment.amount)}`),
        cash > 0 && `Khách đưa ${formatCurrency(given)}, tiền thừa trả khách ${formatCurrency(change)}`,
      ].filter(Boolean),
      confirmText: lendsReserved ? 'Vẫn bán và thanh toán' : 'Xác nhận thanh toán',
      tone: lendsReserved ? 'warning' : 'default',
      onConfirm: () => onPay(payments.map(({ method, amount, cashGiven: givenCash }) => ({ method, amount, cashGiven: givenCash })), lendsReserved),
    });
  };

  return (
    <Modal open={open} size="md" title="Thanh toán" onClose={onClose} closeDisabled={busy}
      footer={(
        <>
          <button type="button" onClick={onClose} disabled={busy} className="px-4 py-2 rounded-xl border border-gray-200 text-sm">Quay lại</button>
          <button type="button" onClick={pay} disabled={busy || !valid}
            className="px-5 py-2 rounded-xl bg-primary-600 text-white text-sm font-semibold inline-flex items-center gap-2 disabled:opacity-50">
            {busy && <Loader2 className="w-4 h-4 animate-spin" />} Xác nhận thanh toán
          </button>
        </>
      )}>
      <div className="text-center mb-4">
        <p className="text-sm text-gray-500">Khách cần trả</p>
        <p className="text-3xl font-extrabold text-primary-600">{formatCurrency(total)}</p>
      </div>
      <div className="space-y-3">
        {PAY_METHODS.map(({ code, label, icon: Icon }) => (
          <div key={code} className="flex items-center gap-3">
            <span className="w-36 shrink-0 inline-flex items-center gap-2 text-sm text-gray-700"><Icon className="w-4 h-4 text-primary-500" /> {label}</span>
            <MoneyInput value={amounts[code]} aria-label={`Số tiền ${label}`} min={0} label={`Số tiền ${label.toLowerCase()}`}
              onValueChange={(value) => setAmount(code, value)} wrapperClassName="flex-1 min-w-0" className="input-field py-2 text-right font-semibold" />
            <button type="button" onClick={() => fillRest(code)} disabled={remaining <= 0}
              className="text-xs px-2 py-1 rounded-lg border border-gray-200 text-gray-600 hover:bg-gray-50 disabled:opacity-40 whitespace-nowrap">Phần còn lại</button>
          </div>
        ))}
        {cash > 0 && (
          <div className="rounded-2xl bg-gray-50 p-3 space-y-2">
            <div className="flex items-center gap-3">
              <span className="w-36 shrink-0 text-sm text-gray-700">Khách đưa</span>
              <MoneyInput value={cashGiven} placeholder={formatCurrency(cash)} aria-label="Tiền khách đưa" min={0} label="Tiền khách đưa"
                onValueChange={setCashGiven} wrapperClassName="flex-1 min-w-0" className="input-field py-2 text-right font-semibold" />
            </div>
            <div className="flex flex-wrap gap-2">
              {[cash, Math.ceil(cash / 50000) * 50000, Math.ceil(cash / 100000) * 100000, Math.ceil(cash / 500000) * 500000]
                .filter((value, index, all) => all.indexOf(value) === index)
                .map((value) => (
                  <button key={value} type="button" onClick={() => setCashGiven(value)}
                    className="text-xs px-2.5 py-1 rounded-full bg-white border border-gray-200 hover:border-primary-300">{formatCurrency(value)}</button>
                ))}
            </div>
            <p className={`text-sm font-semibold ${change < 0 ? 'text-red-600' : 'text-emerald-700'}`}>
              {change < 0 ? `Khách đưa thiếu ${formatCurrency(-change)}` : `Tiền thừa trả khách: ${formatCurrency(change)}`}
            </p>
          </div>
        )}
        <p className={`text-sm font-semibold ${remaining === 0 ? 'text-emerald-700' : 'text-amber-700'}`}>
          {remaining === 0 ? 'Đã đủ số tiền phải trả' : remaining > 0 ? `Còn thiếu ${formatCurrency(remaining)}` : `Thừa ${formatCurrency(-remaining)} so với số phải trả`}
        </p>
        {error && <p className="text-sm text-red-600 bg-red-50 rounded-xl px-3 py-2">{error}</p>}
      </div>
    </Modal>
  );
};

/** /staff/pos — the counter: products and the shop stock on the left, the cart, customer, vouchers and payment on the right. */
const StaffPos = () => {
  const { print: printReceipt, status: printStatus, reset: resetPrint } = useReceiptPrinter();
  const { shift, shiftError, setShift, refreshShift, setPosCartCount } = useStaffShift();
  const toast = useToast();
  const confirm = useConfirm();
  const [keyword, setKeyword] = useState('');
  const [composing, setComposing] = useState(false);
  const [searchedKeyword, setSearchedKeyword] = useState('');
  const [products, setProducts] = useState([]);
  const [productsLoading, setProductsLoading] = useState(false);
  const [reloadProductsKey, setReloadProductsKey] = useState(0);
  const [picked, setPicked] = useState(null); // product whose variants are shown
  const [cart, setCart] = useState([]);
  const [customer, setCustomer] = useState(null);
  const [phone, setPhone] = useState('');
  const [phoneMessage, setPhoneMessage] = useState('');
  const [searchingCustomer, setSearchingCustomer] = useState(false);
  const [customerSuggestions, setCustomerSuggestions] = useState([]);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [creatingCustomer, setCreatingCustomer] = useState(false);
  const [voucherInput, setVoucherInput] = useState('');
  const [voucherCodes, setVoucherCodes] = useState([]);
  const [quote, setQuote] = useState(null);
  const [quoteError, setQuoteError] = useState('');
  const [paying, setPaying] = useState(false);
  const [payBusy, setPayBusy] = useState(false);
  const [payError, setPayError] = useState('');
  const [receipt, setReceipt] = useState(null);
  const [closing, setClosing] = useState(false);
  const searchRef = useRef(null);

  const loadProducts = useCallback(() => setReloadProductsKey((key) => key + 1), []);

  // products: 300 ms after the last key (never during an IME composition), the previous request cancelled
  const hasShift = Boolean(shift);
  useEffect(() => {
    if (!hasShift || composing) return undefined;
    const search = keyword.trim();
    const controller = new AbortController();
    const timer = setTimeout(() => {
      setProductsLoading(true);
      posApi.getProducts(search || undefined, { signal: controller.signal })
        .then((items) => { setProducts(items); setSearchedKeyword(search); })
        .catch(() => {})
        .finally(() => { if (!controller.signal.aborted) setProductsLoading(false); });
    }, SEARCH_DEBOUNCE_MS);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [keyword, hasShift, composing, reloadProductsKey]);

  // the logout box of the staff layout warns about the items not paid yet
  useEffect(() => {
    setPosCartCount(cart.reduce((sum, item) => sum + item.quantity, 0));
  }, [cart, setPosCartCount]);
  useEffect(() => () => setPosCartCount(0), [setPosCartCount]);

  // prices, vouchers and totals always come from the backend
  useEffect(() => {
    if (!cart.length) {
      setQuote(null);
      setQuoteError('');
      return undefined;
    }
    let cancelled = false;
    const timer = setTimeout(() => {
      posApi.quote({ customerId: customer?.customerId ?? null, items: cart.map(({ variantId, quantity }) => ({ variantId, quantity })), voucherCodes })
        .then((result) => { if (!cancelled) { setQuote(result); setQuoteError(''); } })
        .catch((err) => { if (!cancelled) setQuoteError(err.message); });
    }, 250);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [cart, customer, voucherCodes]);

  const addVariant = (variant, productName) => {
    if (variant.stock <= 0) {
      toast.warning(`${variant.sku} đã hết hàng`);
      return;
    }
    const line = cart.find((item) => item.variantId === variant.variantId);
    if (line && line.quantity >= variant.stock) {
      toast.warning(`${variant.sku} chỉ còn ${variant.stock} sản phẩm`);
      return;
    }
    setCart((current) => (current.some((item) => item.variantId === variant.variantId)
      ? current.map((item) => (item.variantId === variant.variantId ? { ...item, quantity: item.quantity + 1 } : item))
      : [...current, { ...variant, productName, quantity: 1 }]));
  };

  // Scanner: the code arrives followed by Enter
  const scan = async () => {
    const code = keyword.trim();
    if (!code) return;
    try {
      const variant = await posApi.lookup(code, { silent: true });
      const product = products.find((item) => item.variants.some((v) => v.variantId === variant.variantId));
      addVariant(variant, product?.productName || variant.sku);
      setKeyword('');
    } catch (err) {
      // not a barcode / SKU: the list below already shows the products matching the text
      if (err.status !== 404) toast.error(err.message);
    }
  };

  /** Typed or +/- quantity of a cart line (at most the stock on hand). */
  const setQuantity = (variantId, quantity) => setCart((current) => current
    .map((item) => (item.variantId === variantId ? { ...item, quantity: Math.min(item.stock, quantity) } : item))
    .filter((item) => item.quantity > 0));
  const removeLine = (variantId) => setCart((current) => current.filter((item) => item.variantId !== variantId));

  const clearCart = async () => {
    const units = cart.reduce((sum, item) => sum + item.quantity, 0);
    const ok = await confirm({
      title: 'Xoá cả giỏ đang bán?',
      message: `${cart.length} dòng, ${units} sản phẩm sẽ bị bỏ khỏi giỏ. Voucher đã nhập cũng bị gỡ.`,
      confirmText: 'Xoá giỏ hàng',
      tone: 'danger',
    });
    if (!ok) return;
    setCart([]);
    setVoucherCodes([]);
    toast.info('Đã xoá giỏ hàng đang bán');
  };

  // Tự động tìm kiếm & nhận diện thông tin khách hàng khi nhập số điện thoại
  useEffect(() => {
    const trimmed = phone.trim();
    const digitsOnly = /^[\d\s.-]+$/.test(trimmed);
    const phoneDigits = digitsOnly ? trimmed.replace(/\D/g, '') : '';
    if (!trimmed || trimmed.length < 3) {
      setCustomerSuggestions([]);
      setShowSuggestions(false);
      if (!trimmed) setPhoneMessage('');
      return undefined;
    }
    if (customer && customer.phone === phoneDigits) {
      return undefined;
    }
    let cancelled = false;
    const controller = new AbortController();
    setSearchingCustomer(true);
    const timer = setTimeout(async () => {
      try {
        const result = await staffCustomerApi.getCustomers({ keyword: trimmed, size: 5 }, { signal: controller.signal });
        if (cancelled) return;
        const items = result.items || [];
        // the exact phone number selects the customer at once
        const exact = phoneDigits.length >= 10 ? items.find((item) => item.phone === phoneDigits) : null;
        if (exact) {
          setCustomer(exact);
          setPhone('');
          setPhoneMessage('');
          setCustomerSuggestions([]);
          setShowSuggestions(false);
        } else if (items.length > 0) {
          setCustomerSuggestions(items);
          setShowSuggestions(true);
          setPhoneMessage('');
        } else {
          setCustomerSuggestions([]);
          setShowSuggestions(false);
          setPhoneMessage(phoneDigits.length >= 10 ? 'Chưa có khách hàng với số này.' : `Không tìm thấy kết quả cho "${trimmed}"`);
        }
      } catch (err) {
        if (!cancelled && !err?.aborted) setPhoneMessage(err.message || 'Lỗi khi tìm khách hàng');
      } finally {
        if (!cancelled) setSearchingCustomer(false);
      }
    }, SEARCH_DEBOUNCE_MS);

    return () => {
      cancelled = true;
      clearTimeout(timer);
      controller.abort();
    };
  }, [phone, customer]);

  const applyVoucher = (event) => {
    event.preventDefault();
    const code = voucherInput.trim().toUpperCase();
    if (!code || voucherCodes.includes(code)) return;
    if (!customer) {
      toast.warning('Chọn khách hàng (theo số điện thoại) để áp dụng voucher');
      return;
    }
    setVoucherCodes((current) => [...current, code]);
    setVoucherInput('');
  };

  const resetSale = () => {
    resetPrint();
    setCart([]);
    setCustomer(null);
    setPhone('');
    setPhoneMessage('');
    setVoucherCodes([]);
    setQuote(null);
    setReceipt(null);
    loadProducts();
    refreshShift();
    searchRef.current?.focus();
  };

  /** confirmReserved: the seller confirmed selling goods held for pending online orders. */
  const pay = async (payments, confirmReserved = false) => {
    setPayBusy(true);
    setPayError('');
    try {
      const detail = await posApi.checkout({
        customerId: customer?.customerId ?? null,
        items: cart.map(({ variantId, quantity }) => ({ variantId, quantity })),
        voucherCodes: quote?.appliedVouchers.map((voucher) => voucher.code) || [],
        payments,
        confirmReserved,
      });
      setPaying(false);
      setReceipt(detail);
      toast.success(`Thanh toán thành công ${detail?.invoice?.invoiceCode || ''}`.trim());
      refreshShift();
      // in the desktop app the receipt goes straight to the thermal printer when "Tự in" is on
      printReceipt(detail, 'paid');
    } catch (err) {
      setPayError(err.message);
      if (err.status === 409) loadProducts();
      // the confirmation box stays open with the error
      throw err;
    } finally {
      setPayBusy(false);
    }
  };

  if (shift === undefined) return <Loading text="Đang kiểm tra ca làm việc..." />;
  if (shiftError && !shift) return <ErrorState title="Không thể bán tại quầy" message={shiftError} onRetry={refreshShift} />;
  if (!shift) return <OpenShift onOpened={setShift} />;

  const rejected = quote?.rejectedVouchers || [];
  const reservedWarnings = quote?.reservedWarnings || [];
  const total = Number(quote?.total ?? 0);

  return (
    <div className="space-y-4">
      <div className="bg-white rounded-2xl border border-gray-100 p-4 flex flex-col md:flex-row md:items-center justify-between gap-3 text-sm">
        <div className="flex flex-wrap gap-x-6 gap-y-1 text-gray-600">
          <span>Ca <strong className="text-gray-900">#{shift.shiftId}</strong> · mở {formatDateTime(shift.openedAt)}</span>
          <span>Đầu ca <MoneyText value={shift.initialCash} className="font-semibold text-gray-900" /></span>
          <span>Tiền mặt thu <MoneyText value={shift.cashSales} className="font-semibold text-gray-900" /></span>
          <span>Dự kiến trong két <MoneyText value={shift.expectedCash} className="font-semibold text-primary-600" /></span>
          <span>{shift.invoiceCount} hóa đơn</span>
        </div>
        <button type="button" onClick={() => setClosing(true)} className="px-4 py-2 rounded-xl border border-red-200 text-red-600 hover:bg-red-50 font-medium">Đóng ca</button>
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-5 gap-4">
        <section className="lg:col-span-3 space-y-3">
          <SearchBox ref={searchRef} value={keyword} autoFocus onChange={setKeyword} onSubmit={scan}
            onClear={() => setKeyword('')} pending={productsLoading || keyword.trim() !== searchedKeyword}
            onCompositionStart={() => setComposing(true)} onCompositionEnd={(event) => { setComposing(false); setKeyword(event.currentTarget.value); }}
            placeholder="Tìm theo tên, SKU, mã vạch… (quét mã rồi Enter)" ariaLabel="Tìm sản phẩm hoặc quét mã" />
          {productsLoading && !products.length ? <Loading text="Đang tải sản phẩm..." /> : products.length === 0 ? (
            <p className="text-center text-sm text-gray-500 py-12 bg-white rounded-2xl border border-gray-100">
              {searchedKeyword ? `Không tìm thấy kết quả cho "${searchedKeyword}"` : 'Không tìm thấy sản phẩm.'}
            </p>
          ) : (
            <div className={`grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-3 ${productsLoading ? 'opacity-60' : ''}`}>
              {products.map((product) => (
                <button key={product.productId} type="button" onClick={() => setPicked(product)}
                  className={`text-left bg-white rounded-2xl border p-2 hover:border-primary-300 hover:shadow-sm transition ${product.totalStock === 0 ? 'opacity-60' : 'border-gray-100'}`}>
                  <div className="aspect-square rounded-xl bg-pinky-50 overflow-hidden flex items-center justify-center">
                    {product.thumbnailUrl ? <img src={assetUrl(product.thumbnailUrl)} alt="" className="w-full h-full object-cover" loading="lazy" />
                      : <ShoppingCart className="w-8 h-8 text-primary-200" />}
                  </div>
                  <p className="mt-2 text-sm font-medium text-gray-900 line-clamp-2"><Highlight text={product.productName} keyword={searchedKeyword} /></p>
                  <p className="text-xs text-primary-600 font-semibold">
                    {formatCurrency(product.minPrice)}{Number(product.maxPrice) !== Number(product.minPrice) ? ` – ${formatCurrency(product.maxPrice)}` : ''}
                  </p>
                  <p className={`text-[11px] ${product.totalStock === 0 ? 'text-red-600' : 'text-gray-500'}`}>
                    {product.totalStock === 0 ? 'Hết hàng' : `Còn ${product.totalStock} · ${product.variants.length} biến thể`}
                  </p>
                </button>
              ))}
            </div>
          )}
        </section>

        <section className="lg:col-span-2 bg-white rounded-2xl border border-gray-100 p-4 space-y-4 self-start lg:sticky lg:top-0">
          <div>
            <h2 className="font-semibold text-gray-900 mb-2 inline-flex items-center gap-2"><UserRound className="w-4 h-4 text-primary-500" /> Khách hàng</h2>
            {customer ? (
              <div className="flex items-center justify-between gap-2 bg-pinky-50 rounded-xl px-3 py-2 text-sm">
                <div>
                  <p className="font-semibold text-gray-900">{customer.fullName}</p>
                  <p className="text-xs text-gray-600">{customer.customerCode} · {customer.phone} · {customer.totalPoints} điểm</p>
                </div>
                <button type="button" onClick={() => { setCustomer(null); setPhone(''); setPhoneMessage(''); setCustomerSuggestions([]); setVoucherCodes([]); }} className="p-1 text-gray-400 hover:text-red-600" aria-label="Bỏ chọn khách"><X className="w-4 h-4" /></button>
              </div>
            ) : (
              <div className="space-y-1.5 relative" onFocus={() => { if (customerSuggestions.length > 0) setShowSuggestions(true); }}>
                <SearchBox value={phone} size="sm" pending={searchingCustomer}
                  onChange={(value) => { setPhone(value); setPhoneMessage(''); }} onSubmit={() => {}}
                  onClear={() => { setPhone(''); setPhoneMessage(''); setCustomerSuggestions([]); setShowSuggestions(false); }}
                  placeholder="Tìm khách theo SĐT, tên, mã khách…" ariaLabel="Tìm khách hàng" />

                {showSuggestions && customerSuggestions.length > 0 && (
                  <div className="absolute z-30 left-0 right-0 top-10 bg-white rounded-xl shadow-lg border border-gray-100 py-1 max-h-48 overflow-y-auto">
                    {customerSuggestions.map((item) => (
                      <button
                        key={item.customerId}
                        type="button"
                        onClick={() => {
                          setCustomer(item);
                          setPhone('');
                          setPhoneMessage('');
                          setCustomerSuggestions([]);
                          setShowSuggestions(false);
                        }}
                        className="w-full text-left px-3 py-2 hover:bg-pinky-50 flex items-center justify-between text-xs transition-colors border-b border-gray-50 last:border-0"
                      >
                        <div>
                          <p className="font-semibold text-gray-900"><Highlight text={item.fullName} keyword={phone} /></p>
                          <p className="text-gray-500 font-mono"><Highlight text={item.phone} keyword={phone} /> · <Highlight text={item.customerCode} keyword={phone} /></p>
                        </div>
                        <span className="text-primary-600 font-semibold">{item.totalPoints ?? 0} điểm</span>
                      </button>
                    ))}
                  </div>
                )}

                {phoneMessage && (
                  <p className="text-xs text-gray-600">
                    {phoneMessage}{' '}
                    {phoneMessage.startsWith('Chưa có') && (
                      <button
                        type="button"
                        onClick={() => setCreatingCustomer(true)}
                        className="text-primary-600 font-semibold inline-flex items-center gap-1 hover:underline"
                      >
                        <UserPlus className="w-3.5 h-3.5" /> Tạo khách mới
                      </button>
                    )}
                  </p>
                )}
                {!phoneMessage && !showSuggestions && <p className="text-xs text-gray-400">Đang bán cho: Khách lẻ</p>}
              </div>
            )}
          </div>

          <div>
            <div className="flex items-center justify-between mb-2">
              <h2 className="font-semibold text-gray-900 inline-flex items-center gap-2"><ShoppingCart className="w-4 h-4 text-primary-500" /> Giỏ hàng</h2>
              {cart.length > 0 && (
                <button type="button" onClick={clearCart} className="text-xs text-gray-500 hover:text-red-600 inline-flex items-center gap-1">
                  <Trash2 className="w-3.5 h-3.5" /> Xoá giỏ
                </button>
              )}
            </div>
            {cart.length === 0 ? <p className="text-sm text-gray-500 py-6 text-center">Chọn sản phẩm hoặc quét mã vạch để thêm.</p> : (
              <ul className="divide-y divide-gray-100 max-h-72 overflow-y-auto">
                {cart.map((item) => {
                  const line = quote?.lines.find((quoted) => quoted.variantId === item.variantId);
                  return (
                    <li key={item.variantId} className="py-2 flex items-center gap-2 text-sm">
                      <div className="flex-1 min-w-0">
                        <p className="font-medium text-gray-900 truncate">{item.productName}</p>
                        <p className="text-xs text-gray-500">{item.size} / {item.color} · <span className="font-mono">{item.sku}</span> · còn {item.stock}</p>
                      </div>
                      <QuantityStepper value={item.quantity} min={1} max={item.stock} size="sm" label={`Số lượng ${item.sku}`}
                        onCommit={(quantity) => setQuantity(item.variantId, quantity)} />
                      <MoneyText value={line?.lineTotal ?? item.price * item.quantity} className="w-24 text-right font-semibold" />
                      <button type="button" onClick={() => removeLine(item.variantId)} className="p-1 text-gray-400 hover:text-red-600" aria-label={`Bỏ ${item.sku} khỏi giỏ`}><Trash2 className="w-4 h-4" /></button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          <form onSubmit={applyVoucher}>
            <div className="flex gap-2">
              <div className="relative flex-1">
                <Ticket className="w-4 h-4 text-primary-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input value={voucherInput} onChange={(event) => setVoucherInput(event.target.value)} placeholder="Mã voucher" aria-label="Mã voucher"
                  className="input-field py-2 pl-9 uppercase font-mono" />
              </div>
              <button type="submit" className="px-3 rounded-xl bg-gray-900 text-white text-sm">Áp dụng</button>
            </div>
            {voucherCodes.map((code) => {
              const applied = quote?.appliedVouchers.find((voucher) => voucher.code === code);
              const refused = rejected.find((voucher) => voucher.code === code);
              return (
                <div key={code} className={`mt-1.5 text-xs px-2 py-1 rounded-md flex justify-between items-center ${refused ? 'bg-red-50 text-red-700' : 'bg-pinky-50 text-primary-700'}`}>
                  <span><strong className="font-mono">{code}</strong> {refused ? `· ${refused.message}` : applied ? `-${formatCurrency(applied.discountAmount)}` : '...'}</span>
                  <button type="button" onClick={() => setVoucherCodes((current) => current.filter((item) => item !== code))} aria-label={`Gỡ ${code}`}><X className="w-3.5 h-3.5" /></button>
                </div>
              );
            })}
          </form>

          <dl className="text-sm space-y-1.5 border-t border-gray-100 pt-3">
            <div className="flex justify-between"><dt className="text-gray-500">Tạm tính</dt><dd><MoneyText value={quote?.subtotal ?? 0} /></dd></div>
            <div className="flex justify-between text-green-600"><dt>Giảm giá</dt><dd>-<MoneyText value={quote?.discount ?? 0} /></dd></div>
            <div className="flex justify-between text-lg font-bold"><dt>Khách cần trả</dt><dd className="text-primary-600"><MoneyText value={total} /></dd></div>
          </dl>
          {quoteError && <p className="text-sm text-red-600">{quoteError}</p>}
          {reservedWarnings.length > 0 && (
            <div className="text-xs rounded-xl bg-amber-50 text-amber-800 p-3 space-y-1" role="status">
              <p className="font-semibold inline-flex items-center gap-1"><AlertTriangle className="w-3.5 h-3.5" /> Bán lấn vào hàng đang giữ cho đơn online</p>
              {reservedWarnings.map((warning) => <p key={warning.variantId}>{reservedText(warning)}</p>)}
              <p>Đơn online chờ xác nhận có thể không đủ hàng. Khi thanh toán bạn cần xác nhận lại.</p>
            </div>
          )}
          <button type="button" disabled={!cart.length || !quote || Boolean(quoteError) || rejected.length > 0}
            onClick={() => { setPayError(''); setPaying(true); }}
            className="btn-primary w-full py-3 text-base disabled:opacity-50">
            Thanh toán
          </button>
          {rejected.length > 0 && <p className="text-xs text-red-600">Gỡ các voucher không dùng được trước khi thanh toán.</p>}
        </section>
      </div>

      <Modal open={Boolean(picked)} size="md" title={picked?.productName || ''} onClose={() => setPicked(null)}
        footer={<button type="button" onClick={() => setPicked(null)} className="px-4 py-2 rounded-xl border border-gray-200 text-sm">Xong</button>}>
        {picked && (
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            {picked.variants.map((variant) => (
              <button key={variant.variantId} type="button" disabled={variant.stock === 0} onClick={() => addVariant(variant, picked.productName)}
                className="text-left rounded-xl border border-gray-200 p-3 hover:border-primary-300 disabled:opacity-50 disabled:cursor-not-allowed">
                <p className="font-semibold text-gray-900">{variant.size} · {variant.color}</p>
                <p className="text-xs font-mono text-gray-500">{variant.sku}</p>
                <p className="text-sm text-primary-600 font-semibold">{formatCurrency(variant.price)}</p>
                <p className={`text-xs ${variant.stock === 0 ? 'text-red-600 inline-flex items-center gap-1' : 'text-gray-500'}`}>
                  {variant.stock === 0 ? <><PackageX className="w-3.5 h-3.5" /> Hết hàng</> : `Còn ${variant.stock}`}
                </p>
                {variant.reserved > 0 && (
                  <p className="text-[11px] text-amber-700" title="Đang giữ cho đơn online chờ xác nhận">Đang giữ {variant.reserved} cho đơn online</p>
                )}
              </button>
            ))}
          </div>
        )}
      </Modal>

      <PaymentModal open={paying} total={total} busy={payBusy} error={payError} onClose={() => setPaying(false)} onPay={pay}
        reservedWarnings={reservedWarnings} />

      <Modal open={Boolean(receipt)} size="sm" title="Thanh toán thành công" onClose={resetSale}
        footer={(
          <>
            <button type="button" onClick={() => printReceipt(receipt)} disabled={printStatus?.busy}
              className="px-4 py-2 rounded-xl border border-gray-200 text-sm inline-flex items-center gap-2 disabled:opacity-50">
              <Printer className="w-4 h-4" /> {printStatus?.error || printStatus?.ok ? 'In lại' : 'In hóa đơn'}
            </button>
            <button type="button" onClick={resetSale} className="px-4 py-2 rounded-xl bg-primary-600 text-white text-sm font-semibold">Đơn mới</button>
          </>
        )}>
        {receipt && <Receipt detail={receipt} />}
        <PrintStatus status={printStatus} />
      </Modal>

      <CustomerFormModal open={creatingCustomer} api={staffCustomerApi} initialPhone={phone} onClose={() => setCreatingCustomer(false)}
        onSaved={(saved) => { setCreatingCustomer(false); setCustomer(saved); setPhoneMessage(''); toast.success(`Đã thêm khách hàng ${saved.customerCode} · ${saved.fullName}`); }} />

      <CloseShiftModal open={closing} shift={shift} onClose={() => setClosing(false)}
        onClosed={(closed) => { setClosing(false); setShift(null); toast.success(`Đã đóng ca #${closed.shiftId}`); resetSale(); }} />
    </div>
  );
};

export default StaffPos;
