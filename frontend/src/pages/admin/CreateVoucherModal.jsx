import { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Gift, Info, Loader2, Lock, Percent, Truck } from 'lucide-react';
import Modal from '../../components/ui/Modal';
import NumberInput, { MoneyInput } from '../../components/ui/NumberInput';
import useToast from '../../hooks/useToast';
import useUnsavedChanges, { isDirty } from '../../hooks/useUnsavedChanges';
import { CHECK_FIELDS_MESSAGE } from '../../services/apiClient';
import { adminGiftApi, adminVoucherApi } from '../../services/adminApi';
import { formatCurrency } from '../../utils/formatCurrency';
import { VOUCHER_CHANNELS, VOUCHER_GROUPS, groupOfType } from '../../utils/loveRewardOptions';

const GROUP_ICONS = { discount: Percent, shipping: Truck, gift: Gift };
const GROUP_HINTS = {
  discount: 'Giảm theo % hoặc số tiền trên tiền hàng',
  shipping: 'Miễn phí ship, có thể đặt mức tối đa. Chỉ online',
  gift: 'Tặng kèm một món quà trong kho quà tặng',
};

const toInput = (value) => (value ? String(value).slice(0, 16) : '');
// amounts are kept as numbers (null = empty) while typing; <NumberInput> shows them with thousand dots
const amount = (value) => (value === '' || value == null ? null : Math.round(Number(value)));

const emptyForm = () => {
  const start = new Date();
  start.setMinutes(0, 0, 0);
  const end = new Date(start.getTime() + 30 * 86400000);
  const local = (date) => new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
  return {
    code: '', title: '', discountType: 'percent', discountValue: 10, maxDiscountAmount: null, minInvoiceValue: 0,
    usageLimit: 0, isCoupleOnly: false, isPublic: false, startDate: local(start), endDate: local(end), isActive: true,
    channel: 'all', firstOrderOnly: false, giftVariantId: null, giftQuantity: 1,
  };
};

/** What the customer will read, e.g. "Giảm 10% tối đa 100.000 ₫ cho đơn từ 300.000 ₫". */
const customerText = (form, giftName) => {
  const max = Number(form.maxDiscountAmount) > 0 ? ` tối đa ${formatCurrency(form.maxDiscountAmount)}` : '';
  const head = {
    percent: `Giảm ${form.discountValue || 0}%${max}`,
    fixed: `Giảm ${formatCurrency(form.discountValue || 0)}`,
    free_shipping: `Miễn phí vận chuyển${max}`,
    gift: giftName ? `Tặng ${giftName}${Number(form.giftQuantity) > 1 ? ` × ${form.giftQuantity}` : ''}` : 'Quà tặng kèm đơn hàng',
  }[form.discountType];
  return `${head}${Number(form.minInvoiceValue) > 0 ? ` cho đơn từ ${formatCurrency(form.minInvoiceValue)}` : ' cho tất cả đơn hàng'}`;
};

/**
 * Create / edit a voucher (admin). voucher = null to create. The code is typed at the creation (empty = generated
 * VC000001) and never changes. A voucher already used or issued only accepts a later end date, a higher usage limit
 * and on/off (the other fields are shown disabled with the reason). A percent voucher needs a maximum discount.
 */
