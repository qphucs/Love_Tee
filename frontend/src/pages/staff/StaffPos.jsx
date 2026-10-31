import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertTriangle, ChevronDown, LockKeyhole, Maximize2, RotateCcw, Minimize2, PackageX, Plus, Printer,
  ShoppingCart, Ticket,
  Trash2, UserPlus, UserRound, X,
} from 'lucide-react';
import Modal from '../../components/ui/Modal';
import { QuantityStepper } from '../../components/ui/NumberInput';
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
import PosPaymentModal from '../../components/pos/PosPaymentModal';
import CoupleInsight from '../../components/pos/CoupleInsight';
import ReturnModal from '../../components/pos/ReturnModal';
import { CloseShiftModal, OpenShiftForm, ShiftReportModal } from '../../components/pos/ShiftDialogs';
import { formatDateTime } from '../../utils/formatDate';
import { PAY_METHODS } from '../../components/pos/payMethods';
import { posApi, staffCustomerApi } from '../../services/storeApi';
import { assetUrl } from '../../services/apiClient';
import { formatCurrency } from '../../utils/formatCurrency';
import { useStaffShift } from '../../layouts/staffShiftContext';

/** "SKU (M / Đen): tồn 6, đang giữ 6, bán 1 sẽ còn 5" (a quote warning of the backend). */
const reservedText = (warning) => `${warning.sku} (${warning.size} / ${warning.color}): tồn ${warning.stock}, đang giữ cho đơn online ${warning.reserved}, bán ${warning.quantity} sẽ còn ${warning.stock - warning.quantity}`;




/**
 * Sale tabs ("Đơn 1 | Đơn 2 | +"): several customers served at once, each tab with its own cart, customer and voucher.
 * Kept in localStorage (+ _<seller email>) so they survive a reload; prices and stock are quoted again on each switch.
 */
const TABS_KEY = 'lovetee_pos_tabs';
const OLD_HELD_SALES_KEY = 'lovetee_pos_held_sales';
const MAX_TABS = 10;
const newTabOf = (no) => ({ id: `${Date.now()}-${no}`, no, cart: [], customer: null, voucherCodes: [] });
const readTabs = (email) => {
  try {
    const saved = JSON.parse(localStorage.getItem(`${TABS_KEY}_${email}`));
    if (Array.isArray(saved?.tabs) && saved.tabs.length) {
      const activeId = saved.tabs.some((tab) => tab.id === saved.activeId) ? saved.activeId : saved.tabs[0].id;
      return { tabs: saved.tabs, activeId };
    }
    // the held sales of the previous version become tabs after an empty one
    const held = JSON.parse(localStorage.getItem(`${OLD_HELD_SALES_KEY}_${email}`));
    localStorage.removeItem(`${OLD_HELD_SALES_KEY}_${email}`);
    const tabs = [newTabOf(1), ...(Array.isArray(held) ? held : []).slice(0, MAX_TABS - 1)
      .map((sale, index) => ({ id: sale.id, no: index + 2, cart: sale.cart || [], customer: sale.customer || null, voucherCodes: sale.voucherCodes || [] }))];
    return { tabs, activeId: tabs[0].id };
  } catch {
    const tab = newTabOf(1);
    return { tabs: [tab], activeId: tab.id };
  }
};
const unitsOf = (cart) => cart.reduce((sum, item) => sum + item.quantity, 0);

