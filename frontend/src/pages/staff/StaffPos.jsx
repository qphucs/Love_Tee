import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertTriangle, ArrowDownUp, BarChart3, Camera, CheckCircle2, ChevronDown, FileText, Gift, Lightbulb, LockKeyhole, Maximize2, RotateCcw, Minimize2, Wallet,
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
import { CashMovementModal, CloseShiftModal, OpenShiftForm, ShiftReportModal } from '../../components/pos/ShiftDialogs';
import Loading from '../../components/shared/Loading';
import ErrorState from '../../components/shared/ErrorState';
import { formatDateTime } from '../../utils/formatDate';
import { PAY_METHODS } from '../../components/pos/payMethods';
import { posApi, staffCustomerApi } from '../../services/storeApi';
import { formatCurrency } from '../../utils/formatCurrency';
import { useStaffPos } from '../../layouts/staffPosContext';
import { GROUP_TONES, VOUCHER_GROUPS, groupOfType } from '../../utils/loveRewardOptions';

/** "SKU (M / Đen): tồn 6, đang giữ 6, bán 1 sẽ còn 5" (a quote warning of the backend). */
const reservedText = (warning) => `${warning.sku} (${warning.size} / ${warning.color}): đơn online đang chờ ${warning.reserved} cái, tồn ${warning.stock}, bán ${warning.quantity} sẽ còn ${warning.stock - warning.quantity}`;




/**
 * Sale tabs ("Đơn 1 | Đơn 2 | +"): several customers served at once, each tab with its own cart, customer and voucher.
 * Kept in localStorage (+ _<seller email>) so they survive a reload; prices and stock are quoted again on each switch.
 */
const TABS_KEY = 'lovetee_pos_tabs';
const OLD_HELD_SALES_KEY = 'lovetee_pos_held_sales';
const MAX_TABS = 10;
const TAB_MINUTES = 30; // a new sale is held for 30 minutes; with items in it the seller can extend it
const newTabOf = (no) => ({ id: `${Date.now()}-${no}`, no, cart: [], customer: null, voucherCodes: [], expiresAt: Date.now() + TAB_MINUTES * 60000 });
const minutesLeft = (tab, now) => Math.ceil(((tab.expiresAt ?? now + TAB_MINUTES * 60000) - now) / 60000);
const readTabs = (email) => {
  try {
    const saved = JSON.parse(localStorage.getItem(`${TABS_KEY}_${email}`));
    if (Array.isArray(saved?.tabs) && saved.tabs.length) {
      const activeId = saved.tabs.some((tab) => tab.id === saved.activeId) ? saved.activeId : saved.tabs[0].id;
      return { tabs: saved.tabs.map((tab) => ({ ...tab, expiresAt: tab.expiresAt ?? Date.now() + TAB_MINUTES * 60000 })), activeId };
    }
    // the held sales of the previous version become tabs after an empty one
    const held = JSON.parse(localStorage.getItem(`${OLD_HELD_SALES_KEY}_${email}`));
    localStorage.removeItem(`${OLD_HELD_SALES_KEY}_${email}`);
    const tabs = [newTabOf(1), ...(Array.isArray(held) ? held : []).slice(0, MAX_TABS - 1)
      .map((sale, index) => ({ id: sale.id, no: index + 2, cart: sale.cart || [], customer: sale.customer || null, voucherCodes: sale.voucherCodes || [], expiresAt: Date.now() + TAB_MINUTES * 60000 }))];
    return { tabs, activeId: tabs[0].id };
  } catch {
    const tab = newTabOf(1);
    return { tabs: [tab], activeId: tab.id };
  }
};
// a pair line holds 2 shirts per pair
const unitsOf = (cart) => cart.reduce((sum, item) => sum + item.quantity * (item.pairKey ? 2 : 1), 0);

/** Key of a cart line: variantId of a shirt sold on its own, pairKey of a pair ("Áo cặp"). */
const lineKey = (item) => item.pairKey || item.variantId;

/** Pairs both shirts allow (the same variant twice needs 2 per pair). */
const pairLimit = ({ first, second }) => (first.variantId === second.variantId
  ? Math.floor(first.stock / 2) : Math.min(first.stock, second.stock));

/** Body of quote / checkout: single shirts in items, pairs in pairs (in cart order: quote lines "pair-N"). */
const cartPayload = (cart) => ({
  items: cart.filter((item) => !item.pairKey).map(({ variantId, quantity }) => ({ variantId, quantity })),
  pairs: cart.filter((item) => item.pairKey)
    .map(({ first, second, quantity }) => ({ firstVariantId: first.variantId, secondVariantId: second.variantId, quantity })),
});

