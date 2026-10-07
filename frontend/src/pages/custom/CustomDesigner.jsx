import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useBlocker, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { AlertTriangle, CheckCircle2, Download, Eye, Heart, Loader2, RotateCw, Shirt, Users } from 'lucide-react';
import useCustomRequestForm from '../../hooks/useCustomRequestForm';
import CustomShirtPreview from '../../components/custom/CustomShirtPreview';
import ShirtFields from './designer/ShirtFields';
import Modal from '../../components/ui/Modal';
import Loading from '../../components/shared/Loading';
import ErrorState from '../../components/shared/ErrorState';
import MoneyText from '../../components/shared/MoneyText';
import { formatDate } from '../../utils/formatDate';

/** Design page of a custom couple set: /custom/:productId (new) or /custom/:productId?edit={requestId}. */
const CustomDesigner = () => {
  const { productId } = useParams();
  const [searchParams] = useSearchParams();
  const editId = searchParams.get('edit');
  const navigate = useNavigate();
  const form = useCustomRequestForm(productId, editId);
  const [activeTab, setActiveTab] = useState(0);
  const [view, setView] = useState('front');
  const [demoOpen, setDemoOpen] = useState(false);
  const [exportable, setExportable] = useState(true);
  const previewRefs = [useRef(null), useRef(null)];

  // Only EDIT / RESUBMIT allow this page in edit mode; otherwise go back to the request.
  useEffect(() => {
    if (form.editRequest && !form.editRequest.allowedActions.some((action) => action === 'EDIT' || action === 'RESUBMIT')) {
      navigate(`/me/custom-requests/${form.editRequest.customRequestId}`, { replace: true });
    }
  }, [form.editRequest, navigate]);

  // Unsaved changes: browser close/reload and in-app navigation are both confirmed.
  const blocker = useBlocker(({ currentLocation, nextLocation }) =>
    form.dirty && !form.result && currentLocation.pathname !== nextLocation.pathname);
  useEffect(() => {
    if (!form.dirty || form.result) return undefined;
    const handler = (event) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [form.dirty, form.result]);

  const previewItems = useMemo(() => form.visibleItems.map((item) => ({
    color: item.color,
    item: {
      customType: item.customType,
      placement: item.placement,
      textContent: item.textContent,
      fontStyle: item.fontStyle,
      textColor: item.textColor || null,
      imageSrc: item.imageObjectUrl || (!item.removeImage ? item.existingImageUrl : null),
    },
  })), [form.visibleItems]);

  const tabHasError = (index) => Object.keys(form.errors).some((key) => key.startsWith(`items[${index}]`));

  const handleSubmit = async () => {
    const outcome = await form.submit(previewRefs);
    if (outcome.errorIndex >= 0) {
      setActiveTab(outcome.errorIndex);
      const firstField = Object.keys(outcome.errors || {}).find((key) => key.startsWith(`items[${outcome.errorIndex}]`));
      if (firstField) {
        // wait for the tab to render, then scroll to the field (ids: items-0-textContent)
        setTimeout(() => {
          const element = document.getElementById(firstField.replace(/\[(\d+)]\./, '-$1-'));
          element?.scrollIntoView({ behavior: 'smooth', block: 'center' });
          element?.focus?.();
        }, 50);
      }
    } else if (!outcome.result) {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const download = async (index, exportView) => {
    const dataUrl = await previewRefs[index].current?.toDataUrl(exportView);
    if (!dataUrl) return;
    const link = document.createElement('a');
    link.href = dataUrl;
    link.download = `lovetee-ao-${index + 1}-${exportView === 'back' ? 'mat-sau' : 'mat-truoc'}.png`;
    link.click();
  };

  if (form.loading) return <Loading text="Đang chuẩn bị trang thiết kế..." />;
  if (form.loadError) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-16">
        <ErrorState
          title={form.loadError.status === 404 ? 'Không tìm thấy sản phẩm hoặc yêu cầu' : 'Không tải được trang thiết kế'}
          message={form.loadError.message}
          onRetry={form.loadError.status === 404 ? undefined : form.reload}
        />
      </div>
    );
  }
  if (!form.product?.allowCustomization) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-16">
        <ErrorState title="Sản phẩm này không hỗ trợ in/thêu theo yêu cầu" message="Hãy chọn một mẫu áo có nhãn “Custom được”." />
      </div>
    );
  }

  // ---------------------------------------------------------------- success screen
  if (form.result) {
    return (
      <div className="max-w-xl mx-auto px-4 py-16 text-center">
        <div className="w-20 h-20 bg-green-100 text-green-600 rounded-3xl flex items-center justify-center mx-auto mb-6">
          <CheckCircle2 className="w-11 h-11" />
        </div>
        <h1 className="text-2xl font-bold text-gray-900 mb-2">{editId ? 'Đã cập nhật yêu cầu!' : 'Đã gửi yêu cầu custom!'}</h1>
        <p className="text-gray-600 mb-1">Mã yêu cầu: <span className="font-mono font-bold text-primary-600">{form.result.requestCode}</span></p>
        <p className="text-gray-500 mb-8">Shop sẽ phản hồi trong 24h. Bạn sẽ nhận được thông báo khi yêu cầu được duyệt.</p>
        <div className="flex flex-col sm:flex-row gap-3 justify-center">
          <Link to={`/me/custom-requests/${form.result.customRequestId}`} className="btn-primary">Xem yêu cầu</Link>
          <Link to="/products" className="btn-secondary">Tiếp tục mua sắm</Link>
        </div>
      </div>
    );
  }

  const isCouple = form.mode === 'couple';
  const status = form.editRequest?.status;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      {/* header */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 mb-6">
        <div>
          <nav className="text-sm text-gray-500 mb-2">
            <Link to="/products?allowCustomization=true" className="hover:text-primary-600">Áo Custom</Link>
            <span className="mx-2">/</span>
            <span className="text-gray-900">{editId ? `Sửa ${form.editRequest?.requestCode}` : 'Thiết kế mới'}</span>
          </nav>
          <h1 className="text-2xl sm:text-3xl font-bold text-gray-900">{form.product.productName}</h1>
        </div>
        <div className="flex flex-col sm:flex-row gap-3 shrink-0">
          <div className="inline-flex self-start bg-white border border-gray-200 rounded-xl p-1" role="radiogroup" aria-label="Số áo">
            {[
              { value: 'couple', label: 'Áo đôi (2 áo)', icon: Users },
              { value: 'single', label: '1 áo', icon: Shirt },
            ].map(({ value, label, icon: Icon }) => (
              <button
                key={value}
                type="button"
                role="radio"
                aria-checked={form.mode === value}
                onClick={() => { form.setMode(value); if (value === 'single') setActiveTab(0); }}
                className={`flex items-center gap-1.5 px-3 py-2 rounded-lg text-sm font-medium whitespace-nowrap ${form.mode === value ? 'bg-primary-600 text-white' : 'text-gray-600'}`}
              >
                <Icon className="w-4 h-4" /> {label}
              </button>
            ))}
          </div>
          {form.activeCouples.length > 0 && (
            <label className="flex items-center gap-2 bg-white border border-gray-200 rounded-xl px-3 text-sm">
              <Heart className="w-4 h-4 text-primary-500" />
              <span className="sr-only">Gắn với hồ sơ cặp đôi</span>
              <select value={form.coupleId} onChange={(event) => form.setCoupleId(event.target.value)} className="py-2 bg-transparent focus:outline-none">
                <option value="">Không gắn hồ sơ cặp đôi</option>
                {form.activeCouples.map((couple) => (
                  <option key={couple.coupleId} value={couple.coupleId}>{couple.coupleName || `Cặp đôi #${couple.coupleId}`}</option>
                ))}
              </select>
            </label>
          )}
        </div>
      </div>

      {status === 'revision_required' && (
        <div className="mb-6 rounded-2xl border border-orange-200 bg-orange-50 p-4 flex gap-3">
          <AlertTriangle className="w-5 h-5 text-orange-600 shrink-0 mt-0.5" />
          <div>
            <p className="font-semibold text-orange-800">Shop đề nghị chỉnh sửa</p>
            <p className="text-sm text-orange-700 whitespace-pre-line">{form.editRequest.staffNote}</p>
          </div>
        </div>
      )}
      {status === 'expired' && (
        <div className="mb-6 rounded-2xl border border-stone-200 bg-stone-50 p-4 flex gap-3">
          <AlertTriangle className="w-5 h-5 text-stone-600 shrink-0 mt-0.5" />
          <p className="text-sm text-stone-700">Báo giá đã hết hạn, gửi lại để shop duyệt lại.</p>
        </div>
      )}
      {form.submitError && (
        <div role="alert" className="mb-6 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">{form.submitError}</div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-5 gap-8">
        {/* demo */}
        <section className="lg:col-span-2" aria-label="Ảnh demo">
          <div className="lg:sticky lg:top-28 space-y-4">
            <div className="bg-gradient-to-br from-pinky-50 to-lavender-100 rounded-3xl p-4">
              <div className={`grid gap-3 ${isCouple ? 'grid-cols-2' : 'grid-cols-1 justify-items-center'}`}>
                {previewItems.map((preview, index) => (
                  <CustomShirtPreview
                    key={index}
                    ref={previewRefs[index]}
                    color={preview.color}
                    item={preview.item}
                    view={view}
                    size="lg"
                    label={form.visibleItems[index].wearerLabel || `Áo ${index + 1}`}
                    onExportableChange={setExportable}
                  />
                ))}
              </div>
              <div className="flex justify-center gap-2 mt-3" role="radiogroup" aria-label="Mặt áo">
                {[{ value: 'front', label: 'Mặt trước' }, { value: 'back', label: 'Mặt sau' }].map((option) => (
                  <button
                    key={option.value}
                    type="button"
                    role="radio"
                    aria-checked={view === option.value}
                    onClick={() => setView(option.value)}
                    className={`px-3 py-1.5 rounded-full text-xs font-medium ${view === option.value ? 'bg-gray-900 text-white' : 'bg-white text-gray-600'}`}
                  >
                    {option.label}
                  </button>
                ))}
              </div>
            </div>
            <button type="button" onClick={() => setDemoOpen(true)} className="w-full py-3 rounded-xl border border-gray-200 bg-white text-sm font-semibold text-gray-700 hover:bg-gray-50 flex items-center justify-center gap-2">
              <Eye className="w-4 h-4" /> Xem demo
            </button>

            {/* price */}
            <div className="bg-white rounded-2xl border border-gray-100 p-5 space-y-2 text-sm">
              {form.pricing.lines.map((line, index) => (
                <div key={index} className="flex justify-between">
                  <span className="text-gray-600">{form.visibleItems[index].wearerLabel || `Áo ${index + 1}`}: áo + phí custom</span>
                  <span className="font-medium text-gray-900"><MoneyText value={line.shirtPrice} /> + <MoneyText value={line.customFee} /></span>
                </div>
              ))}
              <div className="flex justify-between pt-2 border-t border-gray-100 text-base">
                <span className="font-semibold text-gray-900">Tổng dự kiến</span>
                <MoneyText value={form.pricing.total} className="font-bold text-primary-600" />
              </div>
              <p className="text-xs text-gray-500">Phí chốt sẽ được shop xác nhận khi duyệt. Chưa gồm phí vận chuyển.</p>
            </div>
          </div>
        </section>

        {/* form */}
        <section className="lg:col-span-3 bg-white rounded-3xl border border-gray-100 shadow-soft p-5 sm:p-7" aria-label="Thiết kế áo">
          {isCouple && (
            <div className="flex gap-2 mb-6 border-b border-gray-100" role="tablist">
              {[0, 1].map((index) => (
                <button
                  key={index}
                  type="button"
                  role="tab"
                  aria-selected={activeTab === index}
                  onClick={() => setActiveTab(index)}
                  className={`relative px-4 pb-3 text-sm font-semibold ${activeTab === index ? 'text-primary-600 border-b-2 border-primary-500' : 'text-gray-500'}`}
                >
                  Áo {index + 1}
                  {tabHasError(index) && <span className="absolute top-0 -right-1 w-2 h-2 rounded-full bg-red-500" aria-label="có lỗi" />}
                </button>
              ))}
            </div>
          )}

          <div role="tabpanel">
            <ShirtFields
              key={activeTab}
              index={isCouple ? activeTab : 0}
              form={form}
              onCopyFromFirst={form.copyFirstToSecond}
              showCoupleSuggestion={form.activeCouples.length > 0}
            />
          </div>

          <div className="mt-8">
            <label htmlFor="customerNote" className="block text-sm font-semibold text-gray-800 mb-2">Ghi chú cho shop</label>
            <textarea
              id="customerNote"
              rows={3}
              maxLength={form.limits.maxCustomerNote}
              value={form.customerNote}
              onChange={(event) => form.setCustomerNote(event.target.value)}
              className="input-field resize-y"
              placeholder="VD: Giao trước ngày 14/2, in chữ to hơn một chút..."
            />
            {form.errors.customerNote && <p className="mt-1 text-xs text-red-600">{form.errors.customerNote}</p>}
          </div>

          <button
            type="button"
            onClick={handleSubmit}
            disabled={form.submitting}
            className="mt-8 w-full btn-primary py-4 text-lg flex items-center justify-center gap-2 disabled:opacity-60"
          >
            {form.submitting && <Loader2 className="w-5 h-5 animate-spin" />}
            {form.submitting ? 'Đang gửi...' : !editId ? 'Gửi yêu cầu'
              : form.editRequest?.allowedActions.includes('RESUBMIT') ? 'Lưu và gửi lại yêu cầu' : 'Lưu thay đổi'}
          </button>
        </section>
      </div>

      {/* large demo with both sides */}
      <Modal open={demoOpen} title="Xem demo áo" size="xl" onClose={() => setDemoOpen(false)}>
        <div className={`grid gap-6 ${isCouple ? 'md:grid-cols-2' : ''}`}>
          {previewItems.map((preview, index) => (
            <div key={index} className="space-y-3">
              <p className="font-semibold text-gray-900">{form.visibleItems[index].wearerLabel || `Áo ${index + 1}`} · {preview.color}</p>
              <div className="grid grid-cols-2 gap-3">
                <CustomShirtPreview color={preview.color} item={preview.item} view="front" size="lg" label="Mặt trước" />
                <CustomShirtPreview color={preview.color} item={preview.item} view="back" size="lg" label="Mặt sau" />
              </div>
              {exportable && (
                <div className="flex gap-2">
                  {['front', 'back'].map((side) => (
                    <button key={side} type="button" onClick={() => download(index, side)} className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 rounded-xl border border-gray-200 text-sm hover:bg-gray-50">
                      <Download className="w-4 h-4" /> Tải ảnh {side === 'front' ? 'mặt trước' : 'mặt sau'}
                    </button>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
        {form.editRequest?.quoteExpiresAt && (
          <p className="text-xs text-gray-500 mt-4">Báo giá cũ hết hạn ngày {formatDate(form.editRequest.quoteExpiresAt)}.</p>
        )}
      </Modal>

      {/* leave confirmation */}
      <Modal
        open={blocker.state === 'blocked'}
        title="Rời trang thiết kế?"
        size="sm"
        onClose={() => blocker.reset?.()}
        footer={(
          <>
            <button type="button" onClick={() => blocker.reset?.()} className="px-4 py-2 rounded-xl border border-gray-200 text-sm">Ở lại</button>
            <button type="button" onClick={() => blocker.proceed?.()} className="px-4 py-2 rounded-xl bg-red-600 text-white text-sm font-medium">Rời trang</button>
          </>
        )}
      >
        <p className="text-sm text-gray-600">Thiết kế của bạn chưa được gửi và sẽ bị mất nếu rời trang.</p>
      </Modal>

      {form.submitting && (
        <div className="sr-only" role="status"><RotateCw /> Đang gửi yêu cầu</div>
      )}
    </div>
  );
};

export default CustomDesigner;
