import { useCallback, useEffect, useRef, useState } from 'react';
import { Heart, Loader2, Lock, MapPin, Pencil, Search, Ticket, Unlock, UserPlus } from 'lucide-react';
import Modal from '../ui/Modal';
import Notice from '../admin/Notice';
import ConfirmDialog from '../admin/ConfirmDialog';
import Drawer, { DetailGrid } from '../admin/Drawer';
import Loading from '../shared/Loading';
import ErrorState from '../shared/ErrorState';
import MoneyText from '../shared/MoneyText';
import Pagination from '../shared/Pagination';
import SortHeader from '../shared/SortHeader';
import useListParams, { useDebouncedSearch } from '../../hooks/useListParams';
import usePaged from '../../hooks/usePaged';
import { formatDate, formatDateTime } from '../../utils/formatDate';
import { INVOICE_STATUS } from '../../utils/invoiceStatus';
import { CHANNEL_LABELS } from '../invoices/invoiceLabels';

const PHONE = /^0\d{9}$/;
const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const GENDERS = { male: 'Nam', female: 'Nữ', other: 'Khác' };
const COUPLE_STATUS = { active: 'Đang yêu', pending: 'Đang chờ lời mời' };
const today = () => new Date().toISOString().slice(0, 10);

/**
 * Create a customer without an account, or correct one. Store staff (isAdmin false): name and phone. The admin also
 * email (only customers without an account: the email of an online customer is their sign-in email), gender and
 * date of birth. Phone and email must be unique (checked again by the backend). The code is generated.
 */
