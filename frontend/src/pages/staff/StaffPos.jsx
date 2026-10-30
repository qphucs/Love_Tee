import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle, Banknote, ChevronDown, ClipboardList, CreditCard, Landmark, Loader2, Maximize2, Minimize2, PackageX, Plus, Printer,
  ShoppingCart, Ticket,
  Trash2, UserPlus, UserRound, X,
} from 'lucide-react';
import Modal from '../../components/ui/Modal';
import { MoneyInput, QuantityStepper } from '../../components/ui/NumberInput';
import SearchBox from '../../components/shared/SearchBox';
import Highlight from '../../components/shared/Highlight';
import useConfirm from '../../hooks/useConfirm';
import useAuth from '../../hooks/useAuth';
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
import { useStaffShift } from '../../layouts/staffShiftContext';

/** "SKU (M / Đen): tồn 6, đang giữ 6, bán 1 sẽ còn 5" (a quote warning of the backend). */
const reservedText = (warning) => `${warning.sku} (${warning.size} / ${warning.color}): tồn ${warning.stock}, đang giữ cho đơn online ${warning.reserved}, bán ${warning.quantity} sẽ còn ${warning.stock - warning.quantity}`;

const PAY_METHODS = [
  { code: 'cash', label: 'Tiền mặt', icon: Banknote },
  { code: 'bank_transfer', label: 'Chuyển khoản', icon: Landmark },
  { code: 'card_pos', label: 'Thẻ (máy POS)', icon: CreditCard },
];

/**
 * Staff only sell: no cash count at the start or the end of a shift. When the seller has no open shift, one is
 * opened silently with 0 initial cash (the backend still needs a shift to attach the counter invoices to).
 */
const AutoOpenShift = ({ onOpened, onRetry }) => {
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    posApi.openShift(0)
      .then((opened) => { if (!cancelled) onOpened(opened); })
      .catch((err) => { if (!cancelled) setError(err.message); });
    return () => { cancelled = true; };
  }, [onOpened, attempt]);

  if (error) return <ErrorState title="Không thể bán tại quầy" message={error} onRetry={() => { setError(''); setAttempt((n) => n + 1); onRetry(); }} />;
  return <Loading text="Đang chuẩn bị quầy bán hàng..." />;
};

/** Payment: several methods may be combined; the total must be exactly the amount due. Cash: change computed. */
const PaymentModal = ({ open, total, method = 'cash', onClose, onPay, busy, error, reservedWarnings = [] }) => {
  // amounts are numbers (null = empty); <MoneyInput> shows them with thousand dots and keeps the caret in place
  const [amounts, setAmounts] = useState({ cash: null, bank_transfer: null, card_pos: null });
  const [cashGiven, setCashGiven] = useState(null);
  const confirm = useConfirm();

  useEffect(() => {
    if (!open) return;
    // the whole amount on the method chosen in the counter panel; the cashier can still split it
    setAmounts({ cash: null, bank_transfer: null, card_pos: null, [method]: total });
    setCashGiven(null);
  }, [open, total, method]);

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

/** localStorage key (+ _<seller email>) of the held sales, so they survive a reload of the counter page. */
const HELD_SALES_KEY = 'lovetee_pos_held_sales';
const readHeldSales = (key) => {
  try {
    const list = JSON.parse(localStorage.getItem(key));
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
};

/** "14:05" of an ISO date. */
const heldTime = (iso) => new Date(iso).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });

