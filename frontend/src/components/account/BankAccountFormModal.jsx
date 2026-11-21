import { useEffect, useMemo, useState } from 'react';
import { Button, Input, Modal } from '../ui';
import PasswordField from './PasswordField';
import SearchableSelect from './SearchableSelect';
import { holderName } from '../../utils/holderName';
import { bankAccountApi } from '../../services/walletApi';

/**
 * Link a bank account: bank of the list, number (6–19 digits), holder = the customer's own name (typed or prefilled,
 * shown IN HOA KHÔNG DẤU), current password. onSaved(account) after success; field errors of the server are shown inline.
 */
const BankAccountFormModal = ({ open, profileName, onClose, onSaved }) => {
  const [banks, setBanks] = useState(null);
  const [form, setForm] = useState({ bankCode: '', accountNumber: '', accountHolder: '' });
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    setForm({ bankCode: '', accountNumber: '', accountHolder: holderName(profileName) });
    setPassword('');
    setErrors({});
    bankAccountApi.banks().then(setBanks).catch((error) => setErrors({ form: error.message }));
  }, [open, profileName]);

  const options = useMemo(() => (banks || []).map((bank) => ({ value: bank.code, label: `${bank.shortName} (${bank.code})`, hint: bank.name })), [banks]);
  const set = (key) => (value) => {
    setForm((current) => ({ ...current, [key]: value }));
    setErrors((current) => ({ ...current, [key]: undefined, form: undefined }));
  };

  const submit = async (event) => {
    event.preventDefault();
    const found = {};
    if (!form.bankCode) found.bankCode = 'Vui lòng chọn ngân hàng';
    if (!/^\d{6,19}$/.test(form.accountNumber)) found.accountNumber = 'Số tài khoản gồm 6–19 chữ số';
    if (!holderName(form.accountHolder)) found.accountHolder = 'Vui lòng nhập tên chủ tài khoản';
    else if (holderName(form.accountHolder) !== holderName(profileName)) {
      found.accountHolder = `Tên chủ tài khoản phải trùng họ tên trong hồ sơ (${holderName(profileName)})`;
    }
    if (!password) found.currentPassword = 'Vui lòng nhập mật khẩu hiện tại';
    setErrors(found);
    if (Object.keys(found).length) return;
    setBusy(true);
    try {
      const account = await bankAccountApi.add({ ...form, accountHolder: holderName(form.accountHolder), currentPassword: password });
      onSaved(account);
    } catch (error) {
      const fields = Object.fromEntries((error.fieldErrors || []).map((item) => [item.field, item.message]));
      setErrors({ ...fields, form: Object.keys(fields).length ? undefined : error.message });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal open={open} title="Liên kết tài khoản ngân hàng" size="md" onClose={onClose} closeDisabled={busy}
      description="Chỉ liên kết tài khoản đứng tên chính bạn. Tài khoản cần được xác minh trước khi nhận tiền rút."
      footer={(
        <>
          <Button variant="ghost" onClick={onClose} disabled={busy}>Huỷ</Button>
          <Button type="submit" form="bank-account-form" loading={busy}>Liên kết</Button>
        </>
      )}>
      <form id="bank-account-form" onSubmit={submit} noValidate className="space-y-4">
        <SearchableSelect label="Ngân hàng" value={form.bankCode} options={options} onChange={set('bankCode')} loading={!banks}
          placeholder="Chọn ngân hàng" searchPlaceholder="Tìm tên hoặc mã ngân hàng..." error={errors.bankCode} />
        <Input label="Số tài khoản" inputMode="numeric" autoComplete="off" value={form.accountNumber} maxLength={19}
          onChange={(event) => set('accountNumber')(event.target.value.replace(/\D/g, ''))} error={errors.accountNumber}
          helperText="6–19 chữ số, không có dấu cách." tabular />
        <Input label="Tên chủ tài khoản" value={form.accountHolder} maxLength={100}
          onChange={(event) => set('accountHolder')(event.target.value)}
          onBlur={() => set('accountHolder')(holderName(form.accountHolder))} error={errors.accountHolder}
          helperText="IN HOA KHÔNG DẤU, đúng như in trên thẻ / app ngân hàng; phải trùng họ tên trong hồ sơ." />
        <PasswordField value={password} onChange={(value) => { setPassword(value); setErrors((e) => ({ ...e, currentPassword: undefined })); }}
          error={errors.currentPassword} />
        {errors.form && <p role="alert" className="text-sm text-danger-600 bg-danger-50 rounded-xl p-3">{errors.form}</p>}
      </form>
    </Modal>
  );
};

export default BankAccountFormModal;