/** /staff/pos — the counter: products and the shop stock on the left, the cart, customer, vouchers and payment on the right. */
const StaffPos = () => {
  const { user } = useAuth();
  const tabsKey = `${TABS_KEY}_${user?.email || 'pos'}`;
  const [initial] = useState(() => readTabs(user?.email || 'pos'));
  const initialTab = initial.tabs.find((tab) => tab.id === initial.activeId);
  const [tabs, setTabs] = useState(initial.tabs); // the active tab's data lives in cart / customer / voucherCodes
  const [activeId, setActiveId] = useState(initial.activeId);
  const { print: printReceipt, status: printStatus, reset: resetPrint } = useReceiptPrinter();
  const { shift, shiftError, setShift, refreshShift, setPosCartCount } = useStaffShift();
  const toast = useToast();
  const navigate = useNavigate();
  const confirm = useConfirm();
  const [keyword, setKeyword] = useState('');
  const [composing, setComposing] = useState(false);
  const [searchedKeyword, setSearchedKeyword] = useState('');
  const [products, setProducts] = useState([]);
  const [productsLoading, setProductsLoading] = useState(false);
  const [reloadProductsKey, setReloadProductsKey] = useState(0);
  const [picked, setPicked] = useState(null); // product whose variants are shown
  const [cart, setCart] = useState(initialTab.cart);
  const [customer, setCustomer] = useState(initialTab.customer);
  const [phone, setPhone] = useState('');
  const [phoneMessage, setPhoneMessage] = useState('');
  const [searchingCustomer, setSearchingCustomer] = useState(false);
  const [customerSuggestions, setCustomerSuggestions] = useState([]);
  const [showSuggestions, setShowSuggestions] = useState(false);
  // "Khách quen": the 3 customers who spent the most, offered as soon as the customer box is clicked
  const [regulars, setRegulars] = useState([]);
  const [showRegulars, setShowRegulars] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    staffCustomerApi.getCustomers({ sort: 'spent,desc', status: 'active', size: 3 }, { signal: controller.signal, silent: true })
      .then((result) => setRegulars((result?.items || []).filter((item) => item.orderCount > 0)))
      .catch(() => {});
    return () => controller.abort();
  }, []);
  // the chosen customer's couple (partner, love days, next milestone) and the sizes both of them buy, so the seller
  // can congratulate them and suggest the right size for "Mua cho người ấy"
  const [insight, setInsight] = useState(null);
  const insightCustomerId = customer?.customerId ?? null;
  useEffect(() => {
    setInsight(null);
    if (!insightCustomerId) return undefined;
    let cancelled = false;
    staffCustomerApi.getCustomer(insightCustomerId)
      .then((detail) => { if (!cancelled) setInsight(detail); })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [insightCustomerId]);
  // the variant picker marks the size the customer buys most and the one their partner buys most
  const sizeTags = (size) => [
    insight?.usualSizes?.[0]?.size === size && 'Size khách',
    insight?.couple?.status === 'active' && insight.couple.partnerSizes?.[0]?.size === size && 'Size người ấy',
  ].filter(Boolean);
  const [creatingCustomer, setCreatingCustomer] = useState(false);
  const [voucherCodes, setVoucherCodes] = useState(initialTab.voucherCodes || []);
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

  // every tab with the active one's live data: what is saved and what the tab bar shows
  const liveTabs = tabs.map((tab) => (tab.id === activeId ? { ...tab, cart, customer, voucherCodes } : tab));
  const liveTabsJson = JSON.stringify({ tabs: liveTabs, activeId });
  useEffect(() => {
    try { localStorage.setItem(tabsKey, liveTabsJson); } catch { /* storage unavailable: kept for this page only */ }
  }, [tabsKey, liveTabsJson]);

  // the logout box of the staff layout warns about the items not paid yet (all tabs)
  const unpaidUnits = liveTabs.reduce((sum, tab) => sum + unitsOf(tab.cart), 0);
  useEffect(() => {
    setPosCartCount(unpaidUnits);
  }, [unpaidUnits, setPosCartCount]);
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

  // ---- sale tabs: nothing is reserved while a tab waits; prices and stock are quoted again when it is shown
  /** Shows a tab: its cart, customer and voucher become the sale being made. */
  const showTab = (tab) => {
    setActiveId(tab.id);
    setCart(tab.cart);
    setCustomer(tab.customer);
    setVoucherCodes(tab.voucherCodes || []);
    setPhone('');
    setPhoneMessage('');
    setCustomerSuggestions([]);
    setShowSuggestions(false);
    setVoucherOpen(false);
    setQuote(null);
  };

  const switchTab = (id) => {
    if (id === activeId) return;
    const target = liveTabs.find((tab) => tab.id === id);
    if (!target) return;
    setTabs(liveTabs);
    showTab(target);
  };

  /** "+": a new empty sale for the next customer; the current one stays in its tab. */
  const addTab = () => {
    if (tabs.length >= MAX_TABS) {
      toast.warning(`Tối đa ${MAX_TABS} đơn cùng lúc: thanh toán hoặc đóng bớt một đơn`);
      return;
    }
    const tab = newTabOf(Math.max(...tabs.map((item) => item.no)) + 1);
    setTabs([...liveTabs, tab]);
    showTab(tab);
    searchRef.current?.focus();
  };

  /** Removes a tab (paid or dropped); the neighbour on the left is shown, a new empty one when it was the last. */
  const removeTab = (id) => {
    const index = liveTabs.findIndex((tab) => tab.id === id);
    let remaining = liveTabs.filter((tab) => tab.id !== id);
    if (!remaining.length) remaining = [newTabOf(1)];
    setTabs(remaining);
    if (id === activeId) showTab(remaining[Math.max(0, index - 1)]);
  };

  const closeTab = async (tab) => {
    if (tab.cart.length) {
      const ok = await confirm({
        title: `Đóng Đơn ${tab.no}?`,
        message: `${tab.customer?.fullName || 'Khách lẻ'}: ${unitsOf(tab.cart)} sản phẩm chưa thanh toán sẽ bị bỏ. Chưa có gì được ghi nhận nên không ảnh hưởng tồn.`,
        confirmText: 'Đóng đơn',
        tone: 'danger',
      });
      if (!ok) return;
    }
    removeTab(tab.id);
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
    if (!trimmed) {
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

  /** After a payment: the paid tab is closed, the next waiting one (or a new empty one) is shown. */
  const resetSale = () => {
    resetPrint();
    removeTab(activeId);
    setReceipt(null);
    loadProducts();
    refreshShift();
    searchRef.current?.focus();
  };

  // ---- đổi / trả: the return changes the stock and the drawer, so the products and the shift are read again
  const [returning, setReturning] = useState(false);
  const [exchangeReceipt, setExchangeReceipt] = useState(null); // new invoice of an exchange, for its receipt
  const returnDone = ({ returned, exchangeInvoice }) => {
    setReturning(false);
    const refund = Number(returned.refundAmount);
    toast.success(`${returned.returnCode}: nhận lại hàng ${formatCurrency(returned.returnedValue)}${refund > 0
      ? `, hoàn khách ${formatCurrency(refund)} (${returned.refundMethod === 'cash' ? 'tiền mặt' : 'chuyển khoản'})` : ''}`);
    if (exchangeInvoice) setExchangeReceipt(exchangeInvoice);
    loadProducts();
    refreshShift();
  };

  // ---- closing the shift: the figures are read again first (sales of other tabs, refunds), unpaid tabs block it
  const [closingShift, setClosingShift] = useState(false);
  const [closedShift, setClosedShift] = useState(null); // report of the shift just closed
  const unpaidTabs = liveTabs.filter((tab) => tab.cart.length > 0).length;
  const startClosingShift = async () => {
    await refreshShift();
    setClosingShift(true);
  };
  const shiftClosed = (closed) => {
    setClosingShift(false);
    setClosedShift(closed);
    setShift(null);
    toast.success(`Đã chốt ca #${closed.shiftId}`);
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
      if (tabs.length > 1) toast.info(`Còn ${tabs.length - 1} đơn đang chờ ở các tab phía trên`);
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
  // no open shift: the seller counts the drawer and opens one (the report of the shift just closed stays on screen)
  if (!shift) {
    return (
      <>
        <OpenShiftForm onOpened={(opened) => { setShift(opened); toast.success(`Đã mở ca #${opened.shiftId}`); }} />
        {closedShift && <ShiftReportModal shift={closedShift} onClose={() => setClosedShift(null)} />}
      </>
    );
  }

  const rejected = quote?.rejectedVouchers || [];
  const reservedWarnings = quote?.reservedWarnings || [];
  const total = Number(quote?.total ?? 0);

  return (
    <div className="space-y-4">
      {/* one screen, no page scroll on a computer: header 4rem + main padding 3rem; each column scrolls inside itself */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 lg:h-[calc(100dvh-7rem)]">
        <section className="lg:col-span-6 xl:col-span-7 flex flex-col gap-3 min-h-0">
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
            <button type="button" onClick={() => setReturning(true)} title="Khách mang hàng đã mua tới đổi size / màu hoặc trả lại"
              className="shrink-0 px-3 rounded-xl border border-gray-200 bg-white text-sm font-medium text-gray-700 hover:bg-gray-50 inline-flex items-center gap-1.5">
              <RotateCcw className="w-4 h-4" /> <span className="hidden sm:inline">Đổi / trả</span>
            </button>
            <button type="button" onClick={startClosingShift}
              title={`Ca #${shift.shiftId} mở lúc ${formatDateTime(shift.openedAt, { seconds: false })} · ${shift.invoiceCount} hoá đơn · tiền mặt phải có ${formatCurrency(shift.expectedCash)}`}
              className="shrink-0 px-3 rounded-xl border border-gray-200 bg-white text-sm font-medium text-gray-700 hover:bg-gray-50 inline-flex items-center gap-1.5">
              <LockKeyhole className="w-4 h-4" /> <span className="hidden sm:inline">Chốt ca</span>
            </button>
          </div>
          {productsLoading && !products.length ? <Loading text="Đang tải sản phẩm..." /> : products.length === 0 ? (
            <p className="text-center text-sm text-gray-500 py-12 bg-white rounded-2xl border border-gray-100">
              {searchedKeyword ? `Không tìm thấy kết quả cho "${searchedKeyword}"` : 'Không tìm thấy sản phẩm.'}
            </p>
          ) : (
            <div className={`grid grid-cols-2 sm:grid-cols-3 gap-3 content-start lg:flex-1 lg:min-h-0 lg:overflow-y-auto lg:pr-1 ${productsLoading ? 'opacity-60' : ''}`}>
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

        <section className="lg:col-span-6 xl:col-span-5 bg-white rounded-2xl border border-gray-100 min-h-0 flex flex-col overflow-hidden">
          <div className="shrink-0 flex items-end gap-1 px-2 pt-2 bg-gray-50 border-b border-gray-200 overflow-x-auto" role="tablist" aria-label="Các đơn đang bán">
            {liveTabs.map((tab) => {
              const active = tab.id === activeId;
              const units = unitsOf(tab.cart);
              return (
                <div key={tab.id} role="presentation"
                  className={`group shrink-0 flex items-center max-w-[11rem] rounded-t-xl border border-b-0 text-xs ${active
                    ? 'bg-white border-gray-200 text-gray-900 -mb-px pb-px'
                    : 'bg-gray-100 border-transparent text-gray-600 hover:bg-gray-200'}`}>
                  <button type="button" role="tab" aria-selected={active} onClick={() => switchTab(tab.id)}
                    title={tab.customer?.fullName || 'Khách lẻ'} className="min-w-0 pl-3 pr-1 py-2 text-left">
                    <span className={`block font-semibold truncate ${active ? 'text-primary-600' : ''}`}>
                      Đơn {tab.no}{units > 0 && <span className="font-normal text-gray-500"> · {units} SP</span>}
                    </span>
                    {tab.customer && <span className="block text-[11px] text-gray-500 truncate">{tab.customer.fullName}</span>}
                  </button>
                  <button type="button" onClick={() => closeTab(tab)} aria-label={`Đóng Đơn ${tab.no}`} title="Đóng đơn"
                    className="p-1 mr-1 rounded text-gray-400 hover:text-red-600 hover:bg-red-50"><X className="w-3.5 h-3.5" /></button>
                </div>
              );
            })}
            <button type="button" onClick={addTab} aria-label="Thêm đơn mới" title="Thêm đơn mới cho khách tiếp theo"
              className="shrink-0 mb-1 ml-1 w-8 h-8 inline-flex items-center justify-center rounded-lg text-gray-600 hover:bg-gray-200">
              <Plus className="w-4 h-4" />
            </button>
          </div>
          <div className="flex-1 min-h-0 overflow-y-auto divide-y divide-gray-100">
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
            ) : null}
            {customer && <CoupleInsight customer={customer} insight={insight} />}
            {customer ? null : (
              <div className="space-y-1.5 relative"
                onFocus={() => { if (customerSuggestions.length > 0) setShowSuggestions(true); setShowRegulars(true); }}
                onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) setShowRegulars(false); }}>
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
                          {item.partnerName && <p className="text-rose-600">❤ {item.partnerName} · {item.loveDays} ngày</p>}
                        </div>
                        <span className="text-primary-600 font-semibold">{item.totalPoints ?? 0} điểm</span>
                      </button>
                    ))}
                  </div>
                )}

                {showRegulars && !phone.trim() && regulars.length > 0 && (
                  <div className="absolute z-30 left-0 right-0 top-10 bg-white rounded-xl shadow-lg border border-gray-100 py-1">
                    <p className="px-3 pt-1.5 pb-1 text-[11px] font-semibold uppercase tracking-wide text-gray-400">Khách quen · mua nhiều nhất</p>
                    {regulars.map((item, index) => (
                      <button key={item.customerId} type="button"
                        onClick={() => { setCustomer(item); setPhone(''); setPhoneMessage(''); setShowRegulars(false); }}
                        className="w-full text-left px-3 py-2 hover:bg-pinky-50 flex items-center justify-between gap-3 text-xs border-b border-gray-50 last:border-0">
                        <span className="flex items-center gap-2 min-w-0">
                          <span className="w-5 h-5 shrink-0 rounded-full bg-primary-600 text-white text-[10px] font-bold flex items-center justify-center">{index + 1}</span>
                          <span className="min-w-0">
                            <span className="block font-semibold text-gray-900 truncate">{item.fullName}</span>
                            <span className="block text-gray-500 font-mono">{item.phone} · {item.customerCode}</span>
                          </span>
                        </span>
                        <span className="text-right shrink-0">
                          <span className="block font-semibold text-primary-600">{formatCurrency(item.totalSpent)}</span>
                          <span className="block text-gray-500">{item.orderCount} đơn</span>
                        </span>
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
              <ul className="divide-y divide-gray-100 max-h-72 overflow-y-auto lg:max-h-none lg:overflow-visible">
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
          </div>

          <div className="shrink-0 p-4 space-y-3 border-t border-gray-200 bg-gray-50/60 shadow-[0_-4px_12px_-6px_rgba(0,0,0,0.08)]">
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
                  className="absolute z-30 bottom-full mb-1 w-full max-h-80 overflow-y-auto bg-white border border-gray-200 rounded-xl shadow-xl py-1">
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

            <dl className="text-sm space-y-1 bg-white border border-gray-100 rounded-xl px-3 py-2.5">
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
                {sizeTags(variant.size).map((tag) => (
                  <span key={tag} className="inline-block mr-1 text-[10px] font-semibold text-rose-700 bg-rose-50 rounded px-1.5">{tag}</span>
                ))}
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

      {returning && <ReturnModal onClose={() => setReturning(false)} onDone={returnDone} />}
      <Modal open={Boolean(exchangeReceipt)} size="sm" title="Đổi hàng xong" onClose={() => setExchangeReceipt(null)}
        footer={(
          <>
            <button type="button" onClick={() => printReceipt(exchangeReceipt)} className="px-4 py-2 rounded-xl border border-gray-200 text-sm inline-flex items-center gap-2">
              <Printer className="w-4 h-4" /> In hoá đơn đổi
            </button>
            <button type="button" onClick={() => setExchangeReceipt(null)} className="px-4 py-2 rounded-xl bg-primary-600 text-white text-sm font-semibold">Xong</button>
          </>
        )}>
        {exchangeReceipt && <Receipt detail={exchangeReceipt} />}
      </Modal>
      {closingShift && <CloseShiftModal shift={shift} unpaidTabs={unpaidTabs} onClose={() => setClosingShift(false)} onClosed={shiftClosed} />}

      <PosPaymentModal open={paying} reservedText={reservedText} total={total} method={payMethod} busy={payBusy} error={payError} onClose={() => setPaying(false)} onPay={pay}
        reservedWarnings={reservedWarnings} />

      <Modal open={Boolean(receipt)} size="sm" title="Thanh toán thành công" onClose={resetSale}
        footer={(
          <>
            <button type="button" onClick={() => printReceipt(receipt)} disabled={printStatus?.busy}
              className="px-4 py-2 rounded-xl border border-gray-200 text-sm inline-flex items-center gap-2 disabled:opacity-50">
              <Printer className="w-4 h-4" /> {printStatus?.error || printStatus?.ok ? 'In lại' : 'In hóa đơn'}
            </button>
            <button type="button" onClick={() => { const id = receipt?.invoice?.invoiceId; resetSale(); navigate(`/staff/invoices?channel=pos&id=${id}`); }}
              className="px-4 py-2 rounded-xl border border-gray-200 text-sm">Xem hoá đơn</button>
            <button type="button" onClick={resetSale} className="px-4 py-2 rounded-xl bg-primary-600 text-white text-sm font-semibold">
              {tabs.length > 1 ? 'Sang đơn đang chờ' : 'Đơn mới'}
            </button>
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