/** /staff/pos — the counter: products and the shop stock on the left, the cart, customer, vouchers and payment on the right. */
const StaffPos = () => {
  const { user } = useAuth();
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
  const [voucherCodes, setVoucherCodes] = useState([]);
  const [voucherOptions, setVoucherOptions] = useState([]);
  const [voucherOptionsFor, setVoucherOptionsFor] = useState(null); // customer the options were loaded for
  const [voucherOpen, setVoucherOpen] = useState(false);
  const [quote, setQuote] = useState(null);
  const [quoteError, setQuoteError] = useState('');
  const [paying, setPaying] = useState(false);
  const [payMethod, setPayMethod] = useState('cash'); // chosen before "Thanh toán", filled in the payment box
  // "Phóng to": the counter on the whole screen (browser Fullscreen API; Esc or the button again leaves it)
  const [fullscreen, setFullscreen] = useState(() => Boolean(document.fullscreenElement));
  useEffect(() => {
    const sync = () => setFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', sync);
    return () => document.removeEventListener('fullscreenchange', sync);
  }, []);
  const toggleFullscreen = () => {
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    else document.documentElement.requestFullscreen?.().catch(() => toast.warning('Trình duyệt không cho phóng to toàn màn hình'));
  };
  const [payBusy, setPayBusy] = useState(false);
  const [payError, setPayError] = useState('');
  const [receipt, setReceipt] = useState(null);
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

  // vouchers of "Quản lý voucher" picked from a list instead of typed: for the chosen customer with the discount of
  // this cart; for a walk-in sale the running public ones, shown but not usable until a customer is chosen
  const quoteSubtotal = quote?.subtotal ?? 0;
  const customerId = customer?.customerId ?? null;
  useEffect(() => {
    const controller = new AbortController();
    posApi.getVouchers(customerId, quoteSubtotal, { signal: controller.signal })
      .then((options) => { setVoucherOptions(options || []); setVoucherOptionsFor(customerId); })
      .catch(() => setVoucherOptions([]));
    return () => controller.abort();
  }, [customerId, quoteSubtotal]);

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

  // ---- held sales ("Hoá đơn chờ"): a customer still choosing waits while the next one pays first. A held sale keeps
  // its cart, customer and vouchers; prices and stock are checked again when it is resumed (nothing is reserved).
  const heldKey = `${HELD_SALES_KEY}_${user?.email || 'pos'}`;
  const [heldSales, setHeldSales] = useState(() => readHeldSales(heldKey));
  useEffect(() => {
    try { localStorage.setItem(heldKey, JSON.stringify(heldSales)); } catch { /* storage unavailable: kept for this page only */ }
  }, [heldKey, heldSales]);

  const currentSale = () => ({
    id: `${Date.now()}`,
    heldAt: new Date().toISOString(),
    label: customer?.fullName || 'Khách lẻ',
    cart,
    customer,
    voucherCodes,
  });
  const clearCurrentSale = () => {
    setCart([]);
    setCustomer(null);
    setPhone('');
    setPhoneMessage('');
    setVoucherCodes([]);
    setVoucherOpen(false);
    setQuote(null);
  };

  /** "Tạo hoá đơn mới": the current sale goes to the waiting list, the counter is free for the next customer. */
  const holdSale = () => {
    if (!cart.length) {
      toast.info('Giỏ đang trống: đây đã là hoá đơn mới');
      return;
    }
    const sale = currentSale();
    setHeldSales((list) => [...list, sale]);
    clearCurrentSale();
    toast.success(`Đã đưa hoá đơn của ${sale.label} vào hoá đơn chờ`);
    searchRef.current?.focus();
  };

  /** Back to a waiting sale; the sale being made (if any) takes its place in the waiting list. */
  const resumeSale = (id) => {
    const sale = heldSales.find((item) => item.id === id);
    if (!sale) return;
    const current = cart.length ? currentSale() : null;
    setHeldSales((list) => [...list.filter((item) => item.id !== id), ...(current ? [current] : [])]);
    setCart(sale.cart);
    setCustomer(sale.customer);
    setPhone('');
    setPhoneMessage('');
    setVoucherCodes(sale.voucherCodes || []);
    setVoucherOpen(false);
    setQuote(null);
  };

  const dropHeldSale = async (sale) => {
    const ok = await confirm({
      title: 'Huỷ hoá đơn chờ?',
      message: `Hoá đơn chờ của ${sale.label} (${sale.cart.length} dòng hàng) sẽ bị bỏ. Chưa có gì được ghi nhận nên không ảnh hưởng kho.`,
      confirmText: 'Huỷ hoá đơn chờ',
      tone: 'danger',
    });
    if (ok) setHeldSales((list) => list.filter((item) => item.id !== sale.id));
  };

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

  // "Voucher giảm giá cao nhất" (as in the first project): once per chosen customer, the usable voucher that takes the
  // most off this cart is applied for the cashier; removing it is respected (it is not applied again for that customer)
  const [autoVoucherFor, setAutoVoucherFor] = useState(null);
  useEffect(() => {
    if (!customerId || voucherOptionsFor !== customerId || autoVoucherFor === customerId || voucherCodes.length || !cart.length) return;
    const best = voucherOptions.find((option) => option.recommended && option.eligible && Number(option.discountAmount) > 0);
    if (!best) return;
    setAutoVoucherFor(customerId);
    setVoucherCodes([best.code]);
    toast.info(`Đã tự áp ${best.code}: giảm nhiều nhất cho khách này (-${formatCurrency(best.discountAmount)})`);
  }, [customerId, voucherOptionsFor, autoVoucherFor, voucherCodes.length, cart.length, voucherOptions, toast]);

  // one discount voucher per order (free-shipping ones do not exist at the counter): picking another one replaces it
  const chooseVoucher = (code) => {
    setVoucherOpen(false);
    setVoucherCodes([code]);
  };
  const usableVouchers = voucherOptions.filter((option) => option.eligible && !voucherCodes.includes(option.code)).length;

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
      if (heldSales.length) toast.info(`Còn ${heldSales.length} hoá đơn chờ: bấm vào để thanh toán tiếp`);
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
  if (!shift) return <AutoOpenShift onOpened={setShift} onRetry={refreshShift} />;

  const rejected = quote?.rejectedVouchers || [];
  const reservedWarnings = quote?.reservedWarnings || [];
  const total = Number(quote?.total ?? 0);

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 lg:grid-cols-5 gap-4">
        <section className="lg:col-span-3 space-y-3">
          <div className="flex gap-2">
            <SearchBox ref={searchRef} value={keyword} autoFocus onChange={setKeyword} onSubmit={scan}
              onClear={() => setKeyword('')} pending={productsLoading || keyword.trim() !== searchedKeyword}
              onCompositionStart={() => setComposing(true)} onCompositionEnd={(event) => { setComposing(false); setKeyword(event.currentTarget.value); }}
              placeholder="Tìm theo tên, SKU, mã vạch… (quét mã rồi Enter)" ariaLabel="Tìm sản phẩm hoặc quét mã" className="flex-1 min-w-0" />
            <button type="button" onClick={toggleFullscreen} title={fullscreen ? 'Thu nhỏ (Esc)' : 'Phóng to toàn màn hình'}
              className="shrink-0 px-3 rounded-xl border border-gray-200 bg-white text-sm font-medium text-gray-700 hover:bg-gray-50 inline-flex items-center gap-1.5">
              {fullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
              <span className="hidden sm:inline">{fullscreen ? 'Thu nhỏ' : 'Phóng to'}</span>
            </button>
          </div>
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

        <section className="lg:col-span-2 bg-white rounded-2xl border border-gray-100 self-start lg:sticky lg:top-0 divide-y divide-gray-100">
          <div className="p-4">
            <div className="flex items-center justify-between gap-2 mb-3">
              <h2 className="text-sm font-semibold text-gray-900 inline-flex items-center gap-2">
                <ClipboardList className="w-4 h-4 text-primary-500" /> Hoá đơn chờ
                {heldSales.length > 0 && <span className="min-w-5 h-5 inline-flex items-center justify-center text-[11px] font-bold text-white bg-primary-600 rounded-full px-1.5">{heldSales.length}</span>}
              </h2>
              <button type="button" onClick={holdSale} title="Giữ hoá đơn đang bán, quầy trống cho khách tiếp theo"
                className="h-8 text-xs font-semibold px-3 rounded-lg bg-gray-900 text-white hover:bg-gray-700 inline-flex items-center gap-1">
                <Plus className="w-3.5 h-3.5" /> Tạo hoá đơn mới
              </button>
            </div>
            {heldSales.length === 0 ? (
              <p className="text-xs text-gray-400 leading-relaxed">Khách chọn lâu? Bấm "Tạo hoá đơn mới" để giữ hoá đơn này, thanh toán cho khách sau trước.</p>
            ) : (
              <ul className="grid grid-cols-2 gap-2">
                {heldSales.map((sale, index) => (
                  <li key={sale.id} className="flex items-stretch min-w-0 bg-amber-50 border border-amber-200 rounded-xl text-xs">
                    <button type="button" onClick={() => resumeSale(sale.id)} title="Mở lại hoá đơn chờ này"
                      className="flex-1 min-w-0 px-3 py-2 text-left hover:bg-amber-100 rounded-l-xl">
                      <span className="block font-semibold text-gray-900 truncate">#{index + 1} · {sale.label}</span>
                      <span className="block text-gray-500 truncate">{sale.cart.reduce((sum, item) => sum + item.quantity, 0)} SP · chờ từ {heldTime(sale.heldAt)}</span>
                    </button>
                    <button type="button" onClick={() => dropHeldSale(sale)} aria-label={`Huỷ hoá đơn chờ của ${sale.label}`}
                      className="px-2 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-r-xl"><X className="w-3.5 h-3.5" /></button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="p-4">
            <h2 className="text-sm font-semibold text-gray-900 mb-3 inline-flex items-center gap-2"><UserRound className="w-4 h-4 text-primary-500" /> Khách hàng</h2>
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

          <div className="p-4">
            <div className="flex items-center justify-between mb-2">
              <h2 className="text-sm font-semibold text-gray-900 inline-flex items-center gap-2"><ShoppingCart className="w-4 h-4 text-primary-500" /> Giỏ hàng
                {cart.length > 0 && <span className="text-xs font-normal text-gray-400">({cart.reduce((sum, item) => sum + item.quantity, 0)} sản phẩm)</span>}
              </h2>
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

          <div className="p-4 space-y-3">
            <div className="relative">
              <button type="button" onClick={() => setVoucherOpen((open) => !open)}
                aria-expanded={voucherOpen} aria-haspopup="listbox"
                className="w-full input-field py-2 pl-9 pr-8 text-left text-sm relative">
                <Ticket className="w-4 h-4 text-primary-400 absolute left-3 top-1/2 -translate-y-1/2" />
                {!customer ? `Voucher (${voucherOptions.length}) · chọn khách để áp dụng`
                  : !cart.length ? 'Thêm sản phẩm để áp dụng voucher'
                    : voucherCodes.length ? `Đổi voucher (${usableVouchers} mã khác dùng được)`
                      : usableVouchers > 0 ? `Chọn voucher (${usableVouchers} dùng được)` : 'Không có voucher dùng được'}
                <ChevronDown className="w-4 h-4 text-gray-400 absolute right-3 top-1/2 -translate-y-1/2" />
              </button>
              {voucherOpen && (
                <ul role="listbox" aria-label="Voucher của khách"
                  className="absolute z-20 mt-1 w-full max-h-72 overflow-y-auto bg-white border border-gray-200 rounded-xl shadow-lg py-1">
                  {voucherOptions.length === 0 && <li className="px-3 py-2 text-sm text-gray-500">Không có voucher nào đang chạy.</li>}
                  {[...voucherOptions].sort((a, b) => Number(b.eligible) - Number(a.eligible)).map((option) => {
                    const chosen = voucherCodes.includes(option.code);
                    return (
                      <li key={option.code}>
                        <button type="button" role="option" aria-selected={chosen} disabled={!option.eligible || chosen}
                          onClick={() => chooseVoucher(option.code)}
                          className="w-full text-left px-3 py-2 hover:bg-gray-50 disabled:hover:bg-white disabled:cursor-not-allowed flex justify-between gap-3">
                          <span className={`min-w-0 ${option.eligible ? '' : 'opacity-50'}`}>
                            <span className="font-mono font-semibold text-sm">{option.code}</span>
                            {option.recommended && option.eligible && <span className="ml-1.5 text-[10px] font-semibold text-primary-600">Giảm nhiều nhất</span>}
                            <span className="block text-xs text-gray-500 truncate">{option.title || option.summary}</span>
                          </span>
                          <span className="text-xs text-right shrink-0">
                            {chosen ? <span className="text-gray-400">Đang dùng</span>
                              : option.eligible ? (
                                <span className="font-semibold text-green-600">
                                  {voucherCodes.length ? 'Đổi sang · ' : ''}-{formatCurrency(option.discountAmount)}
                                </span>
                              )
                                : <span className="text-gray-400">{option.reason}</span>}
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
            {voucherCodes.map((code) => {
              const applied = quote?.appliedVouchers.find((voucher) => voucher.code === code);
              const refused = rejected.find((voucher) => voucher.code === code);
              return (
                <div key={code} className={`text-xs px-3 py-2 rounded-lg flex justify-between items-center gap-2 ${refused ? 'bg-red-50 text-red-700' : 'bg-green-50 text-green-800'}`}>
                  <span className="inline-flex items-center gap-1.5 min-w-0">
                    <Ticket className="w-3.5 h-3.5 shrink-0" />
                    <strong className="font-mono">{code}</strong>
                    <span className="truncate">{refused ? `· ${refused.message}` : applied ? 'đang áp dụng' : 'đang tính...'}</span>
                  </span>
                  <span className="inline-flex items-center gap-2 shrink-0">
                    {applied && !refused && <strong>-{formatCurrency(applied.discountAmount)}</strong>}
                    <button type="button" onClick={() => setVoucherCodes((current) => current.filter((item) => item !== code))} aria-label={`Gỡ ${code}`}
                      className="p-0.5 rounded hover:bg-black/5"><X className="w-3.5 h-3.5" /></button>
                  </span>
                </div>
              );
            })}

            <dl className="text-sm space-y-1.5 bg-gray-50 rounded-xl p-3">
              <div className="flex justify-between"><dt className="text-gray-500">Tạm tính</dt><dd className="font-medium"><MoneyText value={quote?.subtotal ?? 0} /></dd></div>
              <div className="flex justify-between text-green-600"><dt>Giảm giá</dt><dd className="font-medium">-<MoneyText value={quote?.discount ?? 0} /></dd></div>
              <div className="flex justify-between items-baseline pt-1.5 border-t border-gray-200 text-lg font-bold"><dt>Khách cần trả</dt><dd className="text-primary-600 text-xl"><MoneyText value={total} /></dd></div>
            </dl>
          {quoteError && <p className="text-sm text-red-600">{quoteError}</p>}
          {reservedWarnings.length > 0 && (
            <div className="text-xs rounded-xl bg-amber-50 text-amber-800 p-3 space-y-1" role="status">
              <p className="font-semibold inline-flex items-center gap-1"><AlertTriangle className="w-3.5 h-3.5" /> Bán lấn vào hàng đang giữ cho đơn online</p>
              {reservedWarnings.map((warning) => <p key={warning.variantId}>{reservedText(warning)}</p>)}
              <p>Đơn online chờ xác nhận có thể không đủ hàng. Khi thanh toán bạn cần xác nhận lại.</p>
            </div>
          )}
          <div>
            <p className="text-xs font-medium text-gray-500 mb-1.5">Phương thức thanh toán</p>
            <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="Phương thức thanh toán">
              {PAY_METHODS.map(({ code, label, icon: Icon }) => (
                <button key={code} type="button" role="radio" aria-checked={payMethod === code} onClick={() => setPayMethod(code)}
                  className={`h-11 rounded-xl border text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition ${payMethod === code
                    ? 'border-primary-600 bg-primary-50 text-primary-700 ring-1 ring-primary-600'
                    : 'border-gray-200 text-gray-600 hover:border-gray-300 hover:bg-gray-50'}`}>
                  <Icon className="w-4 h-4" /> {label.replace(' (máy POS)', '')}
                </button>
              ))}
            </div>
          </div>
          <button type="button" disabled={!cart.length || !quote || Boolean(quoteError) || rejected.length > 0}
            onClick={() => { setPayError(''); setPaying(true); }}
            className="btn-primary w-full py-3 text-base disabled:opacity-50">
            Thanh toán{cart.length > 0 && quote ? ` · ${formatCurrency(total)}` : ''}
          </button>
          {rejected.length > 0 && <p className="text-xs text-red-600">Gỡ các voucher không dùng được trước khi thanh toán.</p>}
          </div>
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

      <PaymentModal open={paying} total={total} method={payMethod} busy={payBusy} error={payError} onClose={() => setPaying(false)} onPay={pay}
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


    </div>
  );
};

export default StaffPos;
