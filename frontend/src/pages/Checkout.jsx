import { useState, useEffect, useCallback, useRef } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Truck, CreditCard, Wallet, MapPin, CheckCircle2, AlertCircle, ShoppingBag, Loader2, Award } from 'lucide-react';
import { cartApi } from '../services/cartApi';
import ProductThumb from '../components/pos/ProductThumb';
import { invoiceApi } from '../services/invoiceApi';
import { formatCurrency } from '../utils/formatCurrency';
import Loading from '../components/shared/Loading';
import ErrorState from '../components/shared/ErrorState';
import EmptyState from '../components/shared/EmptyState';
import useCart from '../hooks/useCart';
import useAuth from '../hooks/useAuth';
import useToast from '../hooks/useToast';
import GoogleLoginButton from '../components/auth/GoogleLoginButton';
import { CHECK_FIELDS_MESSAGE } from '../services/apiClient';
import AddressPicker from '../components/account/AddressPicker';
import WalletPaymentBox from '../components/account/WalletPaymentBox';
import PaymentQR from '../components/shared/PaymentQR';
import useConfirm from '../hooks/useConfirm';
import voucherApi from '../services/voucherApi';
import VoucherCodeBox from '../components/shared/VoucherCodeBox';
import VoucherPickerModal from '../components/shared/VoucherPickerModal';
import { genderTag } from '../utils/genderLabels';
import { calculateShippingFee, FREESHIP_THRESHOLD, isInnerRegion } from '../utils/shipping';
import { computeOnlineRemainingToPay } from '../utils/returns';
import { calculateOrderPoints } from '../utils/loyaltyPoints';


