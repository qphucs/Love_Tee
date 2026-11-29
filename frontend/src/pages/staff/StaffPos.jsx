import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertTriangle, Camera, CheckCircle2, ChevronDown, Clock, FileText, Lightbulb, Loader2, Maximize2, RotateCcw, Minimize2,
  PackageSearch, Plus, Printer, ShoppingCart, Ticket,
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
import MoneyText from '../../components/shared/MoneyText';
import Receipt from '../../components/invoices/Receipt';
import useReceiptPrinter, { PrintStatus } from '../../components/invoices/useReceiptPrinter';
import { CustomerFormModal } from '../../components/customers/CustomerBoard';
import PosPaymentModal from '../../components/pos/PosPaymentModal';
import CoupleInsight from '../../components/pos/CoupleInsight';
import ProductThumb from '../../components/pos/ProductThumb';
import PosProductPicker from '../../components/pos/PosProductPicker';
import CameraScanModal from '../../components/pos/CameraScanModal';
import ReturnModal from '../../components/pos/ReturnModal';
import { PAY_METHODS } from '../../components/pos/payMethods';
import { posApi, staffCustomerApi } from '../../services/storeApi';
import { formatCurrency } from '../../utils/formatCurrency';
import {
  MAX_DRAFT_TABS,
  createDraftTab,
  formatCountdown,
  getRemainingMs,
  normalizeDraftTab,
  pruneExpiredDraftTabs,
} from '../../utils/posDraftTabs';
import { useStaffPos } from '../../layouts/staffPosContext';

/** "SKU (M / Đen): tồn 6, đang giữ 6, bán 1 sẽ còn 5" (a quote warning of the backend). */
const reservedText = (warning) => `${warning.sku} (${warning.size} / ${warning.color}): đơn online đang chờ ${warning.reserved} cái, tồn ${warning.stock}, bán ${warning.quantity} sẽ còn ${warning.stock - warning.quantity}`;




/**
 * Sale tabs ("Đơn 1 | Đơn 2 | +"): several customers served at once, each tab with its own cart, customer and voucher.
 * Kept in localStorage (+ _<seller email>) so they survive a reload; prices and stock are quoted again on each switch.
 */
