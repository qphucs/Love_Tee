import { useEffect, useState } from 'react';
import { Loader2, Lock } from 'lucide-react';
import Modal from '../../../components/ui/Modal';
import NumberInput from '../../../components/ui/NumberInput';
import useToast from '../../../hooks/useToast';
import useUnsavedChanges, { isDirty } from '../../../hooks/useUnsavedChanges';
import { CHECK_FIELDS_MESSAGE } from '../../../services/apiClient';
import { adminMilestoneApi, adminVoucherApi } from '../../../services/adminApi';
import { REWARD_TYPES } from '../../../utils/loveRewardOptions';

// requiredDays / rewardPoints are numbers (null = empty)
const emptyForm = { milestoneName: '', requiredDays: null, rewardType: 'voucher', voucherId: '', rewardPoints: null, description: '', isActive: true };

/**
 * Create / edit a milestone (admin). Fields follow the reward type. A milestone some couple already
 * reached keeps its number of days and its reward (type, voucher, points): switch it off and create a new one.
 * A milestone voucher is valid 30 days from claiming (never after the voucher's own end date).
 */
const MilestoneFormModal = ({ open, milestone, readOnly = false, onClose, onSaved }) => {
  const [form, setForm] = useState(emptyForm);
  const [initial, setInitial] = useState(null);
  const [vouchers, setVouchers] = useState([]);
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);
  const locked = Boolean(milestone?.locked);
  const toast = useToast();
  const { guardClose, release } = useUnsavedChanges(open && !readOnly && isDirty(form, initial));
  const close = guardClose(onClose);

  useEffect(() => {
    if (!open) return;
    setErrors({});
    setFormError('');
    const next = milestone ? {
      milestoneName: milestone.milestoneName, requiredDays: milestone.requiredDays, rewardType: milestone.rewardType,
      voucherId: milestone.voucher ? String(milestone.voucher.voucherId) : '',
      rewardPoints: milestone.rewardPoints || null,
      description: milestone.description || '', isActive: Boolean(milestone.isActive),
    } : emptyForm;
    setForm(next);
    setInitial(next);
    adminVoucherApi.search({ isActive: true, size: 100 })
      .then((page) => setVouchers(page.items || []))
      .catch(() => setVouchers([]));
  }, [open, milestone]);

  const set = (field) => (value) => {
    setForm((current) => ({ ...current, [field]: value }));
    setErrors((current) => ({ ...current, [field]: undefined }));
  };

  const validate = () => {
    const found = {};
    if (!form.milestoneName.trim()) found.milestoneName = 'Vui lòng nhập tên cột mốc';
    const days = Number(form.requiredDays);
    if (!Number.isInteger(days) || days < 1 || days > 36500) found.requiredDays = 'Số ngày từ 1 đến 36500';
    if (form.rewardType === 'voucher' && !form.voucherId) found.voucherId = 'Vui lòng chọn voucher';
    if (form.rewardType === 'points' && !(Number(form.rewardPoints) > 0)) found.rewardPoints = 'Số điểm phải lớn hơn 0';
    setErrors(found);
    if (Object.keys(found).length) toast.error(CHECK_FIELDS_MESSAGE);
    return Object.keys(found).length === 0;
  };

  const save = async () => {
    if (!validate()) return;
    setSaving(true);
    setFormError('');
    const payload = {
      milestoneName: form.milestoneName.trim(),
      requiredDays: Number(form.requiredDays),
      rewardType: form.rewardType,
      voucherId: form.rewardType === 'voucher' ? Number(form.voucherId) : null,
      rewardPoints: form.rewardType === 'points' ? Number(form.rewardPoints) : null,
      description: form.description.trim() || null,
      isActive: form.isActive,
    };
    try {
      const saved = milestone ? await adminMilestoneApi.update(milestone.milestoneId, payload) : await adminMilestoneApi.create(payload);
      release();
      onSaved(saved, milestone ? 'Đã lưu cột mốc' : 'Đã tạo cột mốc');
    } catch (err) {
      const fieldErrors = Object.fromEntries((err.fieldErrors || []).map((item) => [item.field, item.message]));
      setErrors(fieldErrors);
      setFormError(Object.keys(fieldErrors).length ? '' : err.message);
    } finally {
      setSaving(false);
    }
  };

  const selectedVoucher = vouchers.find((voucher) => String(voucher.voucherId) === form.voucherId);
  const fieldClass = 'input-field py-2 disabled:bg-gray-50 disabled:text-gray-500';
  const error = (field) => errors[field] && <p className="text-xs text-red-600 mt-1">{errors[field]}</p>;

  return (
    <Modal open={open} title={readOnly ? milestone?.milestoneName : milestone ? `Sửa cột mốc ${milestone.milestoneName}` : 'Tạo cột mốc'} size="md"
      onClose={close} closeDisabled={saving}
      footer={(
        <>
          <button type="button" onClick={close} disabled={saving} className="px-4 py-2 rounded-xl border border-gray-200 text-sm">{readOnly ? 'Đóng' : 'Hủy'}</button>
          {!readOnly && (
            <button type="button" onClick={save} disabled={saving}
              className="px-4 py-2 rounded-xl bg-primary-600 text-white text-sm font-medium inline-flex items-center gap-2 disabled:opacity-60">
              {saving && <Loader2 className="w-4 h-4 animate-spin" />} {milestone ? 'Lưu thay đổi' : 'Tạo cột mốc'}
            </button>
          )}
        </>
      )}>
      {locked && !readOnly && (
        <p className="flex items-start gap-2 text-sm text-amber-800 bg-amber-50 rounded-xl px-3 py-2 mb-4">
          <Lock className="w-4 h-4 mt-0.5 shrink-0" /> Đã có {milestone.achievedCount} cặp đôi đạt cột mốc này nên không đổi được số ngày
          và phần thưởng. Muốn đổi quà: tắt cột mốc này rồi tạo cột mốc mới.
        </p>
      )}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="sm:col-span-2">
          <span className="block text-sm font-medium text-gray-700 mb-1">Mã cột mốc</span>
          <p className="font-mono text-sm text-gray-900">{milestone?.milestoneCode || 'Tự sinh khi lưu (CM + số)'}</p>
        </div>
        <div className="sm:col-span-2">
          <label htmlFor="milestoneName" className="block text-sm font-medium text-gray-700 mb-1">Tên cột mốc</label>
          <input id="milestoneName" value={form.milestoneName} maxLength={100} disabled={readOnly}
            onChange={(event) => set('milestoneName')(event.target.value)} className={fieldClass} placeholder="VD: 1 năm yêu nhau" />
          {error('milestoneName')}
        </div>
        <div>
          <label htmlFor="requiredDays" className="block text-sm font-medium text-gray-700 mb-1">Số ngày yêu</label>
          <NumberInput id="requiredDays" value={form.requiredDays} onValueChange={set('requiredDays')} disabled={readOnly || locked}
            min={1} max={36500} suffix="ngày" label="Số ngày" messages={{ range: 'Số ngày từ 1 đến 36.500' }}
            error={errors.requiredDays} className={fieldClass} />
        </div>
        <div>
          <label htmlFor="rewardType" className="block text-sm font-medium text-gray-700 mb-1">Phần thưởng</label>
          <select id="rewardType" value={form.rewardType} disabled={readOnly || locked} onChange={(event) => set('rewardType')(event.target.value)} className={fieldClass}>
            {REWARD_TYPES.map((type) => <option key={type.value} value={type.value}>{type.label}</option>)}
          </select>
          {error('rewardType')}
        </div>
        {form.rewardType === 'voucher' && (
          <>
            <div>
              <label htmlFor="milestoneVoucher" className="block text-sm font-medium text-gray-700 mb-1">Voucher</label>
              <select id="milestoneVoucher" value={form.voucherId} disabled={readOnly || locked} onChange={(event) => set('voucherId')(event.target.value)} className={fieldClass}>
                <option value="">Chọn voucher đang bật</option>
                {milestone?.voucher && !vouchers.some((voucher) => voucher.voucherId === milestone.voucher.voucherId) && (
                  <option value={milestone.voucher.voucherId}>{milestone.voucher.code} (đang tắt)</option>
                )}
                {vouchers.map((voucher) => (
                  <option key={voucher.voucherId} value={voucher.voucherId}>
                    {voucher.code} — {voucher.title}{voucher.isPublic ? ' (mã công khai)' : ''}
                  </option>
                ))}
              </select>
              {selectedVoucher?.isPublic && <p className="text-xs text-amber-700 mt-1">Nên dùng voucher cấp riêng: mã công khai ai cũng nhập được.</p>}
              {error('voucherId')}
            </div>
            <p className="self-end text-xs text-gray-500 pb-2">Voucher dùng được 30 ngày kể từ lúc cặp đôi bấm nhận (không quá ngày hết hạn của voucher).</p>
          </>
        )}
        {form.rewardType === 'points' && (
          <div>
            <label htmlFor="rewardPoints" className="block text-sm font-medium text-gray-700 mb-1">Số điểm chung</label>
            <NumberInput id="rewardPoints" value={form.rewardPoints} onValueChange={set('rewardPoints')} disabled={readOnly || locked}
              min={1} max={9999999} suffix="điểm" label="Số điểm" messages={{ min: 'Số điểm phải lớn hơn 0' }}
              error={errors.rewardPoints} className={fieldClass} />
          </div>
        )}
        <div className="sm:col-span-2">
          <label htmlFor="milestoneDescription" className="block text-sm font-medium text-gray-700 mb-1">Mô tả</label>
          <textarea id="milestoneDescription" rows={2} maxLength={255} value={form.description} disabled={readOnly}
            onChange={(event) => set('description')(event.target.value)} className={`${fieldClass} resize-y`} />
        </div>
        <label className="sm:col-span-2 inline-flex items-center gap-2 text-sm">
          <input type="checkbox" checked={form.isActive} disabled={readOnly} onChange={(event) => set('isActive')(event.target.checked)} className="rounded text-primary-600" />
          Đang bật (mỗi số ngày chỉ có một cột mốc đang bật)
        </label>
      </div>
      {formError && <p role="alert" className="text-sm text-red-600 mt-3">{formError}</p>}
    </Modal>
  );
};

export default MilestoneFormModal;
