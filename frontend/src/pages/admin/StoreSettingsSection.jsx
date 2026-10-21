import { useCallback, useEffect, useMemo, useState } from 'react';
import { Landmark, Loader2, RotateCcw, Save, Store } from 'lucide-react';
import SearchableSelect from '../../components/account/SearchableSelect';
import { bankAccountApi } from '../../services/walletApi';
import { holderName } from '../../utils/holderName';
import Loading from '../../components/shared/Loading';
import ErrorState from '../../components/shared/ErrorState';
import useConfirm from '../../hooks/useConfirm';
import useToast from '../../hooks/useToast';
import useUnsavedChanges from '../../hooks/useUnsavedChanges';
import { adminStoreSettingsApi } from '../../services/adminApi';
import { setStoreInfo } from '../../services/storeInfo';
import { CHECK_FIELDS_MESSAGE } from '../../services/apiClient';
import { formatDateTime } from '../../utils/formatDate';

const EMPTY = {
  storeName: '', phone: '', email: '', address: '', receiptFooter: '', bankCode: '', bankAccountNumber: '', bankAccountHolder: '',
};
const PHONE = /^0\d{9,10}$/;
const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

const toForm = (info) => Object.fromEntries(Object.keys(EMPTY).map((key) => [key, info?.[key] || '']));

const fieldClass = 'w-full border border-gray-200 rounded-xl px-4 py-2.5 focus:outline-none focus:ring-2 focus:ring-primary-200 bg-gray-50 text-gray-900';

/**
 * "Thông tin cửa hàng" (admin): the one shop's name, phone, email, address and the thank-you line of the receipt.
 * Shown in the site footer, the counter header, the POS app and every receipt. Saved after a confirmation.
 * Also the bank account that receives Ví LoveTee top-ups (the account linked with SePay); never shown publicly.
 */