export const CustomerFormModal = ({ open, customer, api, onClose, onSaved, initialPhone = '', isAdmin = false }) => {
  const [form, setForm] = useState({ fullName: '', phone: '', email: '', gender: '', dob: '' });
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const full = !customer || isAdmin;

  useEffect(() => {
    if (!open) return;
    setForm(customer
      ? { fullName: customer.fullName, phone: customer.phone || '', email: customer.email || '', gender: customer.gender || '', dob: customer.dob || '' }
      : { fullName: '', phone: initialPhone, email: '', gender: '', dob: '' });
    setErrors({});
  }, [open, customer, initialPhone]);

  const set = (field) => (event) => {
    setForm((current) => ({ ...current, [field]: event.target.value }));
    setErrors((current) => ({ ...current, [field]: undefined, form: undefined }));
  };

  const save = async () => {
    const found = {};
    if (!form.fullName.trim()) found.fullName = 'Vui lòng nhập họ tên';
    if (!PHONE.test(form.phone.trim())) found.phone = 'Số điện thoại gồm 10 chữ số, bắt đầu bằng 0';
    if (full && form.email.trim() && !EMAIL.test(form.email.trim())) found.email = 'Email không hợp lệ';
    if (full && form.dob && form.dob >= today()) found.dob = 'Ngày sinh phải trước hôm nay';
    setErrors(found);
    if (Object.keys(found).length) return;
    const payload = { fullName: form.fullName.trim(), phone: form.phone.trim() };
    if (full) Object.assign(payload, { email: form.email.trim() || null, gender: form.gender || null, dob: form.dob || null });
    setSaving(true);
    try {
      const saved = customer ? await api.updateCustomer(customer.customerId, payload) : await api.createCustomer(payload);
      onSaved(saved);
    } catch (err) {
      const fieldErrors = Object.fromEntries((err.fieldErrors || []).map((item) => [item.field, item.message]));
      setErrors(Object.keys(fieldErrors).length ? fieldErrors : { form: err.message });
    } finally {
      setSaving(false);
    }
  };

  const emailLocked = Boolean(customer?.hasAccount);
  return (
    <Modal open={open} size="sm" title={customer ? `Sửa ${customer.customerCode}` : 'Thêm khách hàng'} onClose={onClose} closeDisabled={saving}
      footer={(
        <>
          <button type="button" onClick={onClose} disabled={saving} className="px-4 py-2 rounded-xl border border-gray-200 text-sm">Hủy</button>
          <button type="button" onClick={save} disabled={saving}
            className="px-4 py-2 rounded-xl bg-primary-600 text-white text-sm font-medium inline-flex items-center gap-2 disabled:opacity-60">
            {saving && <Loader2 className="w-4 h-4 animate-spin" />} Lưu
          </button>
        </>
      )}>
      <div className="space-y-3 text-sm">
        <div>
          <span className="block text-gray-700 mb-1">Mã khách hàng</span>
          <p className="font-mono">{customer?.customerCode || 'Tự sinh khi lưu (CUS + số)'}</p>
        </div>
        <div>
          <label htmlFor="customerName" className="block text-gray-700 mb-1">Họ tên *</label>
          <input id="customerName" value={form.fullName} maxLength={100} onChange={set('fullName')} className="input-field py-2" autoFocus />
          {errors.fullName && <p className="text-xs text-red-600 mt-1">{errors.fullName}</p>}
        </div>
        <div>
          <label htmlFor="customerPhone" className="block text-gray-700 mb-1">Số điện thoại *</label>
          <input id="customerPhone" value={form.phone} inputMode="tel" maxLength={10}
            onChange={(event) => set('phone')({ target: { value: event.target.value.replace(/\D/g, '') } })} className="input-field py-2 font-mono" />
          {errors.phone && <p className="text-xs text-red-600 mt-1">{errors.phone}</p>}
        </div>
        {full && (
          <>
            <div>
              <label htmlFor="customerEmail" className="block text-gray-700 mb-1">Email</label>
              <input id="customerEmail" type="email" value={form.email} maxLength={255} onChange={set('email')} disabled={emailLocked}
                className="input-field py-2 disabled:bg-gray-50 disabled:text-gray-500" />
              {emailLocked && <p className="text-xs text-gray-500 mt-1">Email đăng nhập của khách có tài khoản, không sửa ở đây.</p>}
              {errors.email && <p className="text-xs text-red-600 mt-1">{errors.email}</p>}
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="customerGender" className="block text-gray-700 mb-1">Giới tính</label>
                <select id="customerGender" value={form.gender} onChange={set('gender')} className="input-field py-2">
                  <option value="">Không chọn</option>
                  {Object.entries(GENDERS).map(([code, label]) => <option key={code} value={code}>{label}</option>)}
                </select>
              </div>
              <div>
                <label htmlFor="customerDob" className="block text-gray-700 mb-1">Ngày sinh</label>
                <input id="customerDob" type="date" value={form.dob} max={today()} onChange={set('dob')} className="input-field py-2" />
                {errors.dob && <p className="text-xs text-red-600 mt-1">{errors.dob}</p>}
              </div>
            </div>
          </>
        )}
        {customer && !isAdmin && <p className="text-xs text-gray-500">Nhân viên chỉ sửa được họ tên và số điện thoại. Điểm không sửa tay.</p>}
        {errors.form && <p className="text-xs text-red-600">{errors.form}</p>}
      </div>
    </Modal>
  );
};

