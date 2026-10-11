import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Banknote, CreditCard, Landmark, Loader2, Minus, PackageX, Plus, Printer, ScanLine, Search, ShoppingCart, Ticket,
  Trash2, UserPlus, UserRound, X,
} from 'lucide-react';
import Modal from '../../components/ui/Modal';
import Notice from '../../components/admin/Notice';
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

const digits = (value) => String(value ?? '').replace(/\D/g, '');
const money = (value) => (value === '' || value == null ? '' : Number(value).toLocaleString('vi-VN'));
const PAY_METHODS = [
  { code: 'cash', label: 'Tiền mặt', icon: Banknote },
  { code: 'bank_transfer', label: 'Chuyển khoản', icon: Landmark },
  { code: 'card_pos', label: 'Thẻ (máy POS)', icon: CreditCard },
];

/** No open shift: the cash in the drawer at the start opens one. */
const OpenShift = ({ onOpened }) => {
  const [cash, setCash] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const open = async (event) => {
    event.preventDefault();
    if (cash === '') {
      setError('Vui lòng nhập tiền mặt đầu ca (có thể là 0)');
      return;
    }
    setBusy(true);
    try {
      onOpened(await posApi.openShift(Number(cash)));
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
        <input id="initialCash" inputMode="numeric" value={money(cash)} autoFocus placeholder="VD: 1.000.000"
          onChange={(event) => { setCash(digits(event.target.value)); setError(''); }} className="input-field py-2.5 text-lg font-semibold" />
        {error && <p className="text-xs text-red-600 mt-1">{error}</p>}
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
  const [actual, setActual] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null);

  useEffect(() => {
    if (!open) return;
    setActual('');
    setNote('');
    setError('');
    setResult(null);
    posApi.getCurrentShift().then((fresh) => fresh && setCurrent(fresh)).catch(() => {});
  }, [open]);

  const expected = Number(current?.expectedCash ?? 0);
  const close = async () => {
    if (actual === '') {
      setError('Vui lòng nhập tiền mặt thực tế');
      return;
    }
    setBusy(true);
    try {
      setResult(await posApi.closeShift(shift.shiftId, Number(actual), note.trim() || null));
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const diff = (result ? Number(result.difference) : actual === '' ? null : Number(actual) - expected);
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
            <input id="actualCash" inputMode="numeric" value={money(actual)} autoFocus
              onChange={(event) => { setActual(digits(event.target.value)); setError(''); }} className="input-field py-2 text-lg font-semibold" />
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
const PaymentModal = ({ open, total, onClose, onPay, busy, error }) => {
  const [amounts, setAmounts] = useState({ cash: '', bank_transfer: '', card_pos: '' });
  const [cashGiven, setCashGiven] = useState('');

  useEffect(() => {
    if (!open) return;
    setAmounts({ cash: String(total), bank_transfer: '', card_pos: '' });
    setCashGiven('');
  }, [open, total]);

  const paid = PAY_METHODS.reduce((sum, method) => sum + Number(amounts[method.code] || 0), 0);
  const remaining = total - paid;
  const cash = Number(amounts.cash || 0);
  const given = cashGiven === '' ? cash : Number(cashGiven);
  const change = given - cash;
  const valid = remaining === 0 && (cash === 0 || given >= cash);

  const setAmount = (code, value) => setAmounts((current) => ({ ...current, [code]: digits(value) }));
  const fillRest = (code) => setAmounts((current) => ({ ...current, [code]: String(Number(current[code] || 0) + remaining) }));

  const pay = () => onPay(PAY_METHODS
    .filter((method) => Number(amounts[method.code] || 0) > 0)
    .map((method) => ({ method: method.code, amount: Number(amounts[method.code]), cashGiven: method.code === 'cash' ? given : null })));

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
            <input inputMode="numeric" value={money(amounts[code])} aria-label={`Số tiền ${label}`}
              onChange={(event) => setAmount(code, event.target.value)} className="input-field py-2 flex-1 text-right font-semibold" />
            <button type="button" onClick={() => fillRest(code)} disabled={remaining <= 0}
              className="text-xs px-2 py-1 rounded-lg border border-gray-200 text-gray-600 hover:bg-gray-50 disabled:opacity-40 whitespace-nowrap">Phần còn lại</button>
          </div>
        ))}
        {cash > 0 && (
          <div className="rounded-2xl bg-gray-50 p-3 space-y-2">
            <div className="flex items-center gap-3">
              <span className="w-36 shrink-0 text-sm text-gray-700">Khách đưa</span>
              <input inputMode="numeric" value={money(cashGiven)} placeholder={money(cash)} aria-label="Tiền khách đưa"
                onChange={(event) => setCashGiven(digits(event.target.value))} className="input-field py-2 flex-1 text-right font-semibold" />
            </div>
            <div className="flex flex-wrap gap-2">
              {[cash, Math.ceil(cash / 50000) * 50000, Math.ceil(cash / 100000) * 100000, Math.ceil(cash / 500000) * 500000]
                .filter((value, index, all) => all.indexOf(value) === index)
                .map((value) => (
                  <button key={value} type="button" onClick={() => setCashGiven(String(value))}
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

/** /staff/pos — the counter: products and stock of the store on the left, the cart, customer, vouchers and payment on the right. */
const StaffPos = () => {
  const { print: printReceipt, status: printStatus, reset: resetPrint } = useReceiptPrinter();
  const { shift, shiftError, setShift, refreshShift } = useStaffShift();
  const [keyword, setKeyword] = useState('');
  const [products, setProducts] = useState([]);
  const [productsLoading, setProductsLoading] = useState(false);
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
  const [notice, setNotice] = useState(null);
  const [paying, setPaying] = useState(false);
  const [payBusy, setPayBusy] = useState(false);
  const [payError, setPayError] = useState('');
  const [receipt, setReceipt] = useState(null);
  const [closing, setClosing] = useState(false);
  const searchRef = useRef(null);

  const loadProducts = useCallback(async (search) => {
    setProductsLoading(true);
    try {
      setProducts(await posApi.getProducts(search || undefined));
    } catch (err) {
      setNotice({ type: 'error', text: err.message });
    } finally {
      setProductsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!shift) return undefined;
    const timer = setTimeout(() => loadProducts(keyword.trim()), 300);
    return () => clearTimeout(timer);
  }, [keyword, shift, loadProducts]);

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
    setNotice(null);
    if (variant.stock <= 0) {
      setNotice({ type: 'error', text: `${variant.sku} đã hết hàng tại cửa hàng` });
      return;
    }
    setCart((current) => {
      const line = current.find((item) => item.variantId === variant.variantId);
      if (line) {
        if (line.quantity >= variant.stock) {
          setNotice({ type: 'error', text: `${variant.sku} chỉ còn ${variant.stock} sản phẩm` });
          return current;
        }
        return current.map((item) => (item.variantId === variant.variantId ? { ...item, quantity: item.quantity + 1 } : item));
      }
      return [...current, { ...variant, productName, quantity: 1 }];
    });
  };

  // Scanner: the code arrives followed by Enter
  const scan = async (event) => {
    if (event.key !== 'Enter' || !keyword.trim()) return;
    event.preventDefault();
    try {
      const variant = await posApi.lookup(keyword.trim());
      const product = products.find((item) => item.variants.some((v) => v.variantId === variant.variantId));
      addVariant(variant, product?.productName || variant.sku);
      setKeyword('');
    } catch (err) {
      setNotice({ type: 'error', text: err.message });
    }
  };

  const changeQuantity = (variantId, delta) => setCart((current) => current
    .map((item) => (item.variantId === variantId ? { ...item, quantity: Math.min(item.stock, item.quantity + delta) } : item))
    .filter((item) => item.quantity > 0));

  // Tự động tìm kiếm & nhận diện thông tin khách hàng khi nhập số điện thoại
  useEffect(() => {
    const trimmed = phone.trim();
    if (!trimmed || trimmed.length < 3) {
      setCustomerSuggestions([]);
      setShowSuggestions(false);
      if (!trimmed) setPhoneMessage('');
      return undefined;
    }
    if (customer && customer.phone === trimmed) {
      return undefined;
    }
    let cancelled = false;
    setSearchingCustomer(true);
    const timer = setTimeout(async () => {
      try {
        const result = await staffCustomerApi.getCustomers({ keyword: trimmed, size: 5 });
        if (cancelled) return;
        const items = result.items || [];
        // Nếu khớp chính xác số điện thoại, tự động chọn khách ngay lập tức
        const exact = items.find((item) => item.phone === trimmed);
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
          if (trimmed.length >= 10) {
            setPhoneMessage('Chưa có khách hàng với số này.');
          }
        }
      } catch (err) {
        if (!cancelled) setPhoneMessage(err.message || 'Lỗi khi tìm khách hàng');
      } finally {
        if (!cancelled) setSearchingCustomer(false);
      }
    }, 200);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [phone, customer]);

  const applyVoucher = (event) => {
    event.preventDefault();
    const code = voucherInput.trim().toUpperCase();
    if (!code || voucherCodes.includes(code)) return;
    if (!customer) {
      setNotice({ type: 'error', text: 'Chọn khách hàng (theo số điện thoại) để áp dụng voucher' });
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
    loadProducts(keyword.trim());
    refreshShift();
    searchRef.current?.focus();
  };

  const pay = async (payments) => {
    setPayBusy(true);
    setPayError('');
    try {
      const detail = await posApi.checkout({
        customerId: customer?.customerId ?? null,
        items: cart.map(({ variantId, quantity }) => ({ variantId, quantity })),
        voucherCodes: quote?.appliedVouchers.map((voucher) => voucher.code) || [],
        payments,
      });
      setPaying(false);
      setReceipt(detail);
      refreshShift();
      // in the desktop app the receipt goes straight to the thermal printer when "Tự in" is on
      printReceipt(detail, 'paid');
    } catch (err) {
      setPayError(err.message);
      if (err.status === 409) loadProducts(keyword.trim());
    } finally {
      setPayBusy(false);
    }
  };

  if (shift === undefined) return <Loading text="Đang kiểm tra ca làm việc..." />;
  if (shiftError && !shift) return <ErrorState title="Không thể bán tại quầy" message={shiftError} onRetry={refreshShift} />;
  if (!shift) return <OpenShift onOpened={setShift} />;

  const rejected = quote?.rejectedVouchers || [];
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
      <Notice notice={notice} onClose={() => setNotice(null)} />

      <div className="grid grid-cols-1 lg:grid-cols-5 gap-4">
        <section className="lg:col-span-3 space-y-3">
          <div className="relative">
            <ScanLine className="w-5 h-5 text-primary-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input ref={searchRef} type="search" value={keyword} autoFocus onChange={(event) => setKeyword(event.target.value)} onKeyDown={scan}
              placeholder="Tìm tên / SKU, hoặc quét mã vạch rồi Enter" aria-label="Tìm sản phẩm hoặc quét mã"
              className="w-full pl-11 pr-3 py-3 bg-white border border-gray-200 rounded-2xl focus:outline-none focus:ring-2 focus:ring-primary-200" />
          </div>
          {productsLoading && !products.length ? <Loading text="Đang tải sản phẩm..." /> : products.length === 0 ? (
            <p className="text-center text-sm text-gray-500 py-12 bg-white rounded-2xl border border-gray-100">Không tìm thấy sản phẩm.</p>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-3">
              {products.map((product) => (
                <button key={product.productId} type="button" onClick={() => setPicked(product)}
                  className={`text-left bg-white rounded-2xl border p-2 hover:border-primary-300 hover:shadow-sm transition ${product.totalStock === 0 ? 'opacity-60' : 'border-gray-100'}`}>
                  <div className="aspect-square rounded-xl bg-pinky-50 overflow-hidden flex items-center justify-center">
                    {product.thumbnailUrl ? <img src={assetUrl(product.thumbnailUrl)} alt="" className="w-full h-full object-cover" loading="lazy" />
                      : <ShoppingCart className="w-8 h-8 text-primary-200" />}
                  </div>
                  <p className="mt-2 text-sm font-medium text-gray-900 line-clamp-2">{product.productName}</p>
                  <p className="text-xs text-primary-600 font-semibold">
                    {formatCurrency(product.minPrice)}{Number(product.maxPrice) !== Number(product.minPrice) ? ` – ${formatCurrency(product.maxPrice)}` : ''}
                  </p>
                  <p className={`text-[11px] ${product.totalStock === 0 ? 'text-red-600' : 'text-gray-500'}`}>
                    {product.totalStock === 0 ? 'Hết hàng tại cửa hàng' : `Còn ${product.totalStock} · ${product.variants.length} biến thể`}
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
              <div className="space-y-1.5 relative">
                <div className="relative flex items-center">
                  <Search className="w-4 h-4 text-gray-400 absolute left-3 pointer-events-none" />
                  <input
                    value={phone}
                    inputMode="tel"
                    maxLength={11}
                    placeholder="SĐT khách (tự động nhận diện)"
                    aria-label="Số điện thoại khách"
                    onChange={(event) => {
                      const val = digits(event.target.value);
                      setPhone(val);
                      if (val.length < 10) setPhoneMessage('');
                    }}
                    onFocus={() => {
                      if (customerSuggestions.length > 0) setShowSuggestions(true);
                    }}
                    className="input-field py-2 pl-9 pr-9 font-mono w-full"
                  />
                  {searchingCustomer && (
                    <span className="absolute right-3 text-primary-500 pointer-events-none">
                      <Loader2 className="w-4 h-4 animate-spin" />
                    </span>
                  )}
                  {!searchingCustomer && phone && (
                    <button
                      type="button"
                      onClick={() => {
                        setPhone('');
                        setPhoneMessage('');
                        setCustomerSuggestions([]);
                        setShowSuggestions(false);
                      }}
                      className="absolute right-3 text-gray-400 hover:text-gray-600"
                      aria-label="Xóa số điện thoại"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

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
                          <p className="font-semibold text-gray-900">{item.fullName}</p>
                          <p className="text-gray-500 font-mono">{item.phone}</p>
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
            <h2 className="font-semibold text-gray-900 mb-2 inline-flex items-center gap-2"><ShoppingCart className="w-4 h-4 text-primary-500" /> Giỏ hàng</h2>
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
                      <div className="flex items-center gap-1">
                        <button type="button" onClick={() => changeQuantity(item.variantId, -1)} className="p-1 rounded-lg border border-gray-200" aria-label="Giảm"><Minus className="w-3.5 h-3.5" /></button>
                        <span className="w-7 text-center font-semibold">{item.quantity}</span>
                        <button type="button" onClick={() => changeQuantity(item.variantId, 1)} disabled={item.quantity >= item.stock}
                          className="p-1 rounded-lg border border-gray-200 disabled:opacity-40" aria-label="Tăng"><Plus className="w-3.5 h-3.5" /></button>
                      </div>
                      <MoneyText value={line?.lineTotal ?? item.price * item.quantity} className="w-24 text-right font-semibold" />
                      <button type="button" onClick={() => changeQuantity(item.variantId, -item.quantity)} className="p-1 text-gray-400 hover:text-red-600" aria-label="Xóa"><Trash2 className="w-4 h-4" /></button>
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
              </button>
            ))}
          </div>
        )}
      </Modal>

      <PaymentModal open={paying} total={total} busy={payBusy} error={payError} onClose={() => setPaying(false)} onPay={pay} />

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
        onSaved={(saved) => { setCreatingCustomer(false); setCustomer(saved); setPhoneMessage(''); }} />

      <CloseShiftModal open={closing} shift={shift} onClose={() => setClosing(false)}
        onClosed={(closed) => { setClosing(false); setShift(null); setNotice({ type: 'success', text: `Đã đóng ca #${closed.shiftId}` }); resetSale(); }} />
    </div>
  );
};

export default StaffPos;