const CreateVoucherModal = ({ open, voucher, readOnly = false, onClose, onSaved }) => {
  const [form, setForm] = useState(emptyForm);
  const [initial, setInitial] = useState(null);
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);
  const locked = Boolean(voucher?.locked);
  const toast = useToast();
  const { guardClose, release } = useUnsavedChanges(open && !readOnly && isDirty(form, initial));
  const close = guardClose(onClose);

  useEffect(() => {
    if (!open) return;
    setErrors({});
    setFormError('');
    const next = voucher ? {
      code: voucher.code, title: voucher.title, discountType: voucher.discountType,
      discountValue: amount(voucher.discountValue), maxDiscountAmount: amount(voucher.maxDiscountAmount),
      minInvoiceValue: amount(voucher.minInvoiceValue), usageLimit: voucher.usageLimit ?? 0,
      isCoupleOnly: Boolean(voucher.isCoupleOnly), isPublic: Boolean(voucher.isPublic),
      startDate: toInput(voucher.startDate), endDate: toInput(voucher.endDate), isActive: Boolean(voucher.isActive),
      channel: voucher.channel || 'all', firstOrderOnly: Boolean(voucher.firstOrderOnly),
      giftVariantId: voucher.gift?.variantId ?? null, giftQuantity: voucher.gift?.quantity ?? 1,
    } : emptyForm();
    setForm(next);
    setInitial(next);
  }, [open, voucher]);

  const set = (field) => (value) => {
    setForm((current) => ({ ...current, [field]: value }));
    setErrors((current) => ({ ...current, [field]: undefined }));
  };

  const [gifts, setGifts] = useState(null);
  const group = groupOfType(form.discountType);
  useEffect(() => {
    if (open) setGifts(null); // gifts created meanwhile are listed
  }, [open]);
  useEffect(() => {
    if (!open || group !== 'gift' || gifts) return;
    adminGiftApi.options().then(setGifts).catch(() => setGifts([]));
  }, [open, group, gifts]);
  // the gift of a voucher being edited may be switched off now: still shown
  const giftChoices = useMemo(() => {
    const list = gifts || [];
    const own = voucher?.gift;
    return own && !list.some((gift) => gift.variantId === own.variantId)
      ? [{ variantId: own.variantId, name: own.name, imageUrl: own.imageUrl, available: own.available, active: false }, ...list]
      : list;
  }, [gifts, voucher]);
  const chosenGift = giftChoices.find((gift) => gift.variantId === form.giftVariantId) || null;

  const chooseGroup = (value) => {
    const type = VOUCHER_GROUPS.find((item) => item.value === value).types[0];
    setForm((current) => ({
      ...current,
      discountType: value === 'discount' && groupOfType(current.discountType) === 'discount' ? current.discountType : type,
      channel: value === 'shipping' ? 'online' : current.channel,
    }));
    setErrors({});
  };

  const showMax = form.discountType === 'percent' || form.discountType === 'free_shipping';
  const preview = useMemo(() => customerText(form, chosenGift?.name), [form, chosenGift]);
  // giving 100k off any order of 100k is giving the goods away: warned, not refused
  const fixedTooHigh = form.discountType === 'fixed' && Number(form.discountValue) > 0
    && Number(form.discountValue) >= Number(form.minInvoiceValue || 0);

  const validate = () => {
    const found = {};
    const code = form.code.trim().toUpperCase();
    if (!voucher && code && !/^[A-Z0-9_-]{3,30}$/.test(code)) found.code = 'Mã gồm 3 - 30 ký tự chữ in hoa, số, dấu - hoặc _';
    if (!form.title.trim()) found.title = 'Vui lòng nhập tên voucher';
    const value = Number(form.discountValue || 0);
    if (form.discountType === 'percent' && (value < 1 || value > 100)) found.discountValue = 'Phần trăm giảm từ 1 đến 100';
    if (form.discountType === 'fixed' && value <= 0) found.discountValue = 'Giá trị giảm phải lớn hơn 0';
    if (form.discountType === 'gift' && !form.giftVariantId) found.giftVariantId = 'Vui lòng chọn quà tặng';
    if (form.discountType === 'gift' && !(Number(form.giftQuantity) >= 1 && Number(form.giftQuantity) <= 5)) found.giftQuantity = 'Số lượng quà từ 1 đến 5';
    if (form.discountType === 'percent' && !(Number(form.maxDiscountAmount) > 0)) found.maxDiscountAmount = 'Voucher giảm theo % cần mức giảm tối đa';
    if (!form.startDate) found.startDate = 'Chọn ngày bắt đầu';
    if (!form.endDate) found.endDate = 'Chọn ngày kết thúc';
    else if (form.startDate && form.endDate <= form.startDate) found.endDate = 'Ngày kết thúc phải sau ngày bắt đầu';
    if (voucher && Number(form.usageLimit) > 0 && Number(form.usageLimit) < voucher.usedCount) {
      found.usageLimit = `Phải từ ${voucher.usedCount} (số lượt đã dùng) trở lên, hoặc 0`;
    }
    if (locked) {
      if (form.endDate && form.endDate < toInput(voucher.endDate)) found.endDate = 'Voucher đã dùng / đã cấp: chỉ được gia hạn';
      const oldLimit = Number(voucher.usageLimit || 0);
      const newLimit = Number(form.usageLimit || 0);
      if (oldLimit === 0 ? newLimit !== 0 : newLimit !== 0 && newLimit < oldLimit) found.usageLimit = 'Voucher đã dùng / đã cấp: chỉ được tăng giới hạn';
    }
    setErrors(found);
    if (Object.keys(found).length) toast.error(CHECK_FIELDS_MESSAGE);
    return Object.keys(found).length === 0;
  };

  const save = async () => {
    if (!validate()) return;
    setSaving(true);
    setFormError('');
    const payload = {
      code: voucher ? voucher.code : form.code.trim().toUpperCase() || null,
      title: form.title.trim(),
      discountType: form.discountType,
      discountValue: group === 'discount' ? Number(form.discountValue || 0) : null,
      maxDiscountAmount: showMax && form.maxDiscountAmount != null ? Number(form.maxDiscountAmount) : null,
      minInvoiceValue: Number(form.minInvoiceValue || 0),
      usageLimit: Number(form.usageLimit || 0),
      isCoupleOnly: form.isCoupleOnly,
      isPublic: form.isPublic,
      // a locked voucher keeps its exact start date and amounts (the inputs only show minutes / whole đồng)
      startDate: locked ? voucher.startDate : `${form.startDate}:00`,
      ...(locked ? { discountValue: voucher.discountValue, maxDiscountAmount: voucher.maxDiscountAmount, minInvoiceValue: voucher.minInvoiceValue } : {}),
      endDate: `${form.endDate}:00`,
      isActive: form.isActive,
      channel: form.discountType === 'free_shipping' ? 'online' : form.channel,
      firstOrderOnly: form.firstOrderOnly,
      giftVariantId: form.discountType === 'gift' ? form.giftVariantId : null,
      giftQuantity: form.discountType === 'gift' ? Number(form.giftQuantity || 1) : null,
    };
    try {
      const saved = voucher ? await adminVoucherApi.update(voucher.voucherId, payload) : await adminVoucherApi.create(payload);
      release();
      onSaved(saved, voucher ? `Đã lưu voucher ${saved?.code || voucher.code}` : `Đã tạo voucher ${saved?.code || ''}`.trim());
    } catch (err) {
      const fieldErrors = Object.fromEntries((err.fieldErrors || []).map((item) => [item.field, item.message]));
      setErrors(fieldErrors);
      setFormError(Object.keys(fieldErrors).length ? '' : err.message);
    } finally {
      setSaving(false);
    }
  };

  const fieldClass = 'input-field py-2 disabled:bg-gray-50 disabled:text-gray-500';
  const error = (field) => errors[field] && <p className="text-xs text-red-600 mt-1">{errors[field]}</p>;
  const lockedField = locked || readOnly;

  return (
    <Modal open={open} title={readOnly ? `Voucher ${voucher?.code || ''}` : voucher ? `Sửa voucher ${voucher.code}` : 'Tạo voucher'} size="lg"
      onClose={close} closeDisabled={saving}
      footer={(
        <>
          <button type="button" onClick={close} disabled={saving} className="px-4 py-2 rounded-xl border border-gray-200 text-sm">{readOnly ? 'Đóng' : 'Hủy'}</button>
          {!readOnly && (
            <button type="button" onClick={save} disabled={saving}
              className="px-4 py-2 rounded-xl bg-primary-600 text-white text-sm font-medium inline-flex items-center gap-2 disabled:opacity-60">
              {saving && <Loader2 className="w-4 h-4 animate-spin" />} {voucher ? 'Lưu thay đổi' : 'Tạo voucher'}
            </button>
          )}
        </>
      )}>
      {locked && !readOnly && (
        <p className="flex items-start gap-2 text-sm text-amber-800 bg-amber-50 rounded-xl px-3 py-2 mb-4">
          <Lock className="w-4 h-4 mt-0.5 shrink-0" /> {voucher.lockedReason}
        </p>
      )}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          {voucher ? null : (
            <>
            <label htmlFor="voucherCode" className="block text-sm font-medium text-gray-700 mb-1">Mã voucher</label>
            <input id="voucherCode" value={form.code} disabled={readOnly} maxLength={30} autoCapitalize="characters" spellCheck={false}
              onChange={(event) => set('code')(event.target.value)}
              onBlur={() => set('code')(form.code.trim().toUpperCase())}
              className={`${fieldClass} font-mono uppercase`} placeholder="Để trống để tự sinh VC000001" />
            </>
          )}
          {error('code')}
        </div>
        <div>
          <label htmlFor="voucherTitle" className="block text-sm font-medium text-gray-700 mb-1">Tên voucher</label>
          <input id="voucherTitle" value={form.title} disabled={lockedField} maxLength={200} onChange={(event) => set('title')(event.target.value)} className={fieldClass} />
          {error('title')}
        </div>
        <fieldset className="sm:col-span-2">
          <legend className="block text-sm font-medium text-gray-700 mb-2">Loại voucher</legend>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            {VOUCHER_GROUPS.map((item) => {
              const Icon = GROUP_ICONS[item.value];
              const active = group === item.value;
              return (
                <button key={item.value} type="button" disabled={lockedField} aria-pressed={active} onClick={() => chooseGroup(item.value)}
                  className={`text-left rounded-xl border px-3 py-2.5 transition-colors disabled:cursor-not-allowed ${active
                    ? 'border-primary-600 bg-primary-50 ring-1 ring-primary-600' : 'border-gray-200 hover:border-primary-300 disabled:opacity-60'}`}>
                  <span className="flex items-center gap-2 text-sm font-semibold text-gray-900"><Icon className="w-4 h-4 text-primary-600" aria-hidden="true" /> {item.label}</span>
                  <span className="block text-xs text-gray-500 mt-0.5">{GROUP_HINTS[item.value]}</span>
                </button>
              );
            })}
          </div>
        </fieldset>
        {group === 'discount' && (
          <>
            <div>
              <span className="block text-sm font-medium text-gray-700 mb-1">Cách giảm</span>
              <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Cách giảm">
                {[['percent', 'Theo %'], ['fixed', 'Số tiền']].map(([value, label]) => (
                  <button key={value} type="button" role="radio" aria-checked={form.discountType === value} disabled={lockedField}
                    onClick={() => set('discountType')(value)}
                    className={`rounded-xl border px-3 py-2 text-sm font-medium disabled:opacity-60 ${form.discountType === value ? 'border-primary-600 bg-primary-50 text-primary-700' : 'border-gray-200 text-gray-600'}`}>
                    {label}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <label htmlFor="voucherValue" className="block text-sm font-medium text-gray-700 mb-1">
                {form.discountType === 'percent' ? 'Phần trăm giảm (%)' : 'Số tiền giảm (₫)'}
              </label>
              {/* one input: changing the type changes the suffix and the limits, never the number typed */}
              {form.discountType === 'percent' ? (
                <NumberInput id="voucherValue" value={form.discountValue} onValueChange={set('discountValue')} disabled={lockedField}
                  min={1} max={100} suffix="%" label="Phần trăm" messages={{ range: 'Phần trăm từ 1 đến 100' }}
                  error={errors.discountValue} className={fieldClass} />
              ) : (
                <MoneyInput id="voucherValue" value={form.discountValue} onValueChange={set('discountValue')} disabled={lockedField}
                  min={1} label="Số tiền giảm" error={errors.discountValue} className={fieldClass} />
              )}
            </div>
          </>
        )}
        {group === 'gift' && (
          <>
            <div>
              <label htmlFor="voucherGift" className="block text-sm font-medium text-gray-700 mb-1">Quà tặng *</label>
              <select id="voucherGift" value={form.giftVariantId ?? ''} disabled={lockedField}
                onChange={(event) => set('giftVariantId')(event.target.value ? Number(event.target.value) : null)} className={fieldClass}>
                <option value="">{gifts === null ? 'Đang tải quà…' : giftChoices.length ? 'Chọn quà' : 'Chưa có quà nào đang bật'}</option>
                {giftChoices.map((gift) => (
                  <option key={gift.variantId} value={gift.variantId}>
                    {gift.name} · còn {gift.available}{gift.active === false ? ' (đang tắt)' : ''}
                  </option>
                ))}
              </select>
              {error('giftVariantId')}
              {gifts !== null && giftChoices.length === 0 && (
                <p className="text-xs text-gray-500 mt-1">Tạo quà ở trang <a href="/admin/gifts" className="text-primary-600 underline">Quà tặng</a> trước.</p>
              )}
            </div>
            <div>
              <label htmlFor="voucherGiftQty" className="block text-sm font-medium text-gray-700 mb-1">Số lượng mỗi đơn</label>
              <NumberInput id="voucherGiftQty" value={form.giftQuantity} onValueChange={set('giftQuantity')} disabled={lockedField}
                min={1} max={5} label="Số lượng quà" messages={{ range: 'Số lượng quà từ 1 đến 5' }} error={errors.giftQuantity} className={fieldClass} />
            </div>
            {chosenGift && (
              <div className="sm:col-span-2 flex items-center gap-3 rounded-xl border border-gray-100 bg-gray-50 p-2.5">
                {chosenGift.imageUrl ? <img src={chosenGift.imageUrl} alt="" className="h-12 w-12 rounded-lg object-cover" />
                  : <span className="h-12 w-12 rounded-lg bg-amber-50 flex items-center justify-center"><Gift className="w-5 h-5 text-amber-700" /></span>}
                <div className="text-sm">
                  <p className="font-medium text-gray-900">{chosenGift.name}</p>
                  <p className={`text-xs ${chosenGift.available < Number(form.giftQuantity || 1) ? 'text-red-600 font-medium' : 'text-gray-500'}`}>
                    Còn {chosenGift.available} có thể tặng{chosenGift.available < Number(form.giftQuantity || 1) ? ' — không đủ, khách sẽ thấy "Quà tặng đã hết"' : ''}
                  </p>
                </div>
              </div>
            )}
          </>
        )}
        {showMax && (
          <div>
            <label htmlFor="voucherMax" className="block text-sm font-medium text-gray-700 mb-1">
              {form.discountType === 'percent' ? 'Giảm tối đa (₫) *' : 'Hỗ trợ phí ship tối đa (₫)'}
            </label>
            <MoneyInput id="voucherMax" value={form.maxDiscountAmount} onValueChange={set('maxDiscountAmount')} disabled={lockedField}
              min={form.discountType === 'percent' ? 1 : undefined} label="Giảm tối đa" error={errors.maxDiscountAmount} className={fieldClass}
              placeholder={form.discountType === 'percent' ? 'Bắt buộc với voucher %' : 'Không giới hạn'} />
          </div>
        )}
        <div>
          <label htmlFor="voucherMin" className="block text-sm font-medium text-gray-700 mb-1">Đơn tối thiểu (₫)</label>
          <MoneyInput id="voucherMin" value={form.minInvoiceValue} onValueChange={set('minInvoiceValue')} disabled={lockedField}
            min={0} label="Đơn tối thiểu" error={errors.minInvoiceValue} className={fieldClass} />
        </div>
        <div>
          <label htmlFor="voucherLimit" className="block text-sm font-medium text-gray-700 mb-1">Giới hạn lượt dùng (0 = không giới hạn)</label>
          <NumberInput id="voucherLimit" value={form.usageLimit} onValueChange={set('usageLimit')} disabled={readOnly}
            min={0} max={999999999} label="Giới hạn lượt dùng" error={errors.usageLimit} className={fieldClass} />
          {voucher && <p className="text-xs text-gray-400 mt-1">Đã dùng {voucher.usedCount} lượt</p>}
        </div>
        <div>
          <label htmlFor="voucherStart" className="block text-sm font-medium text-gray-700 mb-1">Bắt đầu</label>
          <input id="voucherStart" type="datetime-local" value={form.startDate} disabled={lockedField}
            onChange={(event) => set('startDate')(event.target.value)} className={fieldClass} />
          {error('startDate')}
        </div>
        <div>
          <label htmlFor="voucherEnd" className="block text-sm font-medium text-gray-700 mb-1">Kết thúc</label>
          <input id="voucherEnd" type="datetime-local" value={form.endDate} disabled={readOnly}
            onChange={(event) => set('endDate')(event.target.value)} className={fieldClass} />
          {error('endDate')}
        </div>
        <div>
          <label htmlFor="voucherChannel" className="block text-sm font-medium text-gray-700 mb-1">Kênh áp dụng</label>
          <select id="voucherChannel" value={form.discountType === 'free_shipping' ? 'online' : form.channel}
            disabled={lockedField || form.discountType === 'free_shipping'} onChange={(event) => set('channel')(event.target.value)} className={fieldClass}>
            {VOUCHER_CHANNELS.map((channel) => <option key={channel.value} value={channel.value}>{channel.label}</option>)}
          </select>
          {form.discountType === 'free_shipping' && <p className="text-xs text-gray-500 mt-1">Mua tại cửa hàng không có phí ship.</p>}
        </div>
        <div className="sm:col-span-2 flex flex-wrap gap-x-6 gap-y-2 text-sm">
          <label className="inline-flex items-center gap-2">
            <input type="checkbox" checked={form.isPublic} disabled={lockedField} onChange={(event) => set('isPublic')(event.target.checked)} className="rounded text-primary-600" />
            Mã công khai (khách nào cũng nhập được, mỗi khách 1 lần)
          </label>
          <label className="inline-flex items-center gap-2">
            <input type="checkbox" checked={form.isCoupleOnly} disabled={lockedField} onChange={(event) => set('isCoupleOnly')(event.target.checked)} className="rounded text-primary-600" />
            Chỉ cho cặp đôi
          </label>
          <label className="inline-flex items-center gap-2">
            <input type="checkbox" checked={form.firstOrderOnly} disabled={lockedField} onChange={(event) => set('firstOrderOnly')(event.target.checked)} className="rounded text-primary-600" />
            Chỉ cho đơn hàng đầu tiên
          </label>
          <label className="inline-flex items-center gap-2">
            <input type="checkbox" checked={form.isActive} disabled={readOnly} onChange={(event) => set('isActive')(event.target.checked)} className="rounded text-primary-600" />
            Đang bật
          </label>
        </div>
      </div>
      {fixedTooHigh && !lockedField && (
        <p className="flex items-start gap-2 mt-5 text-sm text-amber-800 bg-amber-50 rounded-xl px-3 py-2">
          <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" /> Số tiền giảm không nhỏ hơn đơn tối thiểu: đơn nhỏ nhất có thể gần như miễn phí. Nên đặt đơn tối thiểu cao hơn.
        </p>
      )}
      <p className="flex items-start gap-2 mt-5 text-sm text-sky-800 bg-sky-50 rounded-xl px-3 py-2">
        <Info className="w-4 h-4 mt-0.5 shrink-0" /> Khách sẽ thấy: {preview}
      </p>
      {voucher?.linkedMilestones?.length > 0 && (
        <p className="text-xs text-gray-500 mt-2">Là phần thưởng của cột mốc: {voucher.linkedMilestones.map((m) => m.milestoneName).join(', ')}</p>
      )}
      {formError && <p role="alert" className="text-sm text-red-600 mt-3">{formError}</p>}
    </Modal>
  );
};

export default CreateVoucherModal;