/** Invoices of the customer the viewer may see, page by page. */
const CustomerInvoices = ({ api, customerId, reloadKey }) => {
  const { result, error, setPage, setSize } = usePaged((page, size) => api.getInvoices(customerId, { page, size }), `${customerId}|${reloadKey}`);
  if (error) return <ErrorState title="Không tải được hoá đơn" message={error.message} />;
  if (!result) return <Loading text="Đang tải hoá đơn..." />;
  if (!result.items.length) return <p className="text-gray-500">Chưa có hoá đơn.</p>;
  return (
    <div className="border border-gray-100 rounded-2xl overflow-hidden">
      <ul className="divide-y divide-gray-100">
        {result.items.map((invoice) => (
          <li key={invoice.invoiceId} className="p-3 flex justify-between gap-3">
            <div>
              <p className="font-mono font-semibold">{invoice.invoiceCode}</p>
              <p className="text-xs text-gray-500">{CHANNEL_LABELS[invoice.invoiceChannel]}{invoice.storeName ? ` · ${invoice.storeName}` : ''} · {formatDateTime(invoice.createdAt, { seconds: false })}</p>
            </div>
            <div className="text-right">
              <MoneyText value={invoice.grandTotal} className="font-semibold" />
              <p className="text-xs text-gray-500">{INVOICE_STATUS[invoice.invoiceStatus]?.label || invoice.invoiceStatus}</p>
            </div>
          </li>
        ))}
      </ul>
      <Pagination page={result.page} size={result.size} totalItems={result.totalItems} totalPages={result.totalPages} onPageChange={setPage} onSizeChange={setSize} />
    </div>
  );
};