const StoreSettingsSection = () => {
  const [saved, setSaved] = useState(null);
  const [form, setForm] = useState(EMPTY);
  const [errors, setErrors] = useState({});
  const [loadError, setLoadError] = useState(null);
  const [saving, setSaving] = useState(false);
  const [banks, setBanks] = useState([]);
  const confirm = useConfirm();
  const toast = useToast();
  const bankOptions = useMemo(() => banks.map((bank) => ({ value: bank.code, label: `${bank.shortName} (${bank.code})`, hint: bank.name })), [banks]);
  const dirty = Boolean(saved) && JSON.stringify(form) !== JSON.stringify(toForm(saved));
  const { release } = useUnsavedChanges(dirty);

  const load = useCallback(() => {
    setLoadError(null);
    adminStoreSettingsApi.get()
      .then((info) => { setSaved(info); setForm(toForm(info)); })
      .catch(setLoadError);
  }, []);

  useEffect(() => {
    load();
    bankAccountApi.banks().then(setBanks).catch(() => setBanks([]));
  }, [load]);

  const set = (field) => (event) => {
    setForm((current) => ({ ...current, [field]: event.target.value }));
    setErrors((current) => ({ ...current, [field]: undefined, form: undefined }));
  };

  const validate = () => {
    const found = {};
    if (!form.storeName.trim()) found.storeName = 'Vui lòng nhập tên cửa hàng';
    if (form.phone.trim() && !PHONE.test(form.phone.trim())) found.phone = 'Số điện thoại gồm 10–11 chữ số và bắt đầu bằng 0';
    if (form.email.trim() && !EMAIL.test(form.email.trim())) found.email = 'Email không đúng định dạng';
    const bankFilled = [form.bankCode, form.bankAccountNumber.trim(), holderName(form.bankAccountHolder)].filter(Boolean).length;
    if (bankFilled > 0 && bankFilled < 3) found.bank = 'Nhập đủ ngân hàng, số tài khoản và tên chủ tài khoản (hoặc để trống cả ba để đóng nạp tiền)';
    if (form.bankAccountNumber.trim() && !/^\d{6,19}$/.test(form.bankAccountNumber.trim())) found.bankAccountNumber = 'Số tài khoản gồm 6–19 chữ số';
    setErrors(found);
    if (Object.keys(found).length) toast.error(CHECK_FIELDS_MESSAGE);
    return Object.keys(found).length === 0;
  };

  const save = async () => {
    if (!validate()) return;
    const payload = Object.fromEntries(Object.entries(form).map(([key, value]) => [key, value.trim()]));
    payload.bankAccountHolder = holderName(payload.bankAccountHolder);
    let result = null;
    setSaving(true);
    const ok = await confirm({
      title: 'Lưu thông tin cửa hàng?',
      message: 'Thông tin mới hiện ngay ở chân trang web, khu bán hàng, app POS và các hoá đơn in từ bây giờ.',
      details: [
        `Tên: ${payload.storeName}`,
        payload.phone && `SĐT: ${payload.phone}`,
        payload.email && `Email: ${payload.email}`,
        payload.address && `Địa chỉ: ${payload.address}`,
        payload.receiptFooter && `Cuối hoá đơn: ${payload.receiptFooter}`,
        payload.bankCode ? `Nhận tiền nạp: ${payload.bankCode} ${payload.bankAccountNumber} · ${payload.bankAccountHolder}` : 'Nạp tiền vào ví: đang đóng (chưa có tài khoản nhận)',
      ].filter(Boolean),
      confirmText: 'Lưu thông tin',
      onConfirm: async () => {
        try {
          result = await adminStoreSettingsApi.update(payload);
        } catch (err) {
          const fieldErrors = Object.fromEntries((err.fieldErrors || []).map((item) => [item.field, item.message]));
          setErrors(Object.keys(fieldErrors).length ? fieldErrors : { form: err.message });
          throw err;
        }
      },
    });
    setSaving(false);
    if (!ok || !result) return;
    release();
    setSaved(result);
    setForm(toForm(result));
    setStoreInfo(result);
    toast.success('Đã lưu thông tin cửa hàng');
  };

  return (
    <div id="store" className="bg-white rounded-3xl p-6 md:p-8 shadow-sm border border-gray-100">
      <h3 className="text-lg font-bold text-gray-900 mb-6 flex items-center gap-2 border-b border-gray-100 pb-4">
        <Store className="w-5 h-5 text-primary-500" /> Thông tin cửa hàng
      </h3>
      {loadError ? <ErrorState title="Không tải được thông tin cửa hàng" message={loadError.message} onRetry={load} />
        : !saved ? <Loading text="Đang tải thông tin cửa hàng..." /> : (
          <div className="space-y-5">
            {errors.form && <p className="text-sm text-red-600 bg-red-50 rounded-lg p-2">{errors.form}</p>}
            <label className="block">
              <span className="block text-sm font-medium text-gray-700 mb-1">Tên cửa hàng *</span>
              <input value={form.storeName} onChange={set('storeName')} maxLength={100} className={fieldClass} />
              {errors.storeName && <span className="text-xs text-red-600">{errors.storeName}</span>}
            </label>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              <label className="block">
                <span className="block text-sm font-medium text-gray-700 mb-1">Số điện thoại</span>
                <input value={form.phone} inputMode="tel" maxLength={11}
                  onChange={(event) => set('phone')({ target: { value: event.target.value.replace(/\D/g, '') } })} className={`${fieldClass} font-mono`} />
                {errors.phone && <span className="text-xs text-red-600">{errors.phone}</span>}
              </label>
              <label className="block">
                <span className="block text-sm font-medium text-gray-700 mb-1">Email liên hệ</span>
                <input type="email" value={form.email} onChange={set('email')} maxLength={255} className={fieldClass} />
                {errors.email && <span className="text-xs text-red-600">{errors.email}</span>}
              </label>
            </div>
            <label className="block">
              <span className="block text-sm font-medium text-gray-700 mb-1">Địa chỉ cửa hàng</span>
              <textarea value={form.address} onChange={set('address')} maxLength={500} className={`${fieldClass} resize-none h-20`} />
              {errors.address && <span className="text-xs text-red-600">{errors.address}</span>}
            </label>
            <label className="block">
              <span className="block text-sm font-medium text-gray-700 mb-1">Lời cảm ơn cuối hoá đơn</span>
              <input value={form.receiptFooter} onChange={set('receiptFooter')} maxLength={255} className={fieldClass}
                placeholder="VD: Cảm ơn quý khách. Hẹn gặp lại!" />
              {errors.receiptFooter && <span className="text-xs text-red-600">{errors.receiptFooter}</span>}
            </label>
            <fieldset className="rounded-2xl border border-gray-100 bg-gray-50/60 p-4 space-y-4">
              <legend className="px-1 text-sm font-semibold text-gray-800 inline-flex items-center gap-2">
                <Landmark className="w-4 h-4 text-primary-500" /> Tài khoản nhận tiền nạp (liên kết SePay)
              </legend>
              <p className="text-xs text-gray-500">Khách chuyển khoản nạp Ví LoveTee vào tài khoản này. Để trống cả ba = đóng nạp tiền. Không hiện ở trang công khai.</p>
              <SearchableSelect label="Ngân hàng" value={form.bankCode} options={bankOptions} loading={!banks.length}
                onChange={(value) => set('bankCode')({ target: { value } })} placeholder="Chọn ngân hàng" searchPlaceholder="Tìm tên hoặc mã ngân hàng..." />
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                <label className="block">
                  <span className="block text-sm font-medium text-gray-700 mb-1">Số tài khoản</span>
                  <input value={form.bankAccountNumber} inputMode="numeric" maxLength={19}
                    onChange={(event) => set('bankAccountNumber')({ target: { value: event.target.value.replace(/\D/g, '') } })} className={`${fieldClass} font-mono`} />
                  {errors.bankAccountNumber && <span className="text-xs text-red-600">{errors.bankAccountNumber}</span>}
                </label>
                <label className="block">
                  <span className="block text-sm font-medium text-gray-700 mb-1">Tên chủ tài khoản</span>
                  <input value={form.bankAccountHolder} maxLength={100} onChange={set('bankAccountHolder')}
                    onBlur={() => set('bankAccountHolder')({ target: { value: holderName(form.bankAccountHolder) } })} className={fieldClass}
                    placeholder="IN HOA KHÔNG DẤU" />
                </label>
              </div>
              {errors.bank && <p className="text-xs text-red-600">{errors.bank}</p>}
            </fieldset>
            <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
              <p className="text-xs text-gray-500">{saved.updatedAt ? `Cập nhật lần cuối ${formatDateTime(saved.updatedAt, { seconds: false })}` : 'Chưa cập nhật'}</p>
              <div className="flex gap-2">
                <button type="button" onClick={() => { setForm(toForm(saved)); setErrors({}); }} disabled={!dirty || saving}
                  className="px-4 py-2 rounded-xl border border-gray-200 text-sm inline-flex items-center gap-2 disabled:opacity-50">
                  <RotateCcw className="w-4 h-4" /> Hoàn tác
                </button>
                <button type="button" onClick={save} disabled={!dirty || saving}
                  className="px-5 py-2 bg-primary-600 text-white rounded-xl text-sm font-bold inline-flex items-center gap-2 hover:bg-primary-700 disabled:opacity-50">
                  {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />} Lưu thông tin cửa hàng
                </button>
              </div>
            </div>
          </div>
        )}
    </div>
  );
};

export default StoreSettingsSection;