const TABS_KEY = 'lovetee_pos_tabs';
const OLD_HELD_SALES_KEY = 'lovetee_pos_held_sales';
const MAX_TABS = MAX_DRAFT_TABS;
const newTabOf = (no) => createDraftTab(no);
const readTabs = (email) => {
  const now = Date.now();
  try {
    const saved = JSON.parse(localStorage.getItem(`${TABS_KEY}_${email}`));
    if (Array.isArray(saved?.tabs) && saved.tabs.length) {
      const normalized = saved.tabs.map((tab, index) => normalizeDraftTab(tab, index + 1, now));
      const pruned = pruneExpiredDraftTabs(normalized, saved.activeId, now);
      return { tabs: pruned.tabs, activeId: pruned.activeId };
    }
    // the held sales of the previous version become tabs after an empty one
    const held = JSON.parse(localStorage.getItem(`${OLD_HELD_SALES_KEY}_${email}`));
    localStorage.removeItem(`${OLD_HELD_SALES_KEY}_${email}`);
    const tabs = [
      newTabOf(1),
      ...(Array.isArray(held) ? held : [])
        .slice(0, MAX_TABS - 1)
        .map((sale, index) => normalizeDraftTab({
          id: sale.id,
          no: index + 2,
          cart: sale.cart || [],
          customer: sale.customer || null,
          voucherCodes: sale.voucherCodes || [],
        }, index + 2, now)),
    ];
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
  const initialTab = (initial?.tabs || []).find((tab) => tab.id === initial.activeId) || initial.tabs[0];
  const [tabs, setTabs] = useState(initial.tabs); // the active tab's data lives in cart / customer / voucherCodes
  const [activeId, setActiveId] = useState(initial.activeId);
  const [activeUpdatedAt, setActiveUpdatedAt] = useState(() => initialTab?.updatedAt ?? Date.now());
  const [nowMs, setNowMs] = useState(() => Date.now());
  const touchActiveTab = useCallback(() => setActiveUpdatedAt(Date.now()), []);
  const { print: printReceipt, status: printStatus, reset: resetPrint } = useReceiptPrinter();
  const { setPosCartCount } = useStaffPos();
  const toast = useToast();
  const navigate = useNavigate();
  const confirm = useConfirm();
  const [keyword, setKeyword] = useState('');
  const [composing, setComposing] = useState(false);
  const [searchedKeyword, setSearchedKeyword] = useState('');
  const [products, setProducts] = useState([]);
  const [productsLoading, setProductsLoading] = useState(false);
  const [reloadProductsKey, setReloadProductsKey] = useState(0);
  const [pickerOpen, setPickerOpen] = useState(false); // "Chọn sản phẩm": table of products, then size / colour
  const [cameraOpen, setCameraOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false); // "Thao tác": Phóng to, Đổi / trả
  const [shiftInfo, setShiftInfo] = useState(null);
  const [openShiftModal, setOpenShiftModal] = useState(false);
  const [closeShiftModal, setCloseShiftModal] = useState(false);
  const [startingCashInput, setStartingCashInput] = useState('2000000');
  const [openShiftNote, setOpenShiftNote] = useState('');
  const [endingCashInput, setEndingCashInput] = useState('');
  const [closingNotesInput, setClosingNotesInput] = useState('');
  const [shiftBusy, setShiftBusy] = useState(false);

  const loadShift = useCallback(async () => {
    try {
      const res = await posApi.getShift();
      setShiftInfo(res);
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    loadShift();
  }, [loadShift]);

  const handleOpenShift = async (e) => {
    e.preventDefault();
    if (!shiftInfo?.isManager) {
      toast.error('Chỉ Quản lý (Manager) hoặc Quản trị viên (Admin) mới có quyền mở ca.');
      return;
    }
    setShiftBusy(true);
    try {
      const res = await posApi.openShift({ startingCash: Number(startingCashInput) || 0, note: openShiftNote });
      setShiftInfo({ shift: res.shift, isManager: res.isManager });
      setOpenShiftModal(false);
      toast.success(res.message || 'Đã mở ca thành công!');
    } catch (err) {
      toast.error(err?.message || 'Không thể mở ca.');
    } finally {
      setShiftBusy(false);
    }
  };

  const handleCloseShift = async (e) => {
    e.preventDefault();
    if (!shiftInfo?.isManager) {
      toast.error('Chỉ Quản lý (Manager) hoặc Quản trị viên (Admin) mới có quyền đóng ca.');
      return;
    }
    setShiftBusy(true);
    try {
      const res = await posApi.closeShift({ endingCash: Number(endingCashInput) || 0, closingNotes: closingNotesInput });
      setShiftInfo({ shift: res.shift, isManager: res.isManager });
      setCloseShiftModal(false);
      toast.success(res.message || 'Đã đóng ca thành công!');
    } catch (err) {
      toast.error(err?.message || 'Không thể đóng ca.');
    } finally {
      setShiftBusy(false);
    }
  };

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
  const [quotePending, setQuotePending] = useState(false);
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

  const loadProducts = useCallback(() => setReloadProductsKey((key) => key + 1), []);

  // products: 300 ms after the last key (never during an IME composition), the previous request cancelled
  useEffect(() => {
    if (composing) return undefined;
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
  }, [keyword, composing, reloadProductsKey]);

  // every tab with the active one's live data: what is saved and what the tab bar shows
  const liveTabs = tabs.map((tab) => (
    tab.id === activeId
      ? { ...tab, cart, customer, voucherCodes, updatedAt: activeUpdatedAt }
      : tab
  ));
  const liveTabsJson = JSON.stringify({ tabs: liveTabs, activeId });
  useEffect(() => {
    try { localStorage.setItem(tabsKey, liveTabsJson); } catch { /* storage unavailable: kept for this page only */ }
  }, [tabsKey, liveTabsJson]);

  const draftStateRef = useRef({ liveTabs, activeId, paying, hasReceipt: Boolean(receipt) });
  useEffect(() => {
    draftStateRef.current = { liveTabs, activeId, paying, hasReceipt: Boolean(receipt) };
  }, [liveTabs, activeId, paying, receipt]);

  // Countdown tick & automatic removal of pending draft orders after 10 minutes
  useEffect(() => {
    const interval = setInterval(() => {
      const currentNow = Date.now();
      setNowMs(currentNow);
      const snapshot = draftStateRef.current;
      if (snapshot.paying || snapshot.hasReceipt) return;
      const hasExpired = snapshot.liveTabs.some((tab) => getRemainingMs(tab, currentNow) <= 0);
      if (!hasExpired) return;

      const pruned = pruneExpiredDraftTabs(snapshot.liveTabs, snapshot.activeId, currentNow);
      setTabs(pruned.tabs);
      if (pruned.activeWasRemoved) {
        const nextActive = pruned.tabs.find((tab) => tab.id === pruned.activeId) || pruned.tabs[0];
        setActiveId(nextActive.id);
        setCart(nextActive.cart);
        setCustomer(nextActive.customer);
        setVoucherCodes(nextActive.voucherCodes || []);
        setActiveUpdatedAt(nextActive.updatedAt ?? currentNow);
        setPhone('');
        setPhoneMessage('');
        setCustomerSuggestions([]);
        setShowSuggestions(false);
        setVoucherOpen(false);
        setQuote(null);
      }
      if (pruned.notifiableRemovedTabs.length > 0) {
        const labels = pruned.notifiableRemovedTabs.map((tab) => `Đơn ${tab.no}`).join(', ');
        toast.info(`Hóa đơn chờ ${labels} đã tự động xóa sau 10 phút`);
      }
    }, 1000);
    return () => clearInterval(interval);
  }, [toast]);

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
      setQuotePending(false);
      setQuoteError('');
      return undefined;
    }
    let cancelled = false;
    setQuotePending(true);
    const timer = setTimeout(() => {
      posApi.quote({ customerId: customer?.customerId ?? null, items: cart.map(({ variantId, quantity }) => ({ variantId, quantity })), voucherCodes })
        .then((result) => {
          if (!cancelled) {
            setQuote(result);
            setQuoteError('');
          }
        })
        .catch((err) => {
          if (!cancelled) setQuoteError(err.message);
        })
        .finally(() => {
          if (!cancelled) setQuotePending(false);
        });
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

  const addVariant = (variant, productName, thumbnailUrl = null) => {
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
      : [...current, { ...variant, productName, thumbnailUrl, quantity: 1 }]));
    touchActiveTab();
  };

  // "Quét mã" (camera): each code read is a SKU added like a pick in "Chọn sản phẩm"
  const scan = async (raw) => {
    const code = raw.trim();
    if (!code) return;
    try {
      const variant = await posApi.lookup(code, { silent: true });
      const has = (item) => item.variants.some((v) => v.variantId === variant.variantId);
      const product = products.find(has) || (await posApi.getProducts(variant.sku).catch(() => [])).find(has);
      addVariant(variant, product?.productName || variant.sku, product?.thumbnailUrl);
    } catch (err) {
      // a scanned code of a discontinued or unknown item must not just do nothing
      if (err.status === 404) toast.warning(`Không có sản phẩm đang bán với mã "${code}" (sai mã, chưa có hoặc đã ngừng kinh doanh)`);
      else toast.error(err.message);
    }
  };

  /** Typed or +/- quantity of a cart line (at most the stock on hand). */
  const setQuantity = (variantId, quantity) => {
    setCart((current) => current
      .map((item) => (item.variantId === variantId ? { ...item, quantity: Math.min(item.stock, quantity) } : item))
      .filter((item) => item.quantity > 0));
    touchActiveTab();
  };
  const removeLine = (variantId) => {
    setCart((current) => current.filter((item) => item.variantId !== variantId));
    touchActiveTab();
  };

  // ---- sale tabs: nothing is reserved while a tab waits; prices and stock are quoted again when it is shown
  /** Shows a tab: its cart, customer and voucher become the sale being made. */
  const showTab = (tab) => {
    setActiveId(tab.id);
    setCart(tab.cart);
    setCustomer(tab.customer);
    setVoucherCodes(tab.voucherCodes || []);
    setActiveUpdatedAt(tab.updatedAt ?? Date.now());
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
    touchActiveTab();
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
          touchActiveTab();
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
  }, [phone, customer, touchActiveTab]);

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
    touchActiveTab();
  };
  const usableVouchers = voucherOptions.filter((option) => option.eligible && !voucherCodes.includes(option.code)).length;

  /** After a payment: the paid tab is closed, the next waiting one (or a new empty one) is shown. */
  const resetSale = () => {
    resetPrint();
    removeTab(activeId);
    setReceipt(null);
    loadProducts();
  };

  // ---- đổi / trả: the return changes the stock, so the products are read again
  const [returning, setReturning] = useState(false);
  const [exchangeReceipt, setExchangeReceipt] = useState(null); // new invoice of an exchange, for its receipt
  const returnDone = ({ returned, exchangeInvoice }) => {
    setReturning(false);
    const refund = Number(returned.refundAmount);
    toast.success(`${returned.returnCode}: nhận lại hàng ${formatCurrency(returned.returnedValue)}${refund > 0
      ? `, hoàn khách ${formatCurrency(refund)} (${returned.refundMethod === 'cash' ? 'tiền mặt' : 'chuyển khoản'})` : ''}`);
    if (exchangeInvoice) setExchangeReceipt(exchangeInvoice);
    loadProducts();
  };

  const pay = async (payments) => {
    setPayBusy(true);
    setPayError('');
    try {
      const detail = await posApi.checkout({
        customerId: customer?.customerId ?? null,
        items: cart.map(({ variantId, quantity }) => ({ variantId, quantity })),
        voucherCodes: quote?.appliedVouchers?.map((voucher) => voucher.code) || [],
        payments,
      });
      setPaying(false);
      setReceipt(detail);
      toast.success(`Thanh toán thành công ${detail?.invoice?.invoiceCode || ''}`.trim());
      if (tabs.length > 1) toast.info(`Còn ${tabs.length - 1} đơn đang chờ ở các tab phía trên`);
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

  const rejected = quote?.rejectedVouchers || [];
  const reservedWarnings = quote?.reservedWarnings || [];
  const total = Number(quote?.total ?? 0);

  // "Gợi ý mua thêm": discount vouchers of the chosen customer still below their "Đơn từ ...", each with what is missing
  // (on the subtotal, as the voucher rule checks it) and how much more it would take off than the voucher applied now
  const currentDiscount = Number(quote?.discount ?? 0);
  const upsell = customer && cart.length && quote ? voucherOptions
    .filter((option) => option.minInvoiceValue != null && Number(option.discountIfReached) > currentDiscount)
    .map((option) => ({ ...option, need: Number(option.minInvoiceValue) - quoteSubtotal, more: Number(option.discountIfReached) - currentDiscount }))
    .filter((option) => option.need > 0)
    .sort((a, b) => a.need - b.need)
    .slice(0, 3) : [];
  const card = 'bg-white rounded-2xl border border-gray-100 p-4';
  const menuItem = 'w-full text-left px-3 py-2 text-sm hover:bg-gray-50 inline-flex items-center gap-2';

  return (
    <div className="space-y-4">
      {/* Shift status bar */}
      <div className="bg-white rounded-2xl border border-gray-100 p-3 px-4 flex flex-wrap items-center justify-between gap-3 shadow-xs">
        <div className="flex items-center gap-3">
          <span className={`w-3 h-3 rounded-full ${shiftInfo?.shift?.status === 'open' ? 'bg-emerald-500 animate-pulse' : 'bg-red-500'}`} />
          <div>
            <p className="text-xs font-bold text-gray-900">
              Ca làm việc: {shiftInfo?.shift?.status === 'open' ? 'Đang mở cửa' : 'Đã đóng'}
              {shiftInfo?.shift?.openedAt ? ` · Mở lúc ${new Date(shiftInfo.shift.openedAt).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}` : ''}
            </p>
            <p className="text-[11px] text-gray-500">
              {shiftInfo?.shift?.status === 'open'
                ? `Tiền đầu ca: ${formatCurrency(shiftInfo.shift.startingCash)} · Người mở: ${shiftInfo.shift.openedBy?.fullName || 'Admin'}`
                : `Đóng ca lúc ${shiftInfo?.shift?.closedAt ? new Date(shiftInfo.shift.closedAt).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }) : 'chưa mở'}`}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {shiftInfo?.shift?.status === 'open' ? (
            shiftInfo?.isManager ? (
              <button
                type="button"
                onClick={() => { setEndingCashInput(String(Number(shiftInfo.shift.startingCash) + Number(shiftInfo.shift.totalCash || 0))); setCloseShiftModal(true); }}
                className="px-3 py-1.5 rounded-xl bg-red-100 text-red-700 text-xs font-semibold hover:bg-red-200 inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Clock className="w-3.5 h-3.5" /> Đóng ca (Quản lý)
              </button>
            ) : (
              <span className="text-xs text-gray-400 italic">Chỉ Quản lý/Admin mới được đóng ca</span>
            )
          ) : (
            shiftInfo?.isManager ? (
              <button
                type="button"
                onClick={() => setOpenShiftModal(true)}
                className="px-3 py-1.5 rounded-xl bg-primary-600 text-white text-xs font-semibold hover:bg-primary-700 inline-flex items-center gap-1.5 cursor-pointer"
              >
                <CheckCircle2 className="w-3.5 h-3.5" /> Mở ca mới (Quản lý)
              </button>
            ) : (
              <span className="text-xs text-red-600 font-semibold">Ca đang đóng. Vui lòng liên hệ Quản lý/Admin để mở ca.</span>
            )
          )}
        </div>
      </div>

      {/* one screen, no page scroll on a computer: header 4rem + main padding 3rem; each column scrolls inside itself */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 lg:h-[calc(100dvh-7rem)]">
        <section className="lg:col-span-7 xl:col-span-8 flex flex-col gap-4 min-h-0">
          <div className={card}>
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-sm font-semibold text-primary-700 inline-flex items-center gap-2">
                  <FileText className="w-4 h-4" /> Hóa đơn chờ <span className="font-normal text-gray-400">({tabs.length}/{MAX_TABS})</span>
                </h2>
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 text-amber-700 px-2 py-0.5 text-[11px] font-medium">
                  <Clock className="w-3 h-3" /> Tự xóa sau 10 phút
                </span>
              </div>
              <div className="flex items-center gap-2">
                <div className="relative" onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) setMenuOpen(false); }}>
                  <button type="button" onClick={() => setMenuOpen((open) => !open)} aria-expanded={menuOpen} aria-haspopup="menu"
                    className="px-3 py-1.5 rounded-xl border border-gray-200 bg-white text-sm font-medium text-gray-700 hover:bg-gray-50 inline-flex items-center gap-1.5">
                    <span className="relative flex w-2 h-2"><span className="absolute inset-0 rounded-full bg-red-500 animate-ping opacity-60" /><span className="relative w-2 h-2 rounded-full bg-red-500" /></span>
                    Thao tác <ChevronDown className="w-4 h-4 text-gray-400" />
                  </button>
                  {menuOpen && (
                    <div role="menu" className="absolute z-40 right-0 top-full mt-1 w-64 bg-white rounded-xl shadow-xl border border-gray-100 py-1">
                      <button type="button" role="menuitem" onClick={() => { setMenuOpen(false); toggleFullscreen(); }} className={menuItem}>
                        {fullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />} {fullscreen ? 'Thu nhỏ (Esc)' : 'Phóng to toàn màn hình'}
                      </button>
                      <button type="button" role="menuitem" onClick={() => { setMenuOpen(false); setReturning(true); }} className={menuItem}>
                        <RotateCcw className="w-4 h-4" /> Đổi / trả hàng
                      </button>
                    </div>
                  )}
                </div>
                <button type="button" onClick={addTab} title="Đơn mới cho khách tiếp theo; đơn đang bán vẫn giữ"
                  className="btn-primary px-3 py-1.5 text-sm inline-flex items-center gap-1.5"><Plus className="w-4 h-4" /> Tạo hóa đơn mới</button>
              </div>
            </div>
            <div className="flex gap-3 overflow-x-auto pb-1" role="tablist" aria-label="Các đơn đang bán">
              {liveTabs.map((tab) => {
                const active = tab.id === activeId;
                const units = unitsOf(tab.cart);
                const remainingMs = getRemainingMs(tab, nowMs);
                const timerBadgeClass = remainingMs <= 60_000
                  ? 'bg-red-50 text-red-600 font-semibold'
                  : remainingMs <= 120_000
                    ? 'bg-amber-50 text-amber-700 font-medium'
                    : 'bg-gray-100 text-gray-600';
                return (
                  <div key={tab.id} role="presentation"
                    className={`relative shrink-0 w-48 rounded-xl border p-3 transition ${active ? 'border-primary-400 bg-primary-50/60 ring-1 ring-primary-400' : 'border-gray-200 bg-white hover:border-primary-200'}`}>
                    <button type="button" role="tab" aria-selected={active} onClick={() => switchTab(tab.id)} className="block w-full text-left pr-5">
                      <span className="block text-sm font-semibold text-gray-900">Đơn {tab.no}</span>
                      <span className="block text-xs text-gray-500 truncate">{tab.customer?.fullName || 'Khách lẻ'}</span>
                      <span className={`inline-block mt-1.5 text-[11px] font-medium rounded-full px-2 py-0.5 ${active ? 'bg-primary-100 text-primary-700'
                        : units > 0 ? 'bg-amber-50 text-amber-700' : 'bg-gray-100 text-gray-500'}`}>
                        {active ? 'Đang bán' : units > 0 ? 'Chờ xử lý' : 'Trống'}
                      </span>
                      <span className="mt-1.5 flex items-center justify-between gap-2 text-xs text-gray-500 whitespace-nowrap">
                        <span className="whitespace-nowrap">{units} sản phẩm</span>
                        <span
                          title="Thời gian còn lại trước khi hóa đơn chờ tự động xóa"
                          className={`inline-flex shrink-0 items-center gap-1 rounded px-1.5 py-0.5 text-[11px] tabular-nums ${timerBadgeClass}`}
                        >
                          <Clock className="w-3 h-3" />
                          {formatCountdown(remainingMs)}
                        </span>
                      </span>
                    </button>
                    <button type="button" onClick={() => closeTab(tab)} aria-label={`Đóng Đơn ${tab.no}`} title="Đóng đơn"
                      className="absolute top-2 right-2 p-1 rounded text-gray-400 hover:text-red-600 hover:bg-red-50"><Trash2 className="w-3.5 h-3.5" /></button>
                  </div>
                );
              })}
            </div>
          </div>

          <div className={`${card} flex-1 min-h-0 flex flex-col`}>
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <h2 className="text-sm font-semibold text-primary-700 inline-flex items-center gap-2"><ShoppingCart className="w-4 h-4" /> Giỏ hàng
                {cart.length > 0 && <span className="text-xs font-normal text-gray-400">({unitsOf(cart)} sản phẩm)</span>}
              </h2>
              <div className="flex flex-wrap items-center justify-end gap-2 ml-auto">
                <button type="button" onClick={() => setCameraOpen(true)} title="Quét mã QR / mã vạch bằng camera"
                  className="px-3 py-1.5 rounded-xl border border-gray-200 bg-white text-sm font-medium text-gray-700 hover:bg-gray-50 inline-flex items-center gap-1.5">
                  <Camera className="w-4 h-4" /> Quét mã
                </button>
                <button type="button" onClick={() => setPickerOpen(true)} className="btn-primary px-3 py-1.5 text-sm inline-flex items-center gap-1.5">
                  <PackageSearch className="w-4 h-4" /> Chọn sản phẩm
                </button>
                {cart.length > 0 && (
                  <button type="button" onClick={clearCart} className="px-2 py-1.5 text-xs text-gray-500 hover:text-red-600 inline-flex items-center gap-1">
                    <Trash2 className="w-3.5 h-3.5" /> Xoá giỏ
                  </button>
                )}
              </div>
            </div>
            {cart.length === 0 ? <p className="text-sm text-gray-500 py-10 text-center">Bấm “Chọn sản phẩm” hoặc quét mã để thêm vào giỏ.</p> : (
              <div className="flex-1 min-h-0 overflow-auto rounded-xl border border-gray-100">
                <table className="w-full text-sm">
                  <thead className="bg-gray-50 text-xs text-gray-500 sticky top-0 z-10">
                    <tr>
                      <th className="px-3 py-2 text-left w-16">Ảnh</th>
                      <th className="px-3 py-2 text-left">Sản phẩm</th>
                      <th className="px-3 py-2 text-left">Thông số</th>
                      <th className="px-3 py-2 text-right">Đơn giá</th>
                      <th className="px-3 py-2 text-center">Số lượng</th>
                      <th className="px-3 py-2 text-right">Thành tiền</th>
                      <th className="px-3 py-2" />
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {cart.map((item) => {
                      const line = (quote?.lines || []).find((quoted) => quoted.variantId === item.variantId);
                      return (
                        <tr key={item.variantId}>
                          <td className="px-3 py-2"><ProductThumb url={item.thumbnailUrl} name={item.productName} className="w-12 h-12" /></td>
                          <td className="px-3 py-2 min-w-[10rem]">
                            <p className="font-medium text-gray-900">{item.productName}</p>
                            <p className="text-xs font-mono text-gray-500">{item.sku}</p>
                          </td>
                          <td className="px-3 py-2">
                            <span className="inline-block mr-1 mb-1 text-[11px] font-medium rounded-md bg-sky-50 text-sky-700 px-1.5 py-0.5">Size {item.size}</span>
                            <span className="inline-block text-[11px] font-medium rounded-md bg-rose-50 text-rose-700 px-1.5 py-0.5">{item.color}</span>
                          </td>
                          <td className="px-3 py-2 text-right whitespace-nowrap"><MoneyText value={line?.unitPrice ?? item.price} /></td>
                          <td className="px-3 py-2">
                            <div className="flex flex-col items-center gap-0.5">
                              <QuantityStepper value={item.quantity} min={1} max={item.stock} size="sm" label={`Số lượng ${item.sku}`}
                                onCommit={(quantity) => setQuantity(item.variantId, quantity)} />
                              <span className="text-[11px] text-gray-400">còn {item.stock}</span>
                            </div>
                          </td>
                          <td className="px-3 py-2 text-right whitespace-nowrap font-semibold text-primary-600"><MoneyText value={line?.lineTotal ?? item.price * item.quantity} /></td>
                          <td className="px-3 py-2 text-right">
                            <button type="button" onClick={() => removeLine(item.variantId)} className="p-1 text-gray-400 hover:text-red-600" aria-label={`Bỏ ${item.sku} khỏi giỏ`}><Trash2 className="w-4 h-4" /></button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </section>

        <section className="lg:col-span-5 xl:col-span-4 min-h-0 flex flex-col gap-3">
          <div className="flex-1 min-h-0 overflow-y-auto space-y-3 lg:pr-1">
          <div className={card}>
            <div className="flex items-center justify-between gap-2 mb-3">
              <h2 className="text-sm font-semibold text-primary-700 inline-flex items-center gap-2"><UserRound className="w-4 h-4" /> Khách hàng</h2>
              <button type="button" onClick={() => setCreatingCustomer(true)}
                className="px-2.5 py-1 rounded-lg bg-primary-50 text-primary-700 text-xs font-semibold hover:bg-primary-100 inline-flex items-center gap-1">
                <UserPlus className="w-3.5 h-3.5" /> Thêm khách hàng
              </button>
            </div>
            {customer ? (
              <div className="flex items-center justify-between gap-2 bg-pinky-50 rounded-xl px-3 py-2 text-sm">
                <div>
                  <p className="font-semibold text-gray-900">{customer.fullName}</p>
                  <p className="text-xs text-gray-600">{customer.customerCode} · {customer.phone} · {customer.totalPoints} điểm</p>
                </div>
                <button type="button" onClick={() => { setCustomer(null); setPhone(''); setPhoneMessage(''); setCustomerSuggestions([]); setVoucherCodes([]); touchActiveTab(); }} className="p-1 text-gray-400 hover:text-red-600" aria-label="Bỏ chọn khách"><X className="w-4 h-4" /></button>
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
                          touchActiveTab();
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
                        onClick={() => { setCustomer(item); touchActiveTab(); setPhone(''); setPhoneMessage(''); setShowRegulars(false); }}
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

          <div className={card}>
            <div className="flex items-center justify-between gap-2 mb-3">
              <h2 className="text-sm font-semibold text-primary-700 inline-flex items-center gap-2"><Ticket className="w-4 h-4" /> Voucher</h2>
              {customer && cart.length > 0 && <span className="text-[11px] font-medium rounded-full bg-amber-50 text-amber-700 px-2 py-0.5">Tự động đề xuất</span>}
            </div>
            <div className="relative space-y-2">
              {voucherCodes.map((code) => {
                const applied = (quote?.appliedVouchers || []).find((voucher) => voucher.code === code);
                const refused = (rejected || []).find((voucher) => voucher.code === code);
                const option = (voucherOptions || []).find((item) => item.code === code);
                return refused ? (
                  <div key={code} className="text-xs px-3 py-2 rounded-xl bg-red-50 text-red-700 flex justify-between items-center gap-2">
                    <span className="min-w-0"><strong className="font-mono">{code}</strong> · {refused.message}</span>
                    <button type="button" onClick={() => { setVoucherCodes([]); touchActiveTab(); }} aria-label={`Gỡ ${code}`} className="p-0.5 rounded hover:bg-black/5"><X className="w-3.5 h-3.5" /></button>
                  </div>
                ) : (
                  <div key={code} className="rounded-xl border border-green-200 bg-green-50 px-3 py-2.5 text-sm text-green-900">
                    <div className="flex items-start justify-between gap-2">
                      <p className="font-semibold inline-flex items-center gap-1.5"><CheckCircle2 className="w-4 h-4 text-green-600" />
                        Đang áp dụng voucher{option?.recommended ? ' tốt nhất' : ''}</p>
                      <span className="inline-flex gap-1 shrink-0">
                        <button type="button" onClick={() => setVoucherOpen((open) => !open)} className="px-2 py-0.5 rounded-md text-xs font-semibold text-green-800 hover:bg-green-100">Đổi</button>
                        <button type="button" onClick={() => { setVoucherCodes([]); touchActiveTab(); }} aria-label={`Gỡ ${code}`} className="p-0.5 rounded hover:bg-green-100"><X className="w-3.5 h-3.5" /></button>
                      </span>
                    </div>
                    <div className="mt-1 flex items-center justify-between gap-2">
                      <span className="font-mono font-semibold">{code}</span>
                      {option?.summary && <span className="text-[11px] rounded-md bg-white/70 border border-green-200 px-1.5 py-0.5 truncate">{option.summary}</span>}
                    </div>
                    <div className="mt-1 flex justify-between text-xs">
                      <span className="text-green-700">Giá trị giảm</span>
                      <strong>{applied ? `-${formatCurrency(applied.discountAmount)}` : 'đang tính...'}</strong>
                    </div>
                  </div>
                );
              })}
              {!voucherCodes.length && (
                <button type="button" onClick={() => setVoucherOpen((open) => !open)}
                  aria-expanded={voucherOpen} aria-haspopup="listbox"
                  className="w-full input-field py-2 pl-9 pr-8 text-left text-sm relative">
                  <Ticket className="w-4 h-4 text-primary-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  {!customer ? `Voucher (${voucherOptions.length}) · chọn khách để áp dụng`
                    : !cart.length ? 'Thêm sản phẩm để áp dụng voucher'
                      : usableVouchers > 0 ? `Chọn voucher (${usableVouchers} dùng được)` : 'Không có voucher dùng được'}
                  <ChevronDown className="w-4 h-4 text-gray-400 absolute right-3 top-1/2 -translate-y-1/2" />
                </button>
              )}
              {voucherOpen && (
                <ul role="listbox" aria-label="Voucher của khách"
                  className="absolute z-30 top-full mt-1 w-full max-h-80 overflow-y-auto bg-white border border-gray-200 rounded-xl shadow-xl py-1">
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
          </div>

          {upsell.length > 0 && (
            <div className={card}>
              <div className="flex items-center justify-between gap-2 mb-3">
                <h2 className="text-sm font-semibold text-primary-700 inline-flex items-center gap-2"><Lightbulb className="w-4 h-4" /> Gợi ý mua thêm</h2>
                <span className="text-[11px] font-medium rounded-full bg-amber-50 text-amber-700 px-2 py-0.5">{upsell.length} đề xuất</span>
              </div>
              <ul className="space-y-2">
                {upsell.map((option) => (
                  <li key={option.code} className="rounded-xl border border-gray-100 px-3 py-2 text-sm">
                    <p className="flex items-center justify-between gap-2">
                      <span className="font-mono font-semibold text-gray-900">{option.code}</span>
                      <span className="text-[11px] text-gray-500 truncate">{option.summary}</span>
                    </p>
                    <p className="mt-1 flex justify-between text-xs"><span className="text-gray-500">Cần mua thêm</span><strong>{formatCurrency(option.need)}</strong></p>
                    <p className="flex justify-between text-xs"><span className="text-gray-500">Giảm thêm</span><strong className="text-green-600">+{formatCurrency(option.more)}</strong></p>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div className={`${card} space-y-3`}>
            <dl className="text-sm space-y-1">
              <div className="flex justify-between"><dt className="text-gray-500">Tạm tính</dt><dd className="font-medium"><MoneyText value={quote?.subtotal ?? 0} /></dd></div>
              <div className="flex justify-between text-green-600"><dt>Giảm giá</dt><dd className="font-medium">-<MoneyText value={quote?.discount ?? 0} /></dd></div>
              <div className="flex justify-between items-baseline pt-1.5 border-t border-gray-200 text-base font-bold"><dt>Khách cần trả</dt><dd className="text-primary-600 text-lg"><MoneyText value={total} /></dd></div>
            </dl>
            {quoteError && <p className="text-sm text-red-600">{quoteError}</p>}
            {reservedWarnings.length > 0 && (
              <div className="text-xs rounded-xl bg-sky-50 text-sky-800 p-3 space-y-1" role="status">
                <p className="font-semibold inline-flex items-center gap-1"><AlertTriangle className="w-3.5 h-3.5" /> Có đơn online đang chờ xác nhận</p>
                {reservedWarnings.map((warning) => <p key={warning.variantId}>{reservedText(warning)}</p>)}
                <p>Quầy được bán trước. Hãy báo admin để xử lý đơn online.</p>
              </div>
            )}
            <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Phương thức thanh toán">
              {PAY_METHODS.map(({ code, label, icon: Icon }) => (
                <button key={code} type="button" role="radio" aria-checked={payMethod === code} onClick={() => setPayMethod(code)}
                  className={`px-3 py-1.5 rounded-full border text-xs font-semibold inline-flex items-center gap-1.5 transition ${payMethod === code
                    ? 'border-primary-600 bg-primary-50 text-primary-700 ring-1 ring-primary-600'
                    : 'border-gray-200 text-gray-600 hover:border-gray-300 hover:bg-gray-50'}`}>
                  <Icon className="w-3.5 h-3.5" /> {label.replace(' (máy POS)', '')}
                </button>
              ))}
            </div>
          </div>
          </div>

          <div className="shrink-0">
            <button type="button" disabled={!cart.length || !quote || quotePending || Boolean(quoteError) || rejected.length > 0 || total <= 0}
              onClick={() => { setPayError(''); setPaying(true); }}
              className="btn-primary w-full py-3.5 text-base font-bold shadow-lg disabled:opacity-50 flex items-center justify-between px-5">
              <span>Thanh toán</span>
              <span>{cart.length > 0 && quote ? formatCurrency(total) : ''}</span>
            </button>
            {rejected.length > 0 && <p className="mt-1 text-xs text-red-600">Gỡ các voucher không dùng được trước khi thanh toán.</p>}
          </div>
        </section>
      </div>

      <PosProductPicker open={pickerOpen} onClose={() => setPickerOpen(false)}
        search={{
          keyword,
          setKeyword,
          onCompositionStart: () => setComposing(true),
          onCompositionEnd: (event) => { setComposing(false); setKeyword(event.currentTarget.value); },
        }}
        products={products} loading={productsLoading} searchedKeyword={searchedKeyword} cart={cart} sizeTags={sizeTags}
        onAdd={(variant, product) => addVariant(variant, product.productName, product.thumbnailUrl)} />
      <CameraScanModal open={cameraOpen} onClose={() => setCameraOpen(false)} onCode={scan} />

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

      <PosPaymentModal open={paying} total={total} method={payMethod} busy={payBusy} error={payError} onClose={() => setPaying(false)} onPay={pay} />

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

      <CustomerFormModal open={creatingCustomer} api={staffCustomerApi} initialPhone={/^[\d\s.-]+$/.test(phone.trim()) ? phone.replace(/\D/g, '') : ''}onClose={() => setCreatingCustomer(false)}
        onSaved={(saved) => { setCreatingCustomer(false); setCustomer(saved); touchActiveTab(); setPhoneMessage(''); toast.success(`Đã thêm khách hàng ${saved.customerCode} · ${saved.fullName}`); }} />

      {/* Open Shift Modal */}
      <Modal open={openShiftModal} size="sm" title="Mở ca làm việc (Quản lý / Admin)" onClose={() => setOpenShiftModal(false)}>
        <form onSubmit={handleOpenShift} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-gray-700 mb-1">Tiền mặt đầu ca (VNĐ)</label>
            <input
              type="number"
              min="0"
              step="1000"
              value={startingCashInput}
              onChange={(e) => setStartingCashInput(e.target.value)}
              className="w-full h-11 px-3.5 rounded-xl border border-gray-200 text-sm font-medium outline-none focus:border-primary-500"
              required
            />
            <p className="text-[11px] text-gray-500 mt-1">Số tiền mặt có sẵn trong két khi bắt đầu ca.</p>
          </div>
          <div>
            <label className="block text-xs font-semibold text-gray-700 mb-1">Ghi chú ca</label>
            <input
              type="text"
              value={openShiftNote}
              onChange={(e) => setOpenShiftNote(e.target.value)}
              placeholder="VD: Ca sáng, bàn giao két đủ tiền..."
              className="w-full h-11 px-3.5 rounded-xl border border-gray-200 text-sm outline-none focus:border-primary-500"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setOpenShiftModal(false)} className="px-4 py-2 rounded-xl border text-sm">Hủy</button>
            <button type="submit" disabled={shiftBusy} className="px-4 py-2 rounded-xl bg-primary-600 text-white text-sm font-semibold inline-flex items-center gap-2">
              {shiftBusy && <Loader2 className="w-4 h-4 animate-spin" />} Xác nhận mở ca
            </button>
          </div>
        </form>
      </Modal>

      {/* Close Shift Modal */}
      <Modal open={closeShiftModal} size="md" title="Đóng ca làm việc (Quản lý / Admin)" onClose={() => setCloseShiftModal(false)}>
        <form onSubmit={handleCloseShift} className="space-y-4">
          <div className="rounded-2xl bg-gray-50 p-4 space-y-2 text-xs text-gray-700 border border-gray-200">
            <div className="flex justify-between">
              <span>Thời gian mở ca:</span>
              <span className="font-semibold">{shiftInfo?.shift?.openedAt ? new Date(shiftInfo.shift.openedAt).toLocaleString('vi-VN') : '-'}</span>
            </div>
            <div className="flex justify-between">
              <span>Tiền đầu ca:</span>
              <span className="font-semibold">{formatCurrency(shiftInfo?.shift?.startingCash || 0)}</span>
            </div>
            <div className="flex justify-between">
              <span>Doanh thu tiền mặt trong ca:</span>
              <span className="font-semibold text-emerald-600">{formatCurrency(shiftInfo?.shift?.totalCash || 0)}</span>
            </div>
            <div className="flex justify-between border-t border-gray-200 pt-2 font-bold text-gray-900">
              <span>Tiền dự kiến trong két:</span>
              <span>{formatCurrency(Number(shiftInfo?.shift?.startingCash || 0) + Number(shiftInfo?.shift?.totalCash || 0))}</span>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-gray-700 mb-1">Thực tế đếm tiền trong két (VNĐ)</label>
            <input
              type="number"
              min="0"
              step="1000"
              value={endingCashInput}
              onChange={(e) => setEndingCashInput(e.target.value)}
              className="w-full h-11 px-3.5 rounded-xl border border-gray-200 text-sm font-semibold outline-none focus:border-primary-500"
              required
            />
            {endingCashInput !== '' && (
              <p className={`text-xs mt-1 font-medium ${Number(endingCashInput) - (Number(shiftInfo?.shift?.startingCash || 0) + Number(shiftInfo?.shift?.totalCash || 0)) === 0 ? 'text-emerald-600' : 'text-amber-600'}`}>
                Chênh lệch: {formatCurrency(Number(endingCashInput) - (Number(shiftInfo?.shift?.startingCash || 0) + Number(shiftInfo?.shift?.totalCash || 0)))}
              </p>
            )}
          </div>

          <div>
            <label className="block text-xs font-semibold text-gray-700 mb-1">Ghi chú / Giải trình chênh lệch (nếu có)</label>
            <textarea
              value={closingNotesInput}
              onChange={(e) => setClosingNotesInput(e.target.value)}
              placeholder="VD: Két khớp, bàn giao cho ca sau..."
              className="w-full h-20 px-3.5 py-2.5 rounded-xl border border-gray-200 text-sm outline-none focus:border-primary-500 resize-none"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setCloseShiftModal(false)} className="px-4 py-2 rounded-xl border text-sm">Hủy</button>
            <button type="submit" disabled={shiftBusy} className="px-4 py-2 rounded-xl bg-red-600 text-white text-sm font-semibold inline-flex items-center gap-2">
              {shiftBusy && <Loader2 className="w-4 h-4 animate-spin" />} Xác nhận đóng ca
            </button>
          </div>
        </form>
      </Modal>

    </div>
  );
};

export default StaffPos;