/** Detail: information, totals, addresses, usable vouchers, couple and the invoices the viewer may see. */
const CustomerDrawer = ({ api, customerId, isAdmin, onClose, onChanged }) => {
  const [detail, setDetail] = useState(null);
  const [error, setError] = useState(null);
  const [editing, setEditing] = useState(false);
  const [confirmLock, setConfirmLock] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState(null);
  const [reloadKey, setReloadKey] = useState(0);

  const load = useCallback(async () => {
    setError(null);
    try {
      setDetail(await api.getCustomer(customerId));
    } catch (err) {
      setError(err);
    }
  }, [api, customerId]);

  useEffect(() => {
    load();
  }, [load]);

  const toggleLock = async () => {
    setBusy(true);
    try {
      const next = detail.customer.status === 'blocked' ? 'active' : 'blocked';
      await api.setStatus(customerId, next);
      setNotice({ type: 'success', text: next === 'blocked' ? 'Đã khóa khách hàng (tài khoản không đăng nhập được)' : 'Đã mở khóa khách hàng' });
      await load();
      onChanged();
    } catch (err) {
      setNotice({ type: 'error', text: err.message });
    } finally {
      setBusy(false);
      setConfirmLock(false);
    }
  };

  const customer = detail?.customer;
  const blocked = customer?.status === 'blocked';
  return (
    <Drawer open onClose={onClose} title={customer ? `${customer.customerCode} · ${customer.fullName}` : 'Khách hàng'}
      badge={customer && <span className={`px-2.5 py-1 rounded-full text-xs font-semibold ${blocked ? 'bg-red-50 text-red-600' : 'bg-emerald-50 text-emerald-700'}`}>{blocked ? 'Đã khóa' : 'Hoạt động'}</span>}
      actions={customer && (
        <>
          <button type="button" onClick={() => setEditing(true)} className="px-3 py-1.5 rounded-lg border border-gray-200 text-sm inline-flex items-center gap-1 hover:bg-gray-50">
            <Pencil className="w-4 h-4" /> {isAdmin ? 'Sửa' : 'Sửa tên / SĐT'}
          </button>
          {isAdmin && (
            <button type="button" onClick={() => setConfirmLock(true)}
              className={`px-3 py-1.5 rounded-lg text-sm inline-flex items-center gap-1 ${blocked ? 'bg-emerald-600 text-white' : 'border border-red-200 text-red-600 hover:bg-red-50'}`}>
              {blocked ? <Unlock className="w-4 h-4" /> : <Lock className="w-4 h-4" />} {blocked ? 'Mở khóa' : 'Khóa'}
            </button>
          )}
        </>
      )}>
      {error ? <ErrorState title="Không tải được khách hàng" message={error.message} onRetry={load} /> : !detail ? <Loading text="Đang tải..." /> : (
        <div className="space-y-6 text-sm">
          <Notice notice={notice} onClose={() => setNotice(null)} />
          <DetailGrid rows={[
            ['Mã khách', <span key="code" className="font-mono">{customer.customerCode}</span>],
            ['Số điện thoại', <span key="phone" className="font-mono">{customer.phone || '—'}</span>],
            ['Email', customer.email],
            ['Loại khách', customer.hasAccount ? 'Có tài khoản online' : 'Khách tại quầy'],
            ['Giới tính', GENDERS[customer.gender]],
            ['Ngày sinh', customer.dob ? formatDate(customer.dob) : null],
            ['Điểm tích lũy', <span key="points" className="text-primary-600 font-semibold">{customer.totalPoints}</span>],
            ['Tổng đơn', customer.orderCount],
            ['Tổng chi tiêu', <MoneyText key="spent" value={customer.totalSpent} />],
            ['Ngày tạo', formatDateTime(customer.createdAt, { seconds: false })],
            ['Cập nhật', formatDateTime(customer.updatedAt, { seconds: false })],
          ]} />
          {!isAdmin && <p className="text-xs text-gray-500">Tổng đơn và chi tiêu tính trên đơn online và hoá đơn tại cửa hàng của bạn.</p>}

          <section>
            <h3 className="font-semibold text-gray-900 mb-2 flex items-center gap-2"><MapPin className="w-4 h-4" /> Địa chỉ ({detail.addresses.length})</h3>
            {detail.addresses.length === 0 ? <p className="text-gray-500">Chưa có địa chỉ.</p> : (
              <ul className="space-y-2">
                {detail.addresses.map((address) => (
                  <li key={address.addressId} className="border border-gray-100 rounded-xl p-3">
                    <p className="font-medium">{address.recipientName} · <span className="font-mono">{address.phone}</span>
                      {address.isDefault && <span className="ml-2 text-xs bg-primary-50 text-primary-600 px-2 py-0.5 rounded-full">Mặc định</span>}</p>
                    <p className="text-gray-600">{address.streetAddress}</p>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section>
            <h3 className="font-semibold text-gray-900 mb-2 flex items-center gap-2"><Ticket className="w-4 h-4" /> Voucher đang có ({detail.vouchers.length})</h3>
            {detail.vouchers.length === 0 ? <p className="text-gray-500">Không có voucher dùng được.</p> : (
              <ul className="divide-y divide-gray-100 border border-gray-100 rounded-xl">
                {detail.vouchers.map((voucher) => (
                  <li key={voucher.customerVoucherId ?? voucher.code} className="p-3 flex justify-between gap-3">
                    <div><p className="font-mono font-semibold">{voucher.code}</p><p className="text-xs text-gray-500">{voucher.title} · {voucher.summary}{voucher.sharedWithCouple ? ' · dùng chung cặp đôi' : ''}</p></div>
                    <p className="text-xs text-gray-500 whitespace-nowrap">{voucher.expiresAt ? `HSD ${formatDate(voucher.expiresAt)}` : 'Không hạn'}</p>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section>
            <h3 className="font-semibold text-gray-900 mb-2 flex items-center gap-2"><Heart className="w-4 h-4" /> Cặp đôi</h3>
            {!detail.couple ? <p className="text-gray-500">Chưa ghép đôi.</p> : (
              <DetailGrid rows={[
                ['Tên cặp', detail.couple.coupleName || '—'],
                ['Trạng thái', COUPLE_STATUS[detail.couple.status] || detail.couple.status],
                ['Người kia', `${detail.couple.partnerName || '—'}${detail.couple.partnerCode ? ` (${detail.couple.partnerCode})` : ''}`],
                ['Điểm chung', detail.couple.sharedPoints],
                detail.couple.pairedAt && ['Ghép đôi lúc', formatDateTime(detail.couple.pairedAt, { seconds: false })],
              ]} />
            )}
          </section>

          <section>
            <h3 className="font-semibold text-gray-900 mb-2">Lịch sử hoá đơn</h3>
            <CustomerInvoices api={api} customerId={customerId} reloadKey={reloadKey} />
          </section>
        </div>
      )}
      <CustomerFormModal open={editing} customer={customer} api={api} isAdmin={isAdmin} onClose={() => setEditing(false)}
        onSaved={() => { setEditing(false); setNotice({ type: 'success', text: 'Đã cập nhật khách hàng' }); load(); setReloadKey((key) => key + 1); onChanged(); }} />
      <ConfirmDialog open={confirmLock} title={blocked ? 'Mở khóa khách hàng?' : 'Khóa khách hàng?'}
        message={blocked ? `${customer?.fullName} sẽ đăng nhập và mua hàng lại được.` : `${customer?.fullName} sẽ không đăng nhập được. Dữ liệu, điểm và hoá đơn vẫn giữ nguyên.`}
        confirmText={blocked ? 'Mở khóa' : 'Khóa'} danger={!blocked} loading={busy} onConfirm={toggleLock} onCancel={() => setConfirmLock(false)} />
    </Drawer>
  );
};

/**
 * Customers: search (code, name, phone, email), filters status / type, sort by column, server paging kept in the URL.
 * Staff create counter customers and correct name / phone; the admin also edits email, gender, birthday and locks.
 */
const CustomerBoard = ({ api, isAdmin = false }) => {
  const { params, page, size, setParams, setPage, setSize } = useListParams({ keyword: '', status: '', type: '', sort: '' });
  const applyKeyword = useCallback((keyword) => setParams({ keyword }), [setParams]);
  const [keywordInput, setKeywordInput] = useDebouncedSearch(params.keyword, applyKeyword);
  const [list, setList] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [creating, setCreating] = useState(false);
  const [selected, setSelected] = useState(null);
  const [notice, setNotice] = useState(null);
  const requestCounter = useRef(0);

  const load = useCallback(async ({ silent = false } = {}) => {
    const requestId = ++requestCounter.current;
    if (!silent) setLoading(true);
    setError(null);
    try {
      const result = await api.getCustomers({ ...params, page, size });
      if (requestId === requestCounter.current) setList(result);
    } catch (err) {
      if (requestId === requestCounter.current) setError(err);
    } finally {
      if (requestId === requestCounter.current) setLoading(false);
    }
  }, [api, params, page, size]);

  useEffect(() => {
    load();
  }, [load]);

  const items = list?.items || [];
  const onSort = (sort) => setParams({ sort });
  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-gray-900">Khách hàng</h2>
          <p className="text-sm text-gray-500 mt-1">Mã khách tự sinh, số điện thoại không trùng. {isAdmin ? 'Khách chỉ khoá / mở khoá, không xoá.' : 'Nhân viên sửa được họ tên và số điện thoại.'}</p>
        </div>
        <button type="button" onClick={() => setCreating(true)} className="btn-primary px-4 py-2.5 text-sm inline-flex items-center gap-2">
          <UserPlus className="w-4 h-4" /> Thêm khách hàng
        </button>
      </div>
      <Notice notice={notice} onClose={() => setNotice(null)} />
      <div className="bg-white rounded-2xl border border-gray-100 p-4 flex flex-col md:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input type="search" value={keywordInput} onChange={(event) => setKeywordInput(event.target.value)} placeholder="Mã, tên, SĐT hoặc email"
            aria-label="Tìm khách hàng" className="w-full pl-9 pr-3 py-2 bg-gray-50 border border-gray-100 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary-200" />
        </div>
        <select value={params.type} onChange={(event) => setParams({ type: event.target.value })} aria-label="Loại khách" className="px-3 py-2 border border-gray-200 rounded-xl bg-white text-sm">
          <option value="">Mọi loại khách</option>
          <option value="online">Có tài khoản online</option>
          <option value="counter">Khách tại quầy</option>
        </select>
        <select value={params.status} onChange={(event) => setParams({ status: event.target.value })} aria-label="Trạng thái" className="px-3 py-2 border border-gray-200 rounded-xl bg-white text-sm">
          <option value="">Mọi trạng thái</option>
          <option value="active">Hoạt động</option>
          <option value="blocked">Đã khóa</option>
        </select>
      </div>
      <div className="bg-white rounded-2xl border border-gray-100 overflow-hidden">
        {loading && !list ? <Loading text="Đang tải khách hàng..." /> : error ? (
          <div className="p-4"><ErrorState title="Không tải được khách hàng" message={error.message} onRetry={() => load()} /></div>
        ) : items.length === 0 ? (
          <p className="text-sm text-gray-500 text-center py-16">Không có khách hàng nào.</p>
        ) : (
          <div className={`overflow-x-auto ${loading ? 'opacity-60' : ''}`}>
            <table className="w-full text-sm min-w-[980px]">
              <thead className="bg-gray-50 text-gray-500 text-left">
                <tr>
                  <SortHeader field="code" label="Mã" sort={params.sort} onSort={onSort} first="desc" />
                  <SortHeader field="name" label="Họ tên" sort={params.sort} onSort={onSort} />
                  <th className="px-4 py-3 font-medium">SĐT</th>
                  <th className="px-4 py-3 font-medium">Email</th>
                  <th className="px-4 py-3 font-medium">Loại</th>
                  <SortHeader field="orders" label="Tổng đơn" sort={params.sort} onSort={onSort} first="desc" align="right" />
                  <SortHeader field="spent" label="Tổng chi tiêu" sort={params.sort} onSort={onSort} first="desc" align="right" />
                  <SortHeader field="points" label="Điểm" sort={params.sort} onSort={onSort} first="desc" align="right" />
                  <th className="px-4 py-3 font-medium">Trạng thái</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {items.map((customer) => (
                  <tr key={customer.customerId} onClick={() => setSelected(customer.customerId)} className="cursor-pointer hover:bg-gray-50">
                    <td className="px-4 py-3 font-mono text-xs">{customer.customerCode}</td>
                    <td className="px-4 py-3 font-medium text-gray-900">{customer.fullName}</td>
                    <td className="px-4 py-3 font-mono">{customer.phone || '—'}</td>
                    <td className="px-4 py-3 text-gray-600 max-w-[200px] truncate">{customer.email || '—'}</td>
                    <td className="px-4 py-3 text-xs text-gray-600">{customer.hasAccount ? 'Online' : 'Tại quầy'}</td>
                    <td className="px-4 py-3 text-right">{customer.orderCount}</td>
                    <td className="px-4 py-3 text-right"><MoneyText value={customer.totalSpent} /></td>
                    <td className="px-4 py-3 text-right">{customer.totalPoints}</td>
                    <td className="px-4 py-3">
                      <span className={`px-2.5 py-1 rounded-full text-xs font-semibold ${customer.status === 'blocked' ? 'bg-red-50 text-red-600' : 'bg-emerald-50 text-emerald-700'}`}>
                        {customer.status === 'blocked' ? 'Đã khóa' : 'Hoạt động'}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {list && !error && (
          <Pagination page={list.page} size={list.size} totalItems={list.totalItems} totalPages={list.totalPages} onPageChange={setPage} onSizeChange={setSize} />
        )}
      </div>
      <CustomerFormModal open={creating} api={api} isAdmin={isAdmin} onClose={() => setCreating(false)}
        onSaved={(saved) => { setCreating(false); setNotice({ type: 'success', text: `Đã thêm ${saved.fullName} (${saved.customerCode})` }); load({ silent: true }); }} />
      {selected && <CustomerDrawer key={selected} api={api} customerId={selected} isAdmin={isAdmin} onClose={() => setSelected(null)} onChanged={() => load({ silent: true })} />}
    </div>
  );
};

export default CustomerBoard;