const Checkout = () => {
  const location = useLocation();
  const { refreshCart, isSelected } = useCart();
  const { isAuthenticated, refreshUser } = useAuth();
  const toast = useToast();
  const confirm = useConfirm();
  // Vouchers the customer applied on the cart page (first pricing); the codes applied here are kept in codesRef.
  const [initialCodes] = useState(() => location.state?.voucherCodes || []);
  const codesRef = useRef(initialCodes);
  const [voucherMessage, setVoucherMessage] = useState('');
  const [applying, setApplying] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  // "Mua ngay" sends the one line it just added; otherwise the lines ticked in the cart are ordered.
  const [forcedIds] = useState(() => location.state?.cartItemIds || null);

  const [cartItems, setCartItems] = useState([]);
  const [subtotal, setSubtotal] = useState(0);
  const [discount, setDiscount] = useState(0);
  const [shipping, setShipping] = useState(0);
  const [grandTotal, setGrandTotal] = useState(0);
  const [appliedVouchers, setAppliedVouchers] = useState([]);
  // Codes chosen on the cart page that are no longer usable (e.g. used meanwhile), with the reason.
  const [rejectedVouchers, setRejectedVouchers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [orderData, setOrderData] = useState(null);
  const [simulatingQr, setSimulatingQr] = useState(false);

  // Delivery address chosen from the address book (the default one first); the invoice keeps a snapshot of it.
  const [deliveryAddress, setDeliveryAddress] = useState(null);
  const deliveryAddressRef = useRef(null);
  useEffect(() => {
    deliveryAddressRef.current = deliveryAddress;
  }, [deliveryAddress]);
  const addressIdRef = useRef(null); // the address the shown totals were computed for
  const [note, setNote] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('cod');
  // Part paid from Ví LoveTee (0 = not used); never more than the total.
  const [walletAmount, setWalletAmount] = useState(0);
  const walletPart = Math.min(walletAmount || 0, grandTotal);
  const restToPay = grandTotal - walletPart;
  const estimatedPoints = calculateOrderPoints({
    subtotalAmount: subtotal,
    discountAmount: discount,
    shippingFee: shipping,
    grandTotal,
  }).points;

  // how the shipping fee was computed: { zone: "Liên miền", weightGrams, free }
  const [shippingInfo, setShippingInfo] = useState(null);
  const applyPreview = useCallback((preview) => {
    const addr = deliveryAddressRef.current;
    const sub = Number(preview?.subtotalAmount) || 0;
    const disc = Number(preview?.discountAmount) || 0;
    const fee = preview?.shippingFee !== undefined
      ? Number(preview?.shippingFee)
      : calculateShippingFee(sub, addr);
    setSubtotal(sub);
    setDiscount(disc);
    setShipping(fee);
    setShippingInfo({
      zone: preview?.shippingZone || (isInnerRegion(addr) ? 'Nội tỉnh (TP.HCM)' : 'Ngoại tỉnh / Toàn quốc'),
      weightGrams: preview?.shippingWeightGrams,
      free: fee === 0,
    });
    setGrandTotal(Number(preview?.grandTotal) || Math.max(0, sub - disc + fee));
    setAppliedVouchers(preview?.appliedVouchers || []);
    codesRef.current = (preview?.appliedVouchers || []).map((voucher) => voucher.code);
  }, []);

  const loadCheckoutData = useCallback(async () => {
    try {
      setLoading(true);
      setLoadError('');
      const cart = await cartApi.getCart();
      const all = cart?.items || [];
      // only the ticked lines are ordered (and leave the cart); the others stay in it
      const items = forcedIds ? all.filter((item) => forcedIds.includes(item.cartItemId)) : all.filter(isSelected);
      setCartItems(items);
      if (items.length === 0) return;

      const preview = await cartApi.previewCheckout({ addressId: addressIdRef.current, voucherCodes: initialCodes, cartItemIds: items.map((item) => item.cartItemId) });
      applyPreview(preview);
      setRejectedVouchers(preview?.rejectedVouchers || []);
    } catch (err) {
      setLoadError(err.message);
    } finally {
      setLoading(false);
    }
  }, [initialCodes, forcedIds, isSelected, applyPreview]);

  useEffect(() => {
    loadCheckoutData();
  }, [loadCheckoutData]);

  // The shipping fee depends on the delivery province and the weight: chosen / changed address = totals again
  // (without the full-page loading)
  const addressId = deliveryAddress?.addressId ?? null;
  useEffect(() => {
    if (addressIdRef.current === addressId) return;
    addressIdRef.current = addressId;
    if (!cartItems.length) return;
    cartApi.previewCheckout({ addressId, voucherCodes: codesRef.current, cartItemIds: cartItems.map((item) => item.cartItemId) })
      .then(applyPreview)
      .catch((err) => toast.error(err.message));
  }, [addressId, cartItems, applyPreview, toast]);

  const checkoutQrDue = computeOnlineRemainingToPay(orderData);
  const checkoutOrderId = orderData?.invoiceId;
  useEffect(() => {
    if (checkoutOrderId) window.scrollTo(0, 0);
  }, [checkoutOrderId]);
  useEffect(() => {
    if (!checkoutOrderId || checkoutQrDue <= 0) return undefined;
    const timer = setInterval(() => {
      invoiceApi.getInvoice(checkoutOrderId)
        .then((latest) => {
          if (latest) setOrderData(latest);
        })
        .catch(() => {});
    }, 2500);
    return () => clearInterval(timer);
  }, [checkoutOrderId, checkoutQrDue]);

  const handleSimulateOrderQrPaid = async () => {
    if (!orderData?.invoiceId) return;
    setSimulatingQr(true);
    try {
      const updated = await invoiceApi.simulatePayment(orderData.invoiceId);
      setOrderData(updated);
      refreshUser().catch(() => {});
      toast.success(`Đã xác nhận thanh toán QR cho đơn ${updated.invoiceCode}`);
    } catch (err) {
      toast.error(err.message || 'Không giả lập được thanh toán QR');
    } finally {
      setSimulatingQr(false);
    }
  };

  /** Prices the order again with these codes (same preview as the cart page); returns the preview. */
  const previewWith = async (codes) => {
    const preview = await cartApi.previewCheckout({
      addressId: addressIdRef.current, voucherCodes: codes, cartItemIds: cartItems.map((item) => item.cartItemId),
    });
    applyPreview(preview);
    return preview;
  };

  /** A typed code: checked first (exact reason from the backend), then the order is priced with every applied code. */
  const applyVoucher = async (code) => {
    if (appliedVouchers.some((voucher) => voucher.code === code)) {
      setVoucherMessage('Mã này đã được áp dụng');
      return false;
    }
    setApplying(true);
    setVoucherMessage('');
    try {
      const check = await voucherApi.validate(code, subtotal, shipping);
      if (!check.valid) {
        setVoucherMessage(check.message);
        return false;
      }
      const preview = await previewWith([...codesRef.current, code]);
      const rejected = preview?.rejectedVouchers?.find((voucher) => voucher.code === code);
      if (rejected) {
        setVoucherMessage(rejected.message);
        return false;
      }
      return true;
    } catch (err) {
      setVoucherMessage(err.message);
      return false;
    } finally {
      setApplying(false);
    }
  };

  /** Vouchers chosen in the picker replace the applied one of the same kind (as on the cart page). */
  const applyPicked = async (picked) => {
    const kindOf = (type) => (type === 'percent' || type === 'fixed' ? 'goods' : type);
    const kinds = new Set(picked.map((voucher) => kindOf(voucher.discountType)));
    const codes = [
      ...appliedVouchers.filter((voucher) => !kinds.has(kindOf(voucher.discountType))).map((voucher) => voucher.code),
      ...picked.map((voucher) => voucher.code),
    ];
    setApplying(true);
    setVoucherMessage('');
    try {
      const preview = await previewWith(codes);
      const rejected = preview?.rejectedVouchers?.find((item) => picked.some((voucher) => voucher.code === item.code));
      if (rejected) setVoucherMessage(`${rejected.code}: ${rejected.message}`);
      setPickerOpen(false);
    } catch (err) {
      setVoucherMessage(err.message);
    } finally {
      setApplying(false);
    }
  };

  const removeVoucher = async (code) => {
    setVoucherMessage('');
    setRejectedVouchers([]);
    setApplying(true);
    try {
      await previewWith(codesRef.current.filter((item) => item !== code));
    } catch (err) {
      setVoucherMessage(err.message);
    } finally {
      setApplying(false);
    }
  };

  const handlePlaceOrder = async () => {
    if (!deliveryAddress) {
      setSubmitError('Vui lòng chọn hoặc thêm địa chỉ giao hàng.');
      toast.error(CHECK_FIELDS_MESSAGE);
      return;
    }

    const restMethod = paymentMethod === 'cod' ? 'trả khi nhận hàng' : 'chuyển khoản';
    const ok = await confirm({
      title: walletPart > 0 ? `Thanh toán ${formatCurrency(walletPart)} từ Ví LoveTee?` : 'Xác nhận đặt hàng?',
      message: walletPart > 0
        ? (restToPay > 0
          ? `Ví bị trừ ngay khi đặt; ${formatCurrency(restToPay)} còn lại ${restMethod}.`
          : 'Ví trả đủ đơn hàng này; ví bị trừ ngay khi đặt.')
        : `Bạn đặt ${cartItems.length} sản phẩm, tổng thanh toán ${formatCurrency(grandTotal)} (${restMethod}).`,
      details: [
        `Giao đến: ${deliveryAddress.fullAddress}`,
        walletPart > 0 && 'Nếu đơn bị huỷ, phần đã trả bằng ví được hoàn lại vào ví ngay.',
      ].filter(Boolean),
      confirmText: 'Đặt hàng',
    });
    if (!ok) return;

    try {
      setSubmitting(true);
      setSubmitError('');
      // Totals are computed by the backend from the ticked cart lines; the client sends which ones and the delivery details.
      const invoice = await invoiceApi.createInvoice({
        cartItemIds: cartItems.map((item) => item.cartItemId),
        addressId: deliveryAddress.addressId,
        paymentMethod: restToPay > 0 ? paymentMethod : 'wallet',
        walletAmount: walletPart > 0 ? walletPart : null,
        note: note.trim() || null,
        voucherCodes: appliedVouchers.map((voucher) => voucher.code),
      });
      setOrderData(invoice);
      toast.success(`Đặt hàng thành công ${invoice.invoiceCode}`);
      refreshCart(); // the ordered lines leave the cart, the others stay in it
      if (invoice?.paymentStatus === 'paid') {
        refreshUser().catch(() => {});
      }
    } catch (err) {
      setSubmitError(`Không thể tạo đơn hàng: ${err.message}`);
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="w-full px-4 sm:px-6 lg:px-10 py-16">
        <Loading text="Đang tải thông tin thanh toán..." />
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="w-full px-4 sm:px-6 lg:px-10 py-16">
        <ErrorState title="Không tải được thông tin thanh toán" message={loadError} onRetry={loadCheckoutData} />
      </div>
    );
  }

  if (!orderData && cartItems.length === 0) {
    return (
      <div className="w-full px-4 sm:px-6 lg:px-10 py-16">
        <EmptyState
          icon={ShoppingBag}
          title="Chưa có sản phẩm để thanh toán"
          description="Hãy tích chọn sản phẩm muốn mua trong giỏ hàng trước khi thanh toán."
          actionText="Về giỏ hàng"
          actionLink="/cart"
        />
      </div>
    );
  }

  if (orderData) {
    const remainingQr = computeOnlineRemainingToPay(orderData);
    const qrConfirmed = remainingQr === 0 && ['bank_transfer', 'vnpay'].includes(String(orderData.paymentMethod || '').toLowerCase()) && orderData.paymentStatus === 'paid';
    return (
      <div className="max-w-2xl mx-auto px-4 py-12 text-center">
        <div className="w-16 h-16 bg-green-100 text-green-600 rounded-2xl flex items-center justify-center mx-auto mb-5 shadow-sm">
          <CheckCircle2 className="w-9 h-9" />
        </div>
        <h2 className="text-3xl font-bold text-gray-900 mb-2">
          {remainingQr > 0 ? 'Đặt hàng thành công · Chờ chuyển khoản QR' : 'Đặt hàng thành công!'}
        </h2>
        <p className="text-gray-600 mb-6 text-sm">
          {remainingQr > 0
            ? `Quét mã VietQR bên dưới để thanh toán ${formatCurrency(remainingQr)} cho đơn ${orderData.invoiceCode}.`
            : 'Cảm ơn bạn đã tin tưởng LoveTee. Đơn hàng của bạn đang được xử lý và sẽ sớm được giao đến bạn.'}
        </p>

        {remainingQr > 0 && (
          <div className="mb-6 text-left space-y-3">
            <PaymentQR
              amount={remainingQr}
              content={orderData.invoiceCode}
              title={`Thanh toán VietQR đơn ${orderData.invoiceCode}`}
            />
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
              <span className="inline-flex items-center gap-2 font-medium">
                <Loader2 className="w-4 h-4 animate-spin text-amber-700" />
                Đang chờ hệ thống xác nhận chuyển khoản...
              </span>
              <button
                type="button"
                onClick={handleSimulateOrderQrPaid}
                disabled={simulatingQr}
                className="px-3.5 py-1.5 rounded-xl border border-dashed border-amber-500 bg-white text-amber-900 text-xs font-semibold hover:bg-amber-100 cursor-pointer disabled:opacity-50"
              >
                {simulatingQr ? 'Đang xác nhận...' : 'Giả lập đã chuyển khoản (demo)'}
              </button>
            </div>
          </div>
        )}

        {qrConfirmed && (
          <div className="mb-6 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800 flex items-center justify-center gap-2 font-semibold">
            <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
            Đã nhận thanh toán chuyển khoản VietQR ({formatCurrency(orderData.grandTotal)}).
          </div>
        )}

        <div className="bg-white rounded-2xl border border-gray-100 p-6 text-left mb-8 shadow-sm">
          <div className="flex justify-between border-b border-gray-100 pb-3 mb-3 text-sm">
            <span className="text-gray-500">Mã đơn hàng:</span>
            <span className="font-mono font-bold text-pink-600">{orderData.invoiceCode}</span>
          </div>
          <div className="flex justify-between border-b border-gray-100 pb-3 mb-3 text-sm">
            <span className="text-gray-500">Trạng thái thanh toán:</span>
            <span className={`px-2.5 py-0.5 rounded-full text-xs font-semibold ${orderData.paymentStatus === 'paid' ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'}`}>
              {orderData.paymentStatus === 'paid' ? 'Đã thanh toán' : 'Chờ chuyển khoản'}
            </span>
          </div>
          <div className="flex justify-between border-b border-gray-100 pb-3 mb-3 text-sm">
            <span className="text-gray-500">Người nhận:</span>
            <span className="font-semibold text-gray-900">{deliveryAddress?.recipientName} - {deliveryAddress?.phoneMasked}</span>
          </div>
          <div className="flex justify-between border-b border-gray-100 pb-3 mb-3 text-sm">
            <span className="text-gray-500">Địa chỉ:</span>
            <span className="font-semibold text-gray-900 text-right">{deliveryAddress?.fullAddress}</span>
          </div>
          <div className="flex justify-between border-b border-gray-100 pb-3 mb-3 text-sm">
            <span className="text-gray-500">Phương thức:</span>
            <span className="font-semibold text-gray-900 text-right">
              {[walletPart > 0 && `Ví LoveTee ${formatCurrency(walletPart)}`,
                restToPay > 0 && (paymentMethod === 'cod' ? 'Thanh toán khi nhận hàng' : 'Chuyển khoản VietQR')].filter(Boolean).join(' + ')}
            </span>
          </div>
          <div className="flex justify-between text-base pb-3 mb-3 border-b border-gray-100">
            <span className="font-bold text-gray-900">Tổng thanh toán:</span>
            <span className="font-bold text-pink-600">{formatCurrency(orderData.grandTotal)}</span>
          </div>
          <div className="flex justify-between items-center text-sm">
            <span className="text-gray-500 inline-flex items-center gap-1.5">
              <Award className="w-4 h-4 text-pink-600" /> Điểm tích lũy:
            </span>
            <span className="font-semibold text-pink-600 tabular-nums">
              {orderData.paymentStatus === 'paid'
                ? `+${Number(orderData.pointsEarned ?? estimatedPoints).toLocaleString('vi-VN')} điểm (đã cộng)`
                : `+${Number(orderData.estimatedPoints ?? estimatedPoints).toLocaleString('vi-VN')} điểm khi thanh toán`}
            </span>
          </div>
        </div>
        <div className="flex flex-wrap gap-3 justify-center">
          <Link
            to={`/me/orders/${orderData.invoiceId}`}
            className="inline-flex items-center justify-center px-6 py-3 bg-pink-600 hover:bg-pink-700 text-white font-semibold rounded-2xl shadow-md transition"
          >
            Xem chi tiết đơn hàng
          </Link>
          <Link
            to="/me/orders"
            className="inline-flex items-center justify-center px-6 py-3 border border-gray-200 bg-white hover:bg-gray-50 text-gray-700 font-semibold rounded-2xl transition"
          >
            Đơn mua của tôi
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="w-full px-4 sm:px-6 lg:px-10 py-12">
      {/* Stepper */}
      <div className="flex items-center justify-center mb-12 max-w-2xl mx-auto">
        <div className="flex flex-col items-center">
          <div className="w-10 h-10 rounded-full bg-pink-600 text-white flex items-center justify-center font-bold">
            <CheckCircle2 className="w-6 h-6" />
          </div>
          <span className="text-sm font-medium text-pink-600 mt-2">Giỏ hàng</span>
        </div>
        <div className="w-24 h-1 bg-pink-600 mx-2 mt-[-24px]"></div>
        <div className="flex flex-col items-center">
          <div className="w-10 h-10 rounded-full bg-pink-600 text-white flex items-center justify-center font-bold shadow-md">
            2
          </div>
          <span className="text-sm font-medium text-pink-600 mt-2">Giao hàng</span>
        </div>
        <div className="w-24 h-1 bg-gray-200 mx-2 mt-[-24px]"></div>
        <div className="flex flex-col items-center">
          <div className="w-10 h-10 rounded-full bg-gray-200 text-gray-500 flex items-center justify-center font-bold">
            3
          </div>
          <span className="text-sm font-medium text-gray-500 mt-2">Hoàn tất</span>
        </div>
      </div>

      <div className="flex flex-col lg:flex-row gap-8">
        <div className="w-full lg:w-1/2 space-y-6">
          {!isAuthenticated && (
            <div className="bg-pink-50 border border-pink-100 rounded-2xl p-6 shadow-xs">
              <h3 className="text-base font-bold text-gray-900 mb-1">Đăng nhập để thanh toán nhanh hơn</h3>
              <p className="text-xs text-gray-600 mb-4">Sử dụng tài khoản Google của bạn để lưu lịch sử đơn hàng và tích điểm thành viên LoveTee.</p>
              <GoogleLoginButton label="Tiếp tục với Google" onSuccess={() => loadCheckoutData()} />
            </div>
          )}

          {/* Shipping Info */}
          <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-6">
            <h2 className="text-lg font-bold text-gray-900 mb-6 flex items-center gap-2">
              <MapPin className="w-5 h-5 text-pink-600" /> Thông tin giao hàng
            </h2>

            <AddressPicker value={deliveryAddress?.addressId} onChange={setDeliveryAddress} />
            <div className="grid grid-cols-1 gap-4 mt-5">
              <div className="md:col-span-2">
                <label className="block text-sm font-medium text-gray-700 mb-1">Ghi chú (Tùy chọn)</label>
                <textarea
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-200 rounded-xl focus:outline-none focus:border-pink-500 h-20 resize-none"
                  placeholder="Ghi chú về thời gian giao hàng, hướng dẫn chỉ đường..."
                ></textarea>
              </div>
            </div>
          </div>

          {/* Payment Method */}
          <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-6">
            <h2 className="text-lg font-bold text-gray-900 mb-6 flex items-center gap-2">
              <CreditCard className="w-5 h-5 text-pink-600" /> Phương thức thanh toán
            </h2>

            <div className="space-y-3">
              <WalletPaymentBox total={grandTotal} value={walletPart} onChange={setWalletAmount} />
              {restToPay === 0 && walletPart > 0 && (
                <p className="text-sm text-green-700 bg-green-50 rounded-xl p-3">Ví LoveTee trả đủ đơn này, không cần chọn thêm phương thức.</p>
              )}
              <div className={`space-y-3 ${restToPay === 0 && walletPart > 0 ? 'opacity-50 pointer-events-none' : ''}`}>
              <label
                onClick={() => setPaymentMethod('cod')}
                className={`flex items-center justify-between p-4 border-2 rounded-xl cursor-pointer transition ${
                  paymentMethod === 'cod' ? 'border-pink-500 bg-pink-50/50' : 'border-gray-100 hover:border-gray-200'
                }`}
              >
                <div className="flex items-center gap-3">
                  <input
                    type="radio"
                    name="payment"
                    checked={paymentMethod === 'cod'}
                    onChange={() => setPaymentMethod('cod')}
                    className="text-pink-600 focus:ring-pink-500 w-4 h-4"
                  />
                  <div>
                    <p className="font-semibold text-gray-900">Thanh toán khi nhận hàng (COD)</p>
                    <p className="text-xs text-gray-500">Thanh toán tiền mặt cho shipper khi nhận áo</p>
                  </div>
                </div>
                <Truck className="w-6 h-6 text-pink-600" />
              </label>

              <label
                onClick={() => setPaymentMethod('bank_transfer')}
                className={`flex items-center justify-between p-4 border-2 rounded-xl cursor-pointer transition ${
                  paymentMethod === 'bank_transfer' ? 'border-pink-500 bg-pink-50/50' : 'border-gray-100 hover:border-gray-200'
                }`}
              >
                <div className="flex items-center gap-3">
                  <input
                    type="radio"
                    name="payment"
                    checked={paymentMethod === 'bank_transfer'}
                    onChange={() => setPaymentMethod('bank_transfer')}
                    className="text-pink-600 focus:ring-pink-500 w-4 h-4"
                  />
                  <div>
                    <p className="font-semibold text-gray-900">Chuyển khoản ngân hàng</p>
                    <p className="text-xs text-gray-500">Quét mã QR qua ngân hàng hoặc ví điện tử</p>
                  </div>
                </div>
                <Wallet className="w-6 h-6 text-gray-500" />
              </label>
              </div>
            </div>
            {paymentMethod === 'bank_transfer' && restToPay > 0 && (
              <PaymentQR amount={restToPay} content="LOVETEE ORDER" className="mt-6" />
            )}
          </div>
        </div>

        {/* Order Summary */}
        <div className="w-full lg:w-1/2">
          <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-6 sticky top-24">
            <h3 className="text-lg font-bold text-gray-900 mb-6">Đơn hàng của bạn</h3>

            <div className="space-y-4 mb-6 max-h-60 overflow-y-auto pr-1">
              {cartItems.length > 0 ? (
                cartItems.map((item) => {
                  return (
                    <div key={item.cartItemId} className="flex gap-3">
                      <div className="w-14 h-16 bg-gray-50 rounded-lg overflow-hidden flex-shrink-0 relative border border-gray-100">
                        <ProductThumb url={item.imageUrl} name={item.productName} className="w-full h-full rounded-none" />
                        <span className="absolute -top-1.5 -right-1.5 w-5 h-5 bg-pink-600 text-white text-[10px] font-bold rounded-full flex items-center justify-center">
                          {item.quantity}
                        </span>
                      </div>
                      <div className="flex-1 text-sm">
                        <p className="font-medium text-gray-900 line-clamp-1">{item.productName}</p>
                        <p className="text-xs text-gray-400">
                          {[item.color, item.size, genderTag(item.gender)].filter(Boolean).join(' · ')}
                        </p>
                        <p className="font-semibold text-gray-900 mt-1">
                          {formatCurrency(item.lineTotal)}
                        </p>
                      </div>
                    </div>
                  );
                })
              ) : (
                <p className="text-xs text-gray-400 text-center py-4">Chưa có sản phẩm trong đơn</p>
              )}
            </div>

            {rejectedVouchers.length > 0 && (
              <div role="alert" className="mb-4 p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-800 space-y-1">
                {rejectedVouchers.map((voucher) => (
                  <p key={voucher.code}>Voucher <strong>{voucher.code}</strong> không được áp dụng: {voucher.message}</p>
                ))}
              </div>
            )}

            <div className="mb-6">
              <VoucherCodeBox applied={appliedVouchers} onApply={applyVoucher} onRemove={removeVoucher}
                onOpenPicker={() => setPickerOpen(true)} busy={applying} message={voucherMessage} />
            </div>

            <div className="space-y-3 mb-6 pb-6 border-y border-gray-100 pt-6 text-sm">
              <div className="flex justify-between">
                <span className="text-gray-500">Tạm tính</span>
                <span className="font-medium text-gray-900">{formatCurrency(subtotal)}</span>
              </div>
              {discount > 0 && (
                <div className="flex justify-between text-green-600">
                  <span>Giảm giá{appliedVouchers.length > 0 ? ` (${appliedVouchers.map((v) => v.code).join(', ')})` : ''}</span>
                  <span>-{formatCurrency(discount)}</span>
                </div>
              )}
              <div>
                <div className="flex justify-between items-center">
                  <div>
                    <span className="text-gray-500">Phí vận chuyển</span>
                    <p className="text-[11px] text-gray-400">
                      {shippingInfo?.zone || (isInnerRegion(deliveryAddress) ? 'Nội tỉnh: 20.000 ₫' : 'Ngoại tỉnh: 30.000 ₫')}
                    </p>
                  </div>
                  <span className={`font-medium ${shipping === 0 ? 'text-green-600 font-semibold' : 'text-gray-900'}`}>
                    {shipping === 0 ? 'Miễn phí' : formatCurrency(shipping)}
                  </span>
                </div>
                {subtotal >= FREESHIP_THRESHOLD ? (
                  <p className="text-xs text-green-600 mt-1.5 flex items-center gap-1 font-medium bg-green-50 rounded-lg px-2.5 py-1">
                    <span>🎉</span> Đã đạt mức Freeship toàn quốc (đơn từ {formatCurrency(FREESHIP_THRESHOLD)})
                  </p>
                ) : (
                  <p className="text-xs text-amber-700 mt-1.5 bg-amber-50 rounded-lg px-2.5 py-1">
                    Mua thêm <strong>{formatCurrency(FREESHIP_THRESHOLD - subtotal)}</strong> để được <strong>Miễn phí vận chuyển</strong>!
                  </p>
                )}
              </div>
            </div>

            <div className="flex justify-between items-end mb-3">
              <span className="font-medium text-gray-900">Tổng thanh toán</span>
              <div className="text-right">
                <div className="text-2xl font-bold text-pink-600">{formatCurrency(grandTotal)}</div>
                <p className="text-xs text-gray-400 mt-1">(Đã bao gồm VAT)</p>
              </div>
            </div>
            <div className="mb-4 flex items-center justify-between gap-2 rounded-xl bg-warm-50 border border-warm-200/70 px-3 py-2 text-xs">
              <span className="inline-flex items-center gap-1.5 text-warm-700 font-medium">
                <Award className="w-4 h-4 text-primary-600 shrink-0" />
                Tích điểm đơn hàng (10.000 ₫ = 1 điểm)
              </span>
              <span className="font-bold text-primary-700 tabular-nums shrink-0">
                +{estimatedPoints.toLocaleString('vi-VN')} điểm
              </span>
            </div>
            {walletPart > 0 && (
              <div className="mb-8 space-y-2 text-sm rounded-xl bg-pink-50/60 p-3">
                <div className="flex justify-between">
                  <span className="text-gray-600">Trừ Ví LoveTee</span>
                  <span className="font-medium text-gray-900">-{formatCurrency(walletPart)}</span>
                </div>
                <div className="flex justify-between font-semibold">
                  <span className="text-gray-900">Còn phải trả</span>
                  <span className="text-gray-900">{formatCurrency(restToPay)}</span>
                </div>
              </div>
            )}
            {walletPart === 0 && <div className="mb-4" />}

            {submitError && (
              <div className="mb-4 bg-red-50 border border-red-100 text-red-700 text-sm p-3 rounded-xl flex items-start gap-2">
                <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" /> {submitError}
              </div>
            )}
            <button
              onClick={handlePlaceOrder}
              disabled={submitting}
              className="w-full py-4 bg-pink-600 hover:bg-pink-700 text-white font-semibold rounded-2xl shadow-md shadow-pink-200 transition text-lg cursor-pointer disabled:opacity-60"
            >
              {submitting ? 'Đang tạo đơn hàng...' : 'Đặt hàng ngay'}
            </button>
            <Link
              to="/cart"
              className="block text-center text-sm text-gray-500 mt-4 hover:text-pink-600 transition"
            >
              Quay lại giỏ hàng
            </Link>
          </div>
        </div>
      </div>

      <VoucherPickerModal
        open={pickerOpen}
        reloadKey={`${subtotal}-${shipping}`}
        cartItemIds={cartItems.map((item) => item.cartItemId)}
        appliedCodes={appliedVouchers.map((voucher) => voucher.code)}
        busy={applying}
        onPick={applyPicked}
        onClose={() => setPickerOpen(false)}
      />
    </div>
  );
};

export default Checkout;
