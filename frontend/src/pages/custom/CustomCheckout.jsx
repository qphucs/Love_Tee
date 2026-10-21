import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Loader2, MapPin, Truck } from 'lucide-react';
import customRequestApi from '../../services/customRequestApi';
import voucherApi from '../../services/voucherApi';
import AddressPicker from '../../components/account/AddressPicker';
import WalletPaymentBox from '../../components/account/WalletPaymentBox';
import useConfirm from '../../hooks/useConfirm';
import toast from '../../components/feedback/toastStore';
import { CHECK_FIELDS_MESSAGE } from '../../services/apiClient';
import CustomShirtPreview from '../../components/custom/CustomShirtPreview';
import { toPreviewItem } from '../../components/custom/previewItem';
import Loading from '../../components/shared/Loading';
import ErrorState from '../../components/shared/ErrorState';
import MoneyText from '../../components/shared/MoneyText';
import { formatCountdown, formatDateTime } from '../../utils/formatDate';
import { formatCurrency } from '../../utils/formatCurrency';

/**
 * /custom-requests/:id/checkout — order an approved custom request (COD, part or all of it from Ví LoveTee).
 * The delivery address is chosen from the address book (or added there), like the cart checkout.
 */
const CustomCheckout = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const [request, setRequest] = useState(null);
  const [preview, setPreview] = useState(null);
  const [vouchers, setVouchers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);
  const [previewError, setPreviewError] = useState('');
  // delivery address chosen from the address book (the invoice keeps a snapshot)
  const [deliveryAddress, setDeliveryAddress] = useState(null);
  const [voucherCode, setVoucherCode] = useState('');
  const [note, setNote] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);
  const confirm = useConfirm();
  // part paid from Ví LoveTee (0 = not used), never more than the total
  const [walletAmount, setWalletAmount] = useState(0);
  const total = Number(preview?.grandTotal) || 0;
  const walletPart = Math.min(walletAmount || 0, total);
  const restToPay = total - walletPart;
  const previewTimer = useRef(null);

  const loadPreview = useCallback(async (code) => {
    setPreviewError('');
    try {
      const result = await customRequestApi.checkoutPreview(id, { voucherCode: code || null });
      setPreview(result);
      return result;
    } catch (err) {
      if (err.status === 409) {
        toast.warning(err.message);
        setTimeout(() => navigate(`/me/custom-requests/${id}`, { replace: true }), 2500);
        return;
      }
      setPreviewError(err.message);
      return null;
    }
  }, [id, navigate]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      setLoadError(null);
      try {
        const detail = await customRequestApi.getDetail(id);
        if (cancelled) return;
        setRequest(detail);
        if (!detail.allowedActions.includes('CREATE_INVOICE')) {
          navigate(`/me/custom-requests/${id}`, { replace: true });
          return;
        }
        await loadPreview('');
        const available = await voucherApi.getCustomRequestOptions(id).catch(() => []);
        if (!cancelled) setVouchers(available);
      } catch (err) {
        if (!cancelled) setLoadError(err);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [id, navigate, loadPreview]);

  // Re-price when the voucher changes (short debounce).
  const changeVoucher = (value) => {
    setVoucherCode(value);
    clearTimeout(previewTimer.current);
    previewTimer.current = setTimeout(() => loadPreview(value), 200);
  };

  const submit = async () => {
    const errors = {};
    if (!deliveryAddress) errors.address = 'Vui lòng chọn hoặc thêm địa chỉ giao hàng';
    setFieldErrors(errors);
    if (Object.keys(errors).length) {
      toast.error(CHECK_FIELDS_MESSAGE);
      return;
    }

    if (walletPart > 0) {
      const ok = await confirm({
        title: `Thanh toán ${formatCurrency(walletPart)} từ Ví LoveTee?`,
        message: restToPay > 0 ? `Ví bị trừ ngay khi đặt; ${formatCurrency(restToPay)} còn lại trả khi nhận hàng.` : 'Ví trả đủ đơn này; ví bị trừ ngay khi đặt.',
        details: ['Nếu đơn bị huỷ, phần đã trả bằng ví được hoàn lại vào ví ngay.'],
        confirmText: 'Đặt hàng',
      });
      if (!ok) return;
    }

    setSubmitting(true);
    try {
      const invoice = await customRequestApi.createInvoice(id, {
        addressId: deliveryAddress.addressId,
        paymentMethod: restToPay > 0 ? 'cod' : 'wallet',
        walletAmount: walletPart > 0 ? walletPart : null,
        voucherCode: voucherCode || null,
        note: note.trim() || null,
      });
      toast.success(`Đặt hàng thành công ${invoice.invoiceCode}. Shop sẽ sớm xác nhận đơn của bạn.`);
      navigate(`/me/orders/${invoice.invoiceId}`, { replace: true });
    } catch (err) {
      if (err.status === 409) {
        setTimeout(() => navigate(`/me/custom-requests/${id}`, { replace: true }), 2500);
      }
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) return <Loading text="Đang chuẩn bị đơn hàng..." />;
  if (loadError) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-16">
        <ErrorState title="Không tải được thông tin đặt hàng" message={loadError.message} />
      </div>
    );
  }

  const countdown = formatCountdown(request.quoteExpiresAt);

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
      <Link to={`/me/custom-requests/${id}`} className="inline-flex items-center gap-1.5 text-sm text-gray-500 hover:text-primary-600 mb-4">
        <ArrowLeft className="w-4 h-4" /> Về yêu cầu {request.requestCode}
      </Link>
      <h1 className="text-3xl font-bold text-gray-900 mb-2">Đặt hàng áo custom</h1>
      <p className="text-sm text-gray-500 mb-8">
        Báo giá hiệu lực tới {formatDateTime(request.quoteExpiresAt)}{countdown ? ` (${countdown})` : ''}.
      </p>


      <div className="grid grid-cols-1 lg:grid-cols-5 gap-8">
        <div className="lg:col-span-3 space-y-6">
          <section className="bg-white rounded-3xl border border-gray-100 p-6">
            <h2 className="text-lg font-bold text-gray-900 mb-5 flex items-center gap-2"><MapPin className="w-5 h-5 text-primary-600" /> Thông tin giao hàng</h2>
            <AddressPicker value={deliveryAddress?.addressId} onChange={setDeliveryAddress} />
            {fieldErrors.address && <p className="text-xs text-red-600 mt-2">{fieldErrors.address}</p>}
            <div className="grid grid-cols-1 gap-4 mt-5">
              <div className="md:col-span-2">
                <label htmlFor="note" className="block text-sm font-medium text-gray-700 mb-1">Ghi chú (không bắt buộc)</label>
                <textarea id="note" rows={2} maxLength={1000} value={note} onChange={(event) => setNote(event.target.value)} className="input-field resize-y" />
              </div>
            </div>
          </section>

          {vouchers.length > 0 && (
            <section className="bg-white rounded-3xl border border-gray-100 p-6">
              <label htmlFor="voucher" className="block text-lg font-bold text-gray-900 mb-3">Voucher</label>
              <select id="voucher" value={voucherCode} onChange={(event) => changeVoucher(event.target.value)} className="input-field py-2">
                <option value="">Không dùng voucher</option>
                {vouchers.map((voucher) => (
                  <option key={voucher.code} value={voucher.code} disabled={!voucher.eligible}>
                    {voucher.code} — {voucher.summary}
                    {voucher.eligible ? ` (-${formatCurrency(voucher.discountAmount)})${voucher.recommended ? ' ★ Gợi ý' : ''}` : ` (${voucher.reason})`}
                  </option>
                ))}
              </select>
              <p className="text-xs text-gray-500 mt-2">Gồm voucher của bạn, voucher cặp đôi và mã công khai chưa dùng. ★ là voucher giảm nhiều nhất cho đơn này.</p>
            </section>
          )}

          <section className="bg-white rounded-3xl border border-gray-100 p-6">
            <h2 className="text-lg font-bold text-gray-900 mb-3">Thanh toán</h2>
            {preview && <div className="mb-3"><WalletPaymentBox total={total} value={walletPart} onChange={setWalletAmount} /></div>}
            <label className="flex items-center justify-between p-4 border-2 border-primary-500 bg-primary-50/50 rounded-xl">
              <span className="flex items-center gap-3">
                <input type="radio" checked readOnly name="payment" className="text-primary-600" />
                <span>
                  <span className="block font-semibold text-gray-900">Thanh toán khi nhận hàng (COD)</span>
                  <span className="block text-xs text-gray-500">{walletPart > 0 && restToPay === 0 ? 'Ví LoveTee đã trả đủ đơn này' : 'Phần còn lại trả cho shipper khi nhận áo'}</span>
                </span>
              </span>
              <Truck className="w-6 h-6 text-primary-600" />
            </label>
          </section>
        </div>

        <aside className="lg:col-span-2">
          <div className="bg-white rounded-3xl border border-gray-100 p-6 lg:sticky lg:top-28 space-y-4">
            <h2 className="text-lg font-bold text-gray-900">Đơn của bạn</h2>
            <div className={`grid gap-3 ${request.items.length > 1 ? 'grid-cols-2' : 'grid-cols-1 justify-items-center'}`}>
              {request.items.map((item) => (
                <CustomShirtPreview key={item.itemId} color={item.variant.color} item={toPreviewItem(item)} size="lg" preferPreviewImage
                  label={`${item.wearerLabel || `Áo ${item.displayOrder}`} · ${item.variant.size}`} view={item.placement === 'back_center' ? 'back' : 'front'} />
              ))}
            </div>
            {previewError ? (
              <p className="text-sm text-red-600">{previewError}</p>
            ) : preview && (
              <div className="space-y-2 text-sm">
                {preview.items.map((item) => (
                  <div key={item.itemId} className="flex justify-between text-gray-600">
                    <span>{item.wearerLabel || `Áo ${item.displayOrder}`} ({item.size}, {item.color})</span>
                    <MoneyText value={item.unitPrice} />
                  </div>
                ))}
                <div className="flex justify-between"><span className="text-gray-500">Phí custom (đã chốt)</span><MoneyText value={preview.customizationFee} /></div>
                {Number(preview.discountAmount) > 0 && (
                  <div className="flex justify-between text-green-600"><span>Giảm giá {preview.appliedVoucher?.code}</span><span>-<MoneyText value={preview.discountAmount} /></span></div>
                )}
                <div className="flex justify-between"><span className="text-gray-500">Phí vận chuyển</span>{Number(preview.shippingFee) === 0 ? <span>Miễn phí</span> : <MoneyText value={preview.shippingFee} />}</div>
                <div className="flex justify-between pt-3 border-t border-gray-100 text-base">
                  <span className="font-semibold">Tổng thanh toán</span>
                  <MoneyText value={preview.grandTotal} className="font-bold text-primary-600 text-xl" />
                </div>
                {walletPart > 0 && (
                  <>
                    <div className="flex justify-between"><span className="text-gray-500">Trừ Ví LoveTee</span><span>-<MoneyText value={walletPart} /></span></div>
                    <div className="flex justify-between font-semibold"><span>Còn phải trả khi nhận hàng</span><MoneyText value={restToPay} /></div>
                  </>
                )}
              </div>
            )}
            <button type="button" onClick={submit} disabled={submitting || !preview}
              className="w-full btn-primary py-4 text-lg flex items-center justify-center gap-2 disabled:opacity-60">
              {submitting && <Loader2 className="w-5 h-5 animate-spin" />}
              {submitting ? 'Đang đặt hàng...' : 'Xác nhận đặt hàng'}
            </button>
          </div>
        </aside>
      </div>
    </div>
  );
};

export default CustomCheckout;
