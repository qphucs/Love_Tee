import { useEffect, useMemo, useRef, useState } from 'react';
import { Briefcase, Home, MapPin, Save, Tag } from 'lucide-react';
import { Button, Modal } from '../ui';
import SearchableSelect from './SearchableSelect';
import { addressCatalogApi, myAddressApi } from '../../services/myAccountApi';
import { CHECK_FIELDS_MESSAGE } from '../../services/apiClient';
import useToast from '../../hooks/useToast';
import useUnsavedChanges from '../../hooks/useUnsavedChanges';

const LABELS = [
  { value: 'home', label: 'Nhà riêng', icon: Home },
  { value: 'office', label: 'Công ty', icon: Briefcase },
  { value: 'other', label: 'Khác', icon: Tag },
];
const PHONE = /^0\d{9}$/;

const empty = (defaults = {}) => ({
  recipientName: defaults.recipientName || '', phone: defaults.phone || '', provinceCode: '', wardCode: '',
  streetAddress: '', label: 'home', labelName: '', isDefault: false,
});
const fromAddress = (address) => ({
  recipientName: address.recipientName || '', phone: address.phone || '', provinceCode: address.provinceCode || '',
  wardCode: address.wardCode || '', streetAddress: address.streetAddress || '', label: address.label || 'home',
  labelName: address.labelName || '', isDefault: Boolean(address.isDefault),
});

const Field = ({ id, label, error, hint, children }) => (
  <div>
    <label htmlFor={id} className="block text-sm font-semibold text-warm-800 mb-1.5">{label}</label>
    {children}
    {error ? <p className="mt-1.5 text-xs text-danger-600">{error}</p> : hint && <p className="mt-1.5 text-xs text-warm-500">{hint}</p>}
  </div>
);
const inputClass = (error) => `w-full h-11 px-3.5 rounded-xl border bg-white text-[15px] text-warm-900 outline-none focus-visible:ring-2 ${
  error ? 'border-danger-400 focus-visible:ring-danger-500/20' : 'border-warm-200 focus-visible:border-primary-400 focus-visible:ring-primary-500/20'}`;

/**
 * Add / edit an address: Tỉnh / Thành phố then Phường / Xã (two levels since 01/07/2025, searchable lists), street,
 * recipient, phone, label. address = null to add. defaults = { recipientName, phone } suggested for a new address.
 * onSaved(savedAddress) after the request succeeded.
 */