/** /staff/pos — the counter: products and the shop stock on the left, the cart, customer, vouchers and payment on the right. */
const StaffPos = () => {
  const { user } = useAuth();
  const tabsKey = `${TABS_KEY}_${user?.email || 'pos'}`;
  const [initial] = useState(() => readTabs(user?.email || 'pos'));
  const initialTab = initial.tabs.find((tab) => tab.id === initial.activeId);
  const [tabs, setTabs] = useState(initial.tabs); // the active tab's data lives in cart / customer / voucherCodes
  const [activeId, setActiveId] = useState(initial.activeId);
  const [now, setNow] = useState(() => Date.now()); // ticks every 15 s: the 30-minute hold of each sale
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 15000);
    return () => clearInterval(timer);
  }, []);
  const { print: printReceipt, status: printStatus, reset: resetPrint } = useReceiptPrinter();
  const { setPosCartCount, shift, shiftError, setShift, refreshShift } = useStaffPos();
  const toast = useToast();
  const navigate = useNavigate();
  const confirm = useConfirm();
  const [keyword, setKeyword] = useState('');
  const [composing, setComposing] = useState(false);
  const [searchedKeyword, setSearchedKeyword] = useState('');
  const [products, setProducts] = useState([]);
  const [productsLoading, setProductsLoading] = useState(false);
  const [reloadProductsKey, setReloadProductsKey] = useState(0);
  const [cameraOpen, setCameraOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false); // "Thao tác": Phóng to, Đổi / trả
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
  const liveTabs = tabs.map((tab) => (tab.id === activeId ? { ...tab, cart, customer, voucherCodes } : tab));
  const liveTabsJson = JSON.stringify({ tabs: liveTabs, activeId });
  useEffect(() => {
    try { localStorage.setItem(tabsKey, liveTabsJson); } catch { /* storage unavailable: kept for this page only */ }
  }, [tabsKey, liveTabsJson]);

  // the 30-minute hold lives on the server: its expiry is copied into the tab (the server's clock decides)
  const applyHold = (id, hold) => {
    if (!hold?.expiresAt) return;
    setTabs((current) => current.map((tab) => (tab.id === id ? { ...tab, expiresAt: Date.parse(hold.expiresAt) } : tab)));
  };
  const openHoldFor = (id) => {
    posApi.startHold(id).then((hold) => applyHold(id, hold)).catch(() => {});
  };
  const closeHoldFor = (ids) => {
    ids.forEach((id) => posApi.closeHold(id).catch(() => {}));
  };
  // on load: every open tab gets its server hold; a tab without one (paid elsewhere, or an old browser copy) gets a new one
  useEffect(() => {
    let cancelled = false;
    posApi.openHolds().then((holds) => {
      if (cancelled) return;
      const byKey = new Map(holds.map((hold) => [hold.holdKey, hold]));
      setTabs((current) => current.map((tab) => (byKey.has(tab.id) ? { ...tab, expiresAt: Date.parse(byKey.get(tab.id).expiresAt) } : tab)));
      tabs.filter((tab) => !byKey.has(tab.id)).forEach((tab) => openHoldFor(tab.id));
    }).catch(() => {});
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // a sale is held 30 minutes: an empty one that ran out goes away by itself, one with items waits for "Gia hạn"
  const expiredOf = (tab) => minutesLeft(tab, now) <= 0;
  const activeTab = liveTabs.find((tab) => tab.id === activeId);
  const activeExpired = Boolean(activeTab) && expiredOf(activeTab);
  const emptyExpiredKey = liveTabs.filter((tab) => expiredOf(tab) && !tab.cart.length).map((tab) => tab.id).join(',');
  useEffect(() => {
    if (!emptyExpiredKey) return;
    const gone = emptyExpiredKey.split(',');
    // eslint-disable-next-line react-hooks/exhaustive-deps
    removeTabs(gone);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [emptyExpiredKey]);
  const extendTab = (id) => {
    posApi.extendHold(id).then((hold) => {
      applyHold(id, hold);
      setNow(Date.now());
      toast.success(`Đã gia hạn thêm ${TAB_MINUTES} phút`);
    }).catch((err) => toast.error(err.message));
  };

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
      posApi.quote({ customerId: customer?.customerId ?? null, ...cartPayload(cart), voucherCodes })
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

  const addVariant = (variant, productName, thumbnailUrl = null) => {
    if (activeExpired) {
      toast.warning(`Đơn đã quá ${TAB_MINUTES} phút: bấm “Gia hạn” để tiếp tục bán`);
      return;
    }
    if (variant.stock <= 0) {
      toast.warning(`${variant.sku} đã hết hàng`);
      return;
    }
    const isSame = (item) => !item.pairKey && item.variantId === variant.variantId;
    const line = cart.find(isSame);
    if (line && line.quantity >= variant.stock) {
      toast.warning(`${variant.sku} chỉ còn ${variant.stock} sản phẩm`);
      return;
    }
    setCart((current) => (current.some(isSame)
      ? current.map((item) => (isSame(item) ? { ...item, quantity: item.quantity + 1 } : item))
      : [...current, { ...variant, productName, thumbnailUrl, quantity: 1 }]));
  };

  /** "Bán cặp": two shirts of one product at the pair price; the same two shirts again add one pair. */
  const addPair = (first, second, product) => {
    if (activeExpired) {
      toast.warning(`Đơn đã quá ${TAB_MINUTES} phút: bấm “Gia hạn” để tiếp tục bán`);
      return;
    }
    const ids = [first.variantId, second.variantId].sort((a, b) => a - b).join('-');
    const existing = cart.find((item) => item.pairKey && item.pairIds === ids);
    const limit = pairLimit({ first, second });
    if ((existing?.quantity || 0) >= limit) {
      toast.warning(limit === 0 ? 'Cặp áo này đã hết hàng' : `Chỉ còn đủ hàng cho ${limit} cặp`);
      return;
    }
    setCart((current) => (existing
      ? current.map((item) => (item === existing ? { ...item, quantity: item.quantity + 1 } : item))
      : [...current, {
        pairKey: `pair-${Date.now()}`, pairIds: ids, first, second, quantity: 1,
        productName: product.productName, thumbnailUrl: product.thumbnailUrl, pairPrice: product.pairPrice,
      }]));
    toast.success(`Đã thêm cặp ${first.color}/${first.size} + ${second.color}/${second.size}`);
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

  /**
   * Typed or +/- quantity of a cart line, by its key (variantId of a single shirt, pairKey of a pair): at most the
   * stock on hand, for a pair the number of pairs both shirts allow.
   */
  const setQuantity = (key, quantity) => setCart((current) => current
    .map((item) => (lineKey(item) === key
      ? { ...item, quantity: Math.min(item.pairKey ? pairLimit(item) : item.stock, quantity) } : item))
    .filter((item) => item.quantity > 0));
  const removeLine = (key) => setCart((current) => current.filter((item) => lineKey(item) !== key));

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
    openHoldFor(tab.id);
  };

  /** Removes a tab (paid or dropped); the neighbour on the left is shown, a new empty one when it was the last. */
  const removeTab = (id) => {
    const index = liveTabs.findIndex((tab) => tab.id === id);
    let remaining = liveTabs.filter((tab) => tab.id !== id);
    if (!remaining.length) remaining = [newTabOf(1)];
    setTabs(remaining);
    closeHoldFor([id]);
    if (remaining.length === 1 && remaining[0].cart.length === 0 && !liveTabs.includes(remaining[0])) openHoldFor(remaining[0].id);
    if (id === activeId) showTab(remaining[Math.max(0, index - 1)]);
  };

  /** Several tabs at once (the empty ones that ran out of time). */
  const removeTabs = (ids) => {
    let remaining = liveTabs.filter((tab) => !ids.includes(tab.id));
    if (!remaining.length) remaining = [newTabOf(Math.max(...liveTabs.map((item) => item.no)) + 1)];
    setTabs(remaining);
    closeHoldFor(ids);
    if (!liveTabs.some((tab) => tab.id === remaining[0].id)) openHoldFor(remaining[0].id);
    if (ids.includes(activeId)) showTab(remaining[0]);
  };

  const closeTab = async (tab) => {
    if (tab.cart.length) {
      const ok = await confirm({
        title: `Đóng Đơn ${tab.no}?`,
        message: `${tab.customer?.fullName || 'Chưa chọn khách'}: ${unitsOf(tab.cart)} sản phẩm chưa thanh toán sẽ bị bỏ. Chưa có gì được ghi nhận nên không ảnh hưởng tồn.`,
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

  // one voucher of each group per order (discount, gift; free shipping does not exist at the counter): picking another
  // voucher of a group replaces the one of that group
  const groupOfCode = (code) => {
    const option = voucherOptions.find((item) => item.code === code);
    return option ? option.group || groupOfType(option.discountType) : 'discount';
  };
  const chooseVoucher = (code) => {
    setVoucherOpen(false);
    const group = groupOfCode(code);
    setVoucherCodes((current) => [...current.filter((item) => groupOfCode(item) !== group), code]);
  };
  const removeVoucher = (code) => setVoucherCodes((current) => current.filter((item) => item !== code));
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
  const [cashOpen, setCashOpen] = useState(false); // "Thu / chi trong ca"
  const [reportOpen, setReportOpen] = useState(false); // report of the open shift
  const [exchangeReceipt, setExchangeReceipt] = useState(null); // new invoice of an exchange, for its receipt
  const returnDone = ({ returned, exchangeInvoice }) => {
    setReturning(false);
    const refund = Number(returned.refundAmount);
    toast.success(`${returned.returnCode}: nhận lại hàng ${formatCurrency(returned.returnedValue)}${refund > 0
      ? `, hoàn khách ${formatCurrency(refund)} (${returned.refundMethod === 'cash' ? 'tiền mặt' : 'admin sẽ chuyển khoản'})` : ''}`);
    if (exchangeInvoice) setExchangeReceipt(exchangeInvoice);
    loadProducts();
    refreshShift(); // a cash refund leaves the drawer
  };

  // ---- đóng ca: the figures are read again first (sales of other devices, refunds). Unpaid tabs do not block it: after
  // a confirmation they stay saved on this device and come back when the seller opens the next shift.
  const [closingShift, setClosingShift] = useState(false);
  const [closedShift, setClosedShift] = useState(null); // report of the shift just closed
  const unpaidList = liveTabs.filter((tab) => tab.cart.length > 0)
    .map((tab) => ({ id: tab.id, no: tab.no, units: unitsOf(tab.cart), customerName: tab.customer?.fullName || null }));
  const unpaidTabs = unpaidList.length;
  const startClosingShift = async () => {
    setMenuOpen(false);
    await refreshShift();
    setClosingShift(true);
  };
  const shiftClosed = (closed) => {
    setClosingShift(false);
    setClosedShift(closed);
    setShift(null);
    toast.success(`Đã đóng ca #${closed.shiftId}`);
  };

  const pay = async (payments) => {
    setPayBusy(true);
    setPayError('');
    try {
      const detail = await posApi.checkout({
        holdKey: activeId,
        customerId: customer?.customerId ?? null,
        ...cartPayload(cart),
        voucherCodes: quote?.appliedVouchers.map((voucher) => voucher.code) || [],
        payments,
      });
      setPaying(false);
      setReceipt(detail);
      toast.success(`Thanh toán thành công ${detail?.invoice?.invoiceCode || ''}`.trim());
      if (tabs.length > 1) toast.info(`Còn ${tabs.length - 1} đơn đang chờ ở các tab phía trên`);
      refreshShift(); // the cash of the sale is in the drawer now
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

  // selling needs an open shift: without one the seller counts the drawer and opens it
  if (shift === undefined) return <Loading text="Đang kiểm tra ca làm việc..." />;
  if (shiftError && !shift) return <ErrorState title="Không kiểm tra được ca làm việc" message={shiftError} onRetry={refreshShift} />;
  if (!shift) {
    return (
      <>
        <OpenShiftForm isAdmin={user?.role === 'admin'} pendingTabs={unpaidTabs} onOpened={(opened) => { setShift(opened); toast.success(`Đã mở ca #${opened.shiftId}`); }} />
        {closedShift && <ShiftReportModal shift={closedShift} onClose={() => setClosedShift(null)} />}
      </>
    );
  }

  return (
    <div className="space-y-4">
      {/* one screen, no page scroll on a computer: header 4rem + main padding 3rem; each column scrolls inside itself */}
      <div className="grid grid-cols-1 lg:grid-cols-10 gap-4 lg:h-[calc(100dvh-7rem)]">
        <section className="lg:col-span-7 flex flex-col gap-4 min-h-0">
          <div className={card}>
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <h2 className="text-sm font-semibold text-primary-700 inline-flex items-center gap-2 whitespace-nowrap">
                <FileText className="w-4 h-4" /> Hóa đơn chờ <span className="font-normal text-gray-400">({tabs.length}/{MAX_TABS})</span>
              </h2>
              <div className="flex items-center gap-2">
                <button type="button" onClick={startClosingShift}
                  title={`Ca #${shift.shiftId} mở lúc ${formatDateTime(shift.openedAt, { seconds: false })}. Bấm để đếm két và đóng ca`}
                  className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-emerald-200 bg-emerald-50 text-sm text-emerald-800 hover:bg-emerald-100 whitespace-nowrap">
                  <Wallet className="w-4 h-4" /> Ca #{shift.shiftId}
                  <span className="hidden xl:inline text-emerald-600">· két {formatCurrency(shift.expectedCash)}</span>
                </button>
                <div className="relative" onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) setMenuOpen(false); }}>
                  <button type="button" onClick={() => setMenuOpen((open) => !open)} aria-expanded={menuOpen} aria-haspopup="menu"
                    className="px-3 py-1.5 rounded-xl border border-gray-200 bg-white text-sm font-medium text-gray-700 hover:bg-gray-50 inline-flex items-center gap-1.5 whitespace-nowrap">
                    <span className="relative flex w-2 h-2"><span className="relative w-2 h-2 rounded-full bg-red-500" /></span>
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
                      <button type="button" role="menuitem" onClick={() => { setMenuOpen(false); setCashOpen(true); }} className={menuItem}>
                        <ArrowDownUp className="w-4 h-4" /> Thu / chi trong ca
                      </button>
                      <button type="button" role="menuitem" onClick={() => { setMenuOpen(false); refreshShift(); setReportOpen(true); }} className={menuItem}>
                        <BarChart3 className="w-4 h-4" /> Báo cáo ca hiện tại
                      </button>
                      <button type="button" role="menuitem" onClick={startClosingShift} className={menuItem}>
                        <LockKeyhole className="w-4 h-4" /> Đóng ca #{shift.shiftId} (đếm két)
                      </button>
                    </div>
                  )}
                </div>
                <button type="button" onClick={addTab} title="Đơn mới cho khách tiếp theo; đơn đang bán vẫn giữ"
                  className="btn-primary px-3 py-1.5 text-sm inline-flex items-center gap-1.5 whitespace-nowrap"><Plus className="w-4 h-4" /> <span className="sm:hidden">Đơn mới</span><span className="hidden sm:inline">Tạo hóa đơn mới</span></button>
              </div>
            </div>
            <div className="flex gap-3 overflow-x-auto pb-1" role="tablist" aria-label="Các đơn đang bán">
              {liveTabs.map((tab) => {
                const active = tab.id === activeId;
                const units = unitsOf(tab.cart);
                return (
                  <div key={tab.id} role="presentation"
                    className={`relative shrink-0 w-44 rounded-xl border p-3 transition ${active ? 'border-primary-400 bg-primary-50/60 ring-1 ring-primary-400' : 'border-gray-200 bg-white hover:border-primary-200'}`}>
                    <button type="button" role="tab" aria-selected={active} onClick={() => switchTab(tab.id)} className="block w-full text-left pr-5">
                      <span className="block text-sm font-semibold text-gray-900">Đơn {tab.no}</span>
                      <span className="block text-xs text-gray-500 truncate">{tab.customer?.fullName || 'Chưa chọn khách'}</span>
                      <span className={`inline-block mt-1.5 text-[11px] font-medium rounded-full px-2 py-0.5 ${active ? 'bg-primary-100 text-primary-700'
                        : units > 0 ? 'bg-amber-50 text-amber-700' : 'bg-gray-100 text-gray-500'}`}>
                        {active ? 'Đang bán' : units > 0 ? 'Chờ xử lý' : 'Trống'}
                      </span>
                      <span className="block mt-1 text-xs text-gray-500">{units} sản phẩm</span>
                      <span className={`block text-[11px] ${expiredOf(tab) ? 'font-semibold text-red-600' : minutesLeft(tab, now) <= 5 ? 'text-amber-600' : 'text-gray-400'}`}>
                        {expiredOf(tab) ? 'Hết hạn' : `Còn ${minutesLeft(tab, now)} phút`}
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
              <h2 className="text-sm font-semibold text-primary-700 inline-flex items-center gap-2"><PackageSearch className="w-4 h-4" /> Sản phẩm</h2>
              <button type="button" onClick={() => setCameraOpen(true)} title="Quét mã QR / mã vạch bằng camera"
                className="px-3 py-1.5 rounded-xl border border-gray-200 bg-white text-sm font-medium text-gray-700 hover:bg-gray-50 inline-flex items-center gap-1.5">
                <Camera className="w-4 h-4" /> Quét mã
              </button>
            </div>
            <div className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden">
              <PosProductPicker inline open
                search={{
                  keyword,
                  setKeyword,
                  onCompositionStart: () => setComposing(true),
                  onCompositionEnd: (event) => { setComposing(false); setKeyword(event.currentTarget.value); },
                }}
                products={products} loading={productsLoading} searchedKeyword={searchedKeyword} cart={cart} sizeTags={sizeTags}
                onAdd={(variant, product) => addVariant(variant, product.productName, product.thumbnailUrl)}
                onAddPair={addPair} />
            </div>
          </div>
        </section>

        <section className="lg:col-span-3 min-h-0 flex flex-col gap-3">
          <div className="flex-1 min-h-0 overflow-y-auto space-y-3 lg:pr-1">
          <div className={card}>
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <h2 className="text-sm font-semibold text-primary-700 inline-flex items-center gap-2 whitespace-nowrap"><UserRound className="w-4 h-4" /> Khách hàng</h2>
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
                {!phoneMessage && !showSuggestions && <p className="text-xs text-amber-700">Bắt buộc chọn khách (tên + SĐT) trước khi thanh toán</p>}
              </div>
            )}
          </div>

          <div className={`${card} flex flex-col`}>
            <div className="flex items-center justify-between gap-2 mb-3">
              <h2 className="text-sm font-semibold text-primary-700 inline-flex items-center gap-2"><ShoppingCart className="w-4 h-4" /> Giỏ hàng
                {cart.length > 0 && <span className="text-xs font-normal text-gray-400">({unitsOf(cart)} sản phẩm)</span>}
              </h2>
              {cart.length > 0 && (
                <button type="button" onClick={clearCart} className="px-2 py-1 text-xs text-gray-500 hover:text-red-600 inline-flex items-center gap-1">
                  <Trash2 className="w-3.5 h-3.5" /> Xoá giỏ
                </button>
              )}
            </div>
            {activeExpired && (
              <div className="mb-3 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                <p>Đơn đã quá {TAB_MINUTES} phút, chưa thể thanh toán.</p>
                <button type="button" onClick={() => extendTab(activeId)} className="mt-1.5 rounded-lg bg-red-600 px-3 py-1 font-semibold text-white hover:bg-red-700">
                  Gia hạn thêm {TAB_MINUTES} phút
                </button>
              </div>
            )}
            {cart.length === 0 ? <p className="text-sm text-gray-500 py-6 text-center">Chọn sản phẩm bên trái hoặc quét mã để thêm vào giỏ.</p> : (
              <ul className="max-h-[22rem] overflow-y-auto overflow-x-hidden divide-y divide-gray-100 rounded-xl border border-gray-100">
                {cart.map((item) => {
                  if (item.pairKey) {
                    const index = cart.filter((other) => other.pairKey).indexOf(item) + 1;
                    const pairLines = quote?.lines.filter((quoted) => quoted.pairKey === `pair-${index}`) || [];
                    const total = pairLines.reduce((sum, quoted) => sum + Number(quoted.lineTotal), 0);
                    const pairPrice = pairLines[0]?.pairPrice ?? item.pairPrice;
                    return (
                      <li key={item.pairKey} className="flex gap-3 p-3">
                        <ProductThumb url={item.thumbnailUrl} name={item.productName} className="w-12 h-12 shrink-0" />
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-medium text-gray-900 truncate">
                            <span className="mr-1.5 rounded-md bg-primary-600 px-1.5 py-0.5 text-[10px] font-bold text-white">Áo cặp</span>{item.productName}
                          </p>
                          <p className="text-[11px] text-gray-500">Áo 1: {item.first.color} / {item.first.size} · Áo 2: {item.second.color} / {item.second.size}</p>
                          <div className="mt-1.5 flex items-center justify-between gap-2">
                            <QuantityStepper value={item.quantity} min={1} max={Math.max(pairLimit(item), 1)} size="sm" label={`Số cặp ${item.productName}`}
                              onCommit={(quantity) => setQuantity(item.pairKey, quantity)} />
                            <span className="text-sm font-semibold text-primary-600 whitespace-nowrap">
                              <MoneyText value={pairLines.length ? total : Number(pairPrice || 0) * item.quantity} />
                            </span>
                          </div>
                        </div>
                        <button type="button" onClick={() => removeLine(item.pairKey)} className="self-start p-1 text-gray-400 hover:text-red-600" aria-label={`Bỏ cặp ${item.productName} khỏi giỏ`}><Trash2 className="w-4 h-4" /></button>
                      </li>
                    );
                  }
                  const line = quote?.lines.find((quoted) => !quoted.pairKey && quoted.variantId === item.variantId);
                  const unit = line?.unitPrice ?? item.price;
                  const original = line?.originalUnitPrice ?? item.originalPrice;
                  return (
                    <li key={item.variantId} className="flex gap-3 p-3">
                      <ProductThumb url={item.thumbnailUrl} name={item.productName} className="w-12 h-12 shrink-0" />
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-medium text-gray-900 truncate">{item.productName}</p>
                        <p className="text-[11px] text-gray-500">
                          <span className="font-mono">{item.sku}</span> · Size {item.size} · {item.color}
                          {' · '}{Number(original || 0) > Number(unit) && <span className="text-gray-400 line-through mr-1"><MoneyText value={original} /></span>}<MoneyText value={unit} />
                        </p>
                        <div className="mt-1.5 flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <QuantityStepper value={item.quantity} min={1} max={item.stock} size="sm" label={`Số lượng ${item.sku}`}
                              onCommit={(quantity) => setQuantity(item.variantId, quantity)} />
                            <span className="text-[11px] text-gray-400">còn {item.stock}</span>
                          </div>
                          <span className="text-sm font-semibold text-primary-600 whitespace-nowrap"><MoneyText value={line?.lineTotal ?? item.price * item.quantity} /></span>
                        </div>
                      </div>
                      <button type="button" onClick={() => removeLine(item.variantId)} className="self-start p-1 text-gray-400 hover:text-red-600" aria-label={`Bỏ ${item.sku} khỏi giỏ`}><Trash2 className="w-4 h-4" /></button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
          <div className={card}>
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <h2 className="text-sm font-semibold text-primary-700 inline-flex items-center gap-2 whitespace-nowrap"><Ticket className="w-4 h-4" /> Voucher</h2>
              {customer && cart.length > 0 && <span className="text-[11px] font-medium rounded-full bg-amber-50 text-amber-700 px-2 py-0.5">Tự động đề xuất</span>}
            </div>
            <div className="relative space-y-2">
              {voucherCodes.map((code) => {
                const applied = quote?.appliedVouchers.find((voucher) => voucher.code === code);
                const refused = rejected.find((voucher) => voucher.code === code);
                const option = voucherOptions.find((item) => item.code === code);
                return refused ? (
                  <div key={code} className="text-xs px-3 py-2 rounded-xl bg-red-50 text-red-700 flex justify-between items-center gap-2">
                    <span className="min-w-0"><strong className="font-mono">{code}</strong> · {refused.message}</span>
                    <button type="button" onClick={() => removeVoucher(code)} aria-label={`Gỡ ${code}`} className="p-0.5 rounded hover:bg-black/5"><X className="w-3.5 h-3.5" /></button>
                  </div>
                ) : (
                  <div key={code} className="rounded-xl border border-green-200 bg-green-50 px-3 py-2.5 text-sm text-green-900">
                    <div className="flex items-start justify-between gap-2">
                      <p className="font-semibold inline-flex items-center gap-1.5"><CheckCircle2 className="w-4 h-4 text-green-600" />
                        Đang áp dụng voucher{option?.recommended ? ' tốt nhất' : ''}</p>
                      <span className="inline-flex gap-1 shrink-0">
                        <button type="button" onClick={() => setVoucherOpen((open) => !open)} className="px-2 py-0.5 rounded-md text-xs font-semibold text-green-800 hover:bg-green-100">Đổi</button>
                        <button type="button" onClick={() => removeVoucher(code)} aria-label={`Gỡ ${code}`} className="p-0.5 rounded hover:bg-green-100"><X className="w-3.5 h-3.5" /></button>
                      </span>
                    </div>
                    <div className="mt-1 flex items-center justify-between gap-2">
                      <span className="font-mono font-semibold">{code}</span>
                      {option?.summary && <span className="text-[11px] rounded-md bg-white/70 border border-green-200 px-1.5 py-0.5 truncate">{option.summary}</span>}
                    </div>
                    {applied?.discountType === 'gift' ? (() => {
                      const gift = quote?.gifts?.find((item) => item.voucherCode === code);
                      return (
                        <div className="mt-1.5 flex items-center gap-2 rounded-lg bg-white/80 border border-amber-200 px-2 py-1.5 text-xs text-amber-900">
                          {gift?.imageUrl ? <img src={gift.imageUrl} alt="" className="h-8 w-8 rounded object-cover" /> : <Gift className="h-4 w-4" aria-hidden="true" />}
                          <span className="flex-1 min-w-0">Lấy quà đưa khách: <b>{gift?.name || 'quà tặng'}</b> × {gift?.quantity ?? 1}{gift?.sku ? <span className="font-mono text-[10px] text-amber-700"> · {gift.sku}</span> : null}</span>
                          <strong>0 ₫</strong>
                        </div>
                      );
                    })() : (
                      <div className="mt-1 flex justify-between text-xs">
                        <span className="text-green-700">Giá trị giảm</span>
                        <strong>{applied ? `-${formatCurrency(applied.discountAmount)}` : 'đang tính...'}</strong>
                      </div>
                    )}
                  </div>
                );
              })}
              {(!voucherCodes.length || usableVouchers > 0) && (
                <button type="button" onClick={() => setVoucherOpen((open) => !open)}
                  aria-expanded={voucherOpen} aria-haspopup="listbox"
                  className="w-full input-field py-2 pl-9 pr-8 text-left text-sm relative">
                  <Ticket className="w-4 h-4 text-primary-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  {!customer ? `Voucher (${voucherOptions.length}) · chọn khách để áp dụng`
                    : !cart.length ? 'Thêm sản phẩm để áp dụng voucher'
                      : usableVouchers > 0 ? `${voucherCodes.length ? 'Thêm / đổi voucher' : 'Chọn voucher'} (${usableVouchers} dùng được)` : 'Không có voucher dùng được'}
                  <ChevronDown className="w-4 h-4 text-gray-400 absolute right-3 top-1/2 -translate-y-1/2" />
                </button>
              )}
              {voucherOpen && (
                <ul role="listbox" aria-label="Voucher của khách"
                  className="absolute z-30 top-full mt-1 w-full max-h-80 overflow-y-auto bg-white border border-gray-200 rounded-xl shadow-xl py-1">
                  {voucherOptions.length === 0 && <li className="px-3 py-2 text-sm text-gray-500">Không có voucher nào đang chạy.</li>}
                  {[...voucherOptions].sort((a, b) => Number(b.eligible) - Number(a.eligible)).map((option) => {
                    const chosen = voucherCodes.includes(option.code);
                    const optionGroup = option.group || groupOfType(option.discountType);
                    const replaces = voucherCodes.some((code) => groupOfCode(code) === optionGroup);
                    return (
                      <li key={option.code}>
                        <button type="button" role="option" aria-selected={chosen} disabled={!option.eligible || chosen}
                          onClick={() => chooseVoucher(option.code)}
                          className="w-full text-left px-3 py-2 hover:bg-gray-50 disabled:hover:bg-white disabled:cursor-not-allowed flex justify-between gap-3">
                          <span className={`min-w-0 ${option.eligible ? '' : 'opacity-50'}`}>
                            <span className={`mr-1.5 inline-flex rounded-full px-1.5 py-0.5 text-[10px] font-semibold ${GROUP_TONES[optionGroup]}`}>
                              {VOUCHER_GROUPS.find((item) => item.value === optionGroup)?.short}
                            </span>
                            <span className="font-mono font-semibold text-sm">{option.code}</span>
                            {option.recommended && option.eligible && <span className="ml-1.5 text-[10px] font-semibold text-primary-600">Giảm nhiều nhất</span>}
                            <span className="block text-xs text-gray-500 truncate">{option.title || option.summary}</span>
                          </span>
                          <span className="text-xs text-right shrink-0">
                            {chosen ? <span className="text-gray-400">Đang dùng</span>
                              : option.eligible ? (
                                <span className="font-semibold text-green-600">
                                  {replaces ? 'Đổi sang · ' : ''}{optionGroup === 'gift' ? 'Quà 0 ₫' : `-${formatCurrency(option.discountAmount)}`}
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
            <button type="button" disabled={!cart.length || !quote || Boolean(quoteError) || rejected.length > 0 || activeExpired || !customer}
              onClick={() => { setPayError(''); setPaying(true); }}
              className="btn-primary w-full py-3.5 text-base font-bold shadow-lg disabled:opacity-50 flex items-center justify-between px-5">
              <span>Thanh toán</span>
              <span>{cart.length > 0 && quote ? formatCurrency(total) : ''}</span>
            </button>
            {rejected.length > 0 && <p className="mt-1 text-xs text-red-600">Gỡ các voucher không dùng được trước khi thanh toán.</p>}
            {cart.length > 0 && !customer && (
              <p className="mt-1 text-xs text-amber-700">Chọn khách hàng (tìm theo SĐT) hoặc bấm "Thêm khách hàng" (tên + SĐT) trước khi thanh toán.</p>
            )}
          </div>
        </section>
      </div>

      <CameraScanModal open={cameraOpen} onClose={() => setCameraOpen(false)} onCode={scan} />

      {returning && <ReturnModal onClose={() => setReturning(false)} onDone={returnDone} />}
      {reportOpen && <ShiftReportModal shift={shift} onClose={() => setReportOpen(false)} />}
      {cashOpen && (
        <CashMovementModal shift={shift} onClose={() => setCashOpen(false)}
          onRecorded={(updated, type, amount) => {
            setShift(updated);
            toast.success(`Đã ghi ${type === 'out' ? 'chi' : 'thu'} ${formatCurrency(amount)}`);
          }} />
      )}
      {closingShift && (
        <CloseShiftModal shift={shift} unpaidTabs={unpaidList} onClose={() => setClosingShift(false)} onClosed={shiftClosed} />
      )}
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
        onSaved={(saved) => { setCreatingCustomer(false); setCustomer(saved); setPhoneMessage(''); toast.success(`Đã thêm khách hàng ${saved.customerCode} · ${saved.fullName}`); }} />


    </div>
  );
};

export default StaffPos;
