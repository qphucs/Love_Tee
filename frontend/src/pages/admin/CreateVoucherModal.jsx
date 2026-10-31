import { useEffect, useMemo, useState } from 'react';
import { Info, Loader2, Lock } from 'lucide-react';
import Modal from '../../components/ui/Modal';
import NumberInput, { MoneyInput } from '../../components/ui/NumberInput';
import useToast from '../../hooks/useToast';
import useUnsavedChanges, { isDirty } from '../../hooks/useUnsavedChanges';
import { CHECK_FIELDS_MESSAGE } from '../../services/apiClient';
import { adminVoucherApi } from '../../services/adminApi';
import { formatCurrency } from '../../utils/formatCurrency';
import { DISCOUNT_TYPES } from '../../utils/loveRewardOptions';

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
  };
};

/** What the customer will read, e.g. "Giảm 10% tối đa 100.000 ₫ cho đơn từ 300.000 ₫". */
const customerText = (form) => {
  const max = Number(form.maxDiscountAmount) > 0 ? ` tối đa ${formatCurrency(form.maxDiscountAmount)}` : '';
  const head = {
    percent: `Giảm ${form.discountValue || 0}%${max}`,
    fixed: `Giảm ${formatCurrency(form.discountValue || 0)}`,
    free_shipping: `Miễn phí vận chuyển${max}`,
    gift: 'Quà tặng kèm đơn hàng',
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
    } : emptyForm();
    setForm(next);
    setInitial(next);
  }, [open, voucher]);

  const set = (field) => (value) => {
    setForm((current) => ({ ...current, [field]: value }));
    setErrors((current) => ({ ...current, [field]: undefined }));
  };

  const showMax = form.discountType === 'percent' || form.discountType === 'free_shipping';
  const preview = useMemo(() => customerText(form), [form]);

  const validate = () => {
    const found = {};
    const code = form.code.trim().toUpperCase();
    if (!voucher && code && !/^[A-Z0-9_-]{3,30}$/.test(code)) found.code = 'Mã gồm 3 - 30 ký tự chữ in hoa, số, dấu - hoặc _';
    if (!form.title.trim()) found.title = 'Vui lòng nhập tên voucher';
    const value = Number(form.discountValue || 0);
    if (form.discountType === 'percent' && (value < 1 || value > 100)) found.discountValue = 'Phần trăm giảm từ 1 đến 100';
    if ((form.discountType === 'fixed' || form.discountType === 'free_shipping') && value <= 0) found.discountValue = 'Giá trị giảm phải lớn hơn 0';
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
      discountValue: Number(form.discountValue || 0),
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
          <label htmlFor="voucherCode" className="block text-sm font-medium text-gray-700 mb-1">Mã voucher</label>
          {voucher ? (
            <p className="py-2 font-mono font-semibold text-gray-900">{voucher.code} <span className="font-sans font-normal text-xs text-gray-400">(không đổi được)</span></p>
          ) : (
            <input id="voucherCode" value={form.code} disabled={readOnly} maxLength={30} autoCapitalize="characters" spellCheck={false}
              onChange={(event) => set('code')(event.target.value)}
              onBlur={() => set('code')(form.code.trim().toUpperCase())}
              className={`${fieldClass} font-mono uppercase`} placeholder="Để trống để tự sinh VC000001" />
          )}
          {error('code')}
        </div>
        <div>
          <label htmlFor="voucherTitle" className="block text-sm font-medium text-gray-700 mb-1">Tên voucher</label>
          <input id="voucherTitle" value={form.title} disabled={lockedField} maxLength={200} onChange={(event) => set('title')(event.target.value)} className={fieldClass} />
          {error('title')}
        </div>
        <div>
          <label htmlFor="voucherType" className="block text-sm font-medium text-gray-700 mb-1">Loại giảm</label>
          <select id="voucherType" value={form.discountType} disabled={lockedField} onChange={(event) => set('discountType')(event.target.value)} className={fieldClass}>
            {DISCOUNT_TYPES.map((type) => <option key={type.value} value={type.value}>{type.label}</option>)}
          </select>
        </div>
        {form.discountType !== 'gift' && (
          <div>
            <label htmlFor="voucherValue" className="block text-sm font-medium text-gray-700 mb-1">
              {form.discountType === 'percent' ? 'Phần trăm giảm (%)' : 'Giá trị giảm (₫)'}
            </label>
            {/* one input: changing the type changes the suffix and the limits, never the number typed */}
            {form.discountType === 'percent' ? (
              <NumberInput id="voucherValue" value={form.discountValue} onValueChange={set('discountValue')} disabled={lockedField}
                min={1} max={100} suffix="%" label="Phần trăm" messages={{ range: 'Phần trăm từ 1 đến 100' }}
                error={errors.discountValue} className={fieldClass} />
            ) : (
              <MoneyInput id="voucherValue" value={form.discountValue} onValueChange={set('discountValue')} disabled={lockedField}
                min={1} label="Giá trị giảm" error={errors.discountValue} className={fieldClass} />
            )}
          </div>
        )}
        {showMax && (
          <div>
            <label htmlFor="voucherMax" className="block text-sm font-medium text-gray-700 mb-1">Giảm tối đa (₫){form.discountType === 'percent' ? ' *' : ''}</label>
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
            <input type="checkbox" checked={form.isActive} disabled={readOnly} onChange={(event) => set('isActive')(event.target.checked)} className="rounded text-primary-600" />
            Đang bật
          </label>
        </div>
      </div>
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