const AddressFormModal = ({ open, address = null, defaults, forceDefault = false, onClose, onSaved }) => {
  const toast = useToast();
  const [form, setForm] = useState(empty(defaults));
  const [initial, setInitial] = useState(empty(defaults));
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [provinces, setProvinces] = useState([]);
  const [wards, setWards] = useState([]);
  const [loadingWards, setLoadingWards] = useState(false);
  const dirty = open && JSON.stringify(form) !== JSON.stringify(initial);
  // read when the modal opens only (a new object on every render of the parent must not reset the form)
  const defaultsRef = useRef(defaults);
  useEffect(() => {
    defaultsRef.current = defaults;
  }, [defaults]);
  const { guardClose, release } = useUnsavedChanges(dirty);

  useEffect(() => {
    if (!open) return;
    const start = address ? fromAddress(address) : empty(defaultsRef.current);
    setForm(start);
    setInitial(start);
    setErrors({});
    addressCatalogApi.provinces().then(setProvinces).catch(() => setProvinces([]));
  }, [open, address]);

  useEffect(() => {
    if (!open || !form.provinceCode) {
      setWards([]);
      return undefined;
    }
    let cancelled = false;
    setLoadingWards(true);
    addressCatalogApi.wards(form.provinceCode)
      .then((list) => { if (!cancelled) setWards(list); })
      .catch(() => { if (!cancelled) setWards([]); })
      .finally(() => { if (!cancelled) setLoadingWards(false); });
    return () => { cancelled = true; };
  }, [open, form.provinceCode]);

  const provinceOptions = useMemo(() => provinces.map((p) => ({ value: p.code, label: p.fullName })), [provinces]);
  const wardOptions = useMemo(() => wards.map((w) => ({ value: w.code, label: w.fullName })), [wards]);

  const set = (field, value) => {
    setForm((current) => ({ ...current, [field]: value, ...(field === 'provinceCode' && value !== current.provinceCode ? { wardCode: '' } : {}) }));
    setErrors((current) => ({ ...current, [field]: undefined, form: undefined }));
  };

  const validate = () => {
    const found = {};
    const name = form.recipientName.trim();
    if (name.length < 2 || name.length > 100) found.recipientName = 'Tên người nhận từ 2 đến 100 ký tự';
    if (!PHONE.test(form.phone.trim())) found.phone = 'Số điện thoại gồm 10 chữ số và bắt đầu bằng 0';
    if (!form.provinceCode) found.provinceCode = 'Vui lòng chọn tỉnh / thành phố';
    if (!form.wardCode) found.wardCode = 'Vui lòng chọn phường / xã';
    if (!form.streetAddress.trim()) found.streetAddress = 'Vui lòng nhập số nhà, tên đường';
    setErrors(found);
    if (Object.keys(found).length) toast.error(CHECK_FIELDS_MESSAGE);
    return Object.keys(found).length === 0;
  };

  const submit = async (event) => {
    event.preventDefault();
    if (!validate()) return;
    const payload = {
      recipientName: form.recipientName.trim(), phone: form.phone.trim(), provinceCode: form.provinceCode,
      wardCode: form.wardCode, streetAddress: form.streetAddress.trim(), label: form.label,
      labelName: form.label === 'other' ? form.labelName.trim() || null : null,
      isDefault: forceDefault || form.isDefault,
    };
    setSaving(true);
    try {
      const saved = address ? await myAddressApi.update(address.addressId, payload) : await myAddressApi.create(payload);
      release();
      toast.success(address ? 'Đã lưu địa chỉ' : 'Đã thêm địa chỉ');
      onSaved(saved);
    } catch (error) {
      const fields = Object.fromEntries((error.fieldErrors || []).map((item) => [item.field, item.message]));
      setErrors(Object.keys(fields).length ? fields : { form: error.message });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal open={open} size="lg" title={address ? 'Sửa địa chỉ' : 'Thêm địa chỉ mới'} onClose={guardClose(onClose)} closeDisabled={saving}
      description="Đơn vị hành chính 2 cấp (Tỉnh / Thành phố và Phường / Xã) áp dụng từ 01/07/2025."
      footer={(
        <>
          <Button variant="outline" onClick={guardClose(onClose)} disabled={saving}>Huỷ</Button>
          <Button type="submit" form="address-form" icon={Save} loading={saving}>{address ? 'Lưu địa chỉ' : 'Thêm địa chỉ'}</Button>
        </>
      )}>
      <form id="address-form" onSubmit={submit} noValidate className="space-y-4">
        {errors.form && <p className="text-sm text-danger-700 bg-danger-50 rounded-xl px-3 py-2" role="alert">{errors.form}</p>}
        {address?.needsUpdate && (
          <p className="text-sm text-amber-800 bg-amber-50 rounded-xl px-3 py-2 flex gap-2">
            <MapPin className="w-4 h-4 mt-0.5 shrink-0" /> Địa chỉ này lưu theo đơn vị hành chính cũ. Hãy chọn lại Tỉnh / Thành phố và Phường / Xã.
          </p>
        )}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Field id="recipientName" label="Người nhận" error={errors.recipientName} hint="2–100 ký tự">
            <input id="recipientName" value={form.recipientName} maxLength={100} autoComplete="name"
              onChange={(event) => set('recipientName', event.target.value)} className={inputClass(errors.recipientName)} />
          </Field>
          <Field id="phone" label="Số điện thoại" error={errors.phone} hint="10 chữ số, bắt đầu bằng 0">
            <input id="phone" value={form.phone} inputMode="tel" maxLength={10} autoComplete="tel"
              onChange={(event) => set('phone', event.target.value.replace(/\D/g, ''))} className={`${inputClass(errors.phone)} font-mono`} />
          </Field>
          <SearchableSelect label="Tỉnh / Thành phố" value={form.provinceCode} options={provinceOptions} loading={!provinces.length}
            onChange={(value) => set('provinceCode', value)} placeholder="Chọn tỉnh / thành phố" searchPlaceholder="Tìm tỉnh / thành phố..."
            error={errors.provinceCode} />
          <SearchableSelect label="Phường / Xã" value={form.wardCode} options={wardOptions} loading={loadingWards}
            disabled={!form.provinceCode} onChange={(value) => set('wardCode', value)}
            placeholder={form.provinceCode ? 'Chọn phường / xã' : 'Chọn tỉnh / thành phố trước'} searchPlaceholder="Tìm phường / xã..."
            error={errors.wardCode} hint={form.provinceCode && wards.length ? `${wards.length} phường / xã / đặc khu` : undefined} />
        </div>
        <Field id="streetAddress" label="Địa chỉ chi tiết" error={errors.streetAddress} hint="Số nhà, tên đường, toà nhà... (tối đa 200 ký tự)">
          <input id="streetAddress" value={form.streetAddress} maxLength={200} autoComplete="street-address"
            onChange={(event) => set('streetAddress', event.target.value)} className={inputClass(errors.streetAddress)}
            placeholder="VD: 12 Nguyễn Trãi, toà A, tầng 3" />
        </Field>
        <fieldset>
          <legend className="block text-sm font-semibold text-warm-800 mb-1.5">Loại địa chỉ</legend>
          <div className="flex flex-wrap gap-2">
            {LABELS.map(({ value, label, icon: Icon }) => (
              <label key={value} className={`cursor-pointer px-3.5 h-10 inline-flex items-center gap-1.5 rounded-xl border text-sm font-medium transition ${
                form.label === value ? 'border-primary-400 bg-primary-50 text-primary-700' : 'border-warm-200 text-warm-700 hover:border-warm-300'}`}>
                <input type="radio" name="label" value={value} checked={form.label === value} onChange={() => set('label', value)} className="sr-only" />
                <Icon className="w-4 h-4" /> {label}
              </label>
            ))}
          </div>
          {form.label === 'other' && (
            <input value={form.labelName} maxLength={30} onChange={(event) => set('labelName', event.target.value)}
              placeholder="Tên nhãn, VD: Nhà bố mẹ (tối đa 30 ký tự)" aria-label="Tên nhãn" className={`${inputClass(errors.labelName)} mt-2 sm:w-80`} />
          )}
        </fieldset>
        {!forceDefault && !(address?.isDefault) && (
          <label className="flex items-center gap-2 text-sm text-warm-800 cursor-pointer">
            <input type="checkbox" checked={form.isDefault} onChange={(event) => set('isDefault', event.target.checked)}
              className="w-4 h-4 accent-primary-600" />
            Đặt làm địa chỉ mặc định
          </label>
        )}
      </form>
    </Modal>
  );
};

export default AddressFormModal;
