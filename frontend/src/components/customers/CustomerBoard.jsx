import { useCallback, useEffect, useRef, useState } from 'react';
import { Loader2, Lock, Pencil, Search, Unlock, UserPlus, X } from 'lucide-react';
import Modal from '../ui/Modal';
import Notice from '../admin/Notice';
import AdminPagination from '../admin/AdminPagination';
import Loading from '../shared/Loading';
import ErrorState from '../shared/ErrorState';
import MoneyText from '../shared/MoneyText';
import { formatDateTime } from '../../utils/formatDate';
import { INVOICE_STATUS } from '../../utils/invoiceStatus';
import { CHANNEL_LABELS } from '../invoices/invoiceLabels';

const PAGE_SIZE = 20;
const PHONE = /^0\d{9}$/;
const GENDERS = { male: 'Nam', female: 'Nữ', other: 'Khác' };

/** Create (fullName, phone, email, gender) or edit (fullName, phone). Phone must be unique (checked by the backend). */
export const CustomerFormModal = ({ open, customer, api, onClose, onSaved, initialPhone = '' }) => {
  const [form, setForm] = useState({ fullName: '', phone: '', email: '', gender: '' });
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setForm(customer ? { fullName: customer.fullName, phone: customer.phone || '', email: '', gender: '' }
      : { fullName: '', phone: initialPhone, email: '', gender: '' });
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
    setErrors(found);
    if (Object.keys(found).length) return;
    setSaving(true);
    try {
      const saved = customer
        ? await api.updateCustomer(customer.customerId, { fullName: form.fullName.trim(), phone: form.phone.trim() })
        : await api.createCustomer({ fullName: form.fullName.trim(), phone: form.phone.trim(), email: form.email.trim() || null, gender: form.gender || null });
      onSaved(saved);
    } catch (err) {
      const fieldErrors = Object.fromEntries((err.fieldErrors || []).map((item) => [item.field, item.message]));
      setErrors(Object.keys(fieldErrors).length ? fieldErrors : { form: err.message });
    } finally {
      setSaving(false);
    }
  };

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
        {!customer && (
          <>
            <div>
              <label htmlFor="customerEmail" className="block text-gray-700 mb-1">Email</label>
              <input id="customerEmail" type="email" value={form.email} maxLength={255} onChange={set('email')} className="input-field py-2" />
              {errors.email && <p className="text-xs text-red-600 mt-1">{errors.email}</p>}
            </div>
            <div>
              <label htmlFor="customerGender" className="block text-gray-700 mb-1">Giới tính</label>
              <select id="customerGender" value={form.gender} onChange={set('gender')} className="input-field py-2">
                <option value="">Không chọn</option>
                {Object.entries(GENDERS).map(([code, label]) => <option key={code} value={code}>{label}</option>)}
              </select>
            </div>
          </>
        )}
        {errors.form && <p className="text-xs text-red-600">{errors.form}</p>}
      </div>
    </Modal>
  );
};

/** Detail: information, points and the invoices the viewer may see. */
const CustomerDrawer = ({ api, customerId, canLock, onClose, onChanged }) => {
  const [detail, setDetail] = useState(null);
  const [error, setError] = useState(null);
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState(null);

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
      setNotice({ type: 'success', text: next === 'blocked' ? 'Đã khóa khách hàng' : 'Đã mở khóa khách hàng' });
      await load();
      onChanged();
    } catch (err) {
      setNotice({ type: 'error', text: err.message });
    } finally {
      setBusy(false);
    }
  };

  const customer = detail?.customer;
  return (
    <div className="fixed inset-0 z-40 flex justify-end">
      <div className="absolute inset-0 bg-gray-900/40" onClick={onClose} />
      <aside role="dialog" aria-modal="true" aria-label="Chi tiết khách hàng" className="relative w-full max-w-xl h-full bg-white shadow-xl overflow-y-auto">
        <div className="sticky top-0 bg-white border-b border-gray-100 px-6 py-4 flex items-center justify-between">
          <h2 className="text-lg font-bold text-gray-900 truncate">{customer?.fullName || 'Khách hàng'}</h2>
          <button type="button" onClick={onClose} className="p-1.5 rounded-lg text-gray-400 hover:bg-gray-100" aria-label="Đóng"><X className="w-5 h-5" /></button>
        </div>
        <div className="p-6 space-y-5 text-sm">
          {error ? <ErrorState title="Không tải được khách hàng" message={error.message} onRetry={load} /> : !detail ? <Loading text="Đang tải..." /> : (
            <>
              <Notice notice={notice} onClose={() => setNotice(null)} />
              <div className="flex flex-wrap gap-2">
                <button type="button" onClick={() => setEditing(true)} className="px-3 py-2 rounded-xl border border-gray-200 inline-flex items-center gap-1.5 hover:bg-gray-50">
                  <Pencil className="w-4 h-4" /> Sửa tên / SĐT
                </button>
                {canLock && (
                  <button type="button" onClick={toggleLock} disabled={busy}
                    className={`px-3 py-2 rounded-xl inline-flex items-center gap-1.5 disabled:opacity-60 ${customer.status === 'blocked' ? 'bg-emerald-600 text-white' : 'border border-red-200 text-red-600 hover:bg-red-50'}`}>
                    {customer.status === 'blocked' ? <Unlock className="w-4 h-4" /> : <Lock className="w-4 h-4" />}
                    {customer.status === 'blocked' ? 'Mở khóa' : 'Khóa khách hàng'}
                  </button>
                )}
              </div>
              <section className="grid grid-cols-2 gap-4 bg-gray-50 rounded-2xl p-4">
                <div><p className="text-gray-500">Mã khách</p><p className="font-mono font-semibold">{customer.customerCode}</p></div>
                <div><p className="text-gray-500">Số điện thoại</p><p className="font-mono">{customer.phone || '—'}</p></div>
                <div><p className="text-gray-500">Email</p><p className="break-all">{customer.email || '—'}</p></div>
                <div><p className="text-gray-500">Giới tính</p><p>{GENDERS[detail.gender] || '—'}</p></div>
                <div><p className="text-gray-500">Điểm tích lũy</p><p className="font-semibold text-primary-600">{customer.totalPoints}</p></div>
                <div><p className="text-gray-500">Tài khoản</p><p>{customer.hasAccount ? 'Có tài khoản online' : 'Khách tại quầy'}{customer.status === 'blocked' ? ' · đã khóa' : ''}</p></div>
                <div><p className="text-gray-500">Số hóa đơn</p><p className="font-semibold">{detail.invoiceCount}</p></div>
                <div><p className="text-gray-500">Tổng chi tiêu</p><MoneyText value={detail.totalSpent} className="font-semibold" /></div>
              </section>
              <section>
                <h3 className="font-semibold text-gray-900 mb-2">Lịch sử hóa đơn</h3>
                {detail.invoices.length === 0 ? <p className="text-gray-500">Chưa có hóa đơn.</p> : (
                  <ul className="divide-y divide-gray-100 border border-gray-100 rounded-2xl">
                    {detail.invoices.map((invoice) => (
                      <li key={invoice.invoiceId} className="p-3 flex justify-between gap-3">
                        <div>
                          <p className="font-mono font-semibold">{invoice.invoiceCode}</p>
                          <p className="text-xs text-gray-500">{CHANNEL_LABELS[invoice.invoiceChannel]} · {formatDateTime(invoice.createdAt)}</p>
                        </div>
                        <div className="text-right">
                          <MoneyText value={invoice.grandTotal} className="font-semibold" />
                          <p className="text-xs text-gray-500">{INVOICE_STATUS[invoice.invoiceStatus]?.label || invoice.invoiceStatus}</p>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            </>
          )}
        </div>
      </aside>
      <CustomerFormModal open={editing} customer={customer} api={api} onClose={() => setEditing(false)}
        onSaved={() => { setEditing(false); setNotice({ type: 'success', text: 'Đã cập nhật khách hàng' }); load(); onChanged(); }} />
    </div>
  );
};

/** Customers: search by name / phone / code, create a counter customer, edit name and phone; the admin can also lock. */
const CustomerBoard = ({ api, canLock = false }) => {
  const [keywordInput, setKeywordInput] = useState('');
  const [keyword, setKeyword] = useState('');
  const [page, setPage] = useState(0);
  const [list, setList] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [creating, setCreating] = useState(false);
  const [selected, setSelected] = useState(null);
  const [notice, setNotice] = useState(null);
  const requestCounter = useRef(0);

  useEffect(() => {
    if (keywordInput.trim() === keyword) return undefined;
    const timer = setTimeout(() => { setKeyword(keywordInput.trim()); setPage(0); }, 350);
    return () => clearTimeout(timer);
  }, [keywordInput, keyword]);

  const load = useCallback(async ({ silent = false } = {}) => {
    const requestId = ++requestCounter.current;
    if (!silent) setLoading(true);
    setError(null);
    try {
      const result = await api.getCustomers({ keyword, page, size: PAGE_SIZE });
      if (requestId === requestCounter.current) setList(result);
    } catch (err) {
      if (requestId === requestCounter.current) setError(err);
    } finally {
      if (requestId === requestCounter.current) setLoading(false);
    }
  }, [api, keyword, page]);

  useEffect(() => {
    load();
  }, [load]);

  const items = list?.items || [];
  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-gray-900">Khách hàng</h2>
          <p className="text-sm text-gray-500 mt-1">Tìm theo tên, số điện thoại hoặc mã khách. Số điện thoại không được trùng.</p>
        </div>
        <button type="button" onClick={() => setCreating(true)} className="btn-primary px-4 py-2.5 text-sm inline-flex items-center gap-2">
          <UserPlus className="w-4 h-4" /> Thêm khách hàng
        </button>
      </div>
      <Notice notice={notice} onClose={() => setNotice(null)} />
      <div className="bg-white rounded-2xl border border-gray-100 p-4">
        <div className="relative">
          <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input type="search" value={keywordInput} onChange={(event) => setKeywordInput(event.target.value)} placeholder="Tên, SĐT hoặc mã khách"
            aria-label="Tìm khách hàng" className="w-full pl-9 pr-3 py-2 bg-gray-50 border border-gray-100 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary-200" />
        </div>
      </div>
      <div className="bg-white rounded-2xl border border-gray-100 overflow-hidden">
        {loading && !list ? <Loading text="Đang tải khách hàng..." /> : error ? (
          <div className="p-4"><ErrorState title="Không tải được khách hàng" message={error.message} onRetry={() => load()} /></div>
        ) : items.length === 0 ? (
          <p className="text-sm text-gray-500 text-center py-16">Không có khách hàng nào.</p>
        ) : (
          <div className={`overflow-x-auto ${loading ? 'opacity-60' : ''}`}>
            <table className="w-full text-sm min-w-[640px]">
              <thead className="bg-gray-50 text-gray-500 text-left">
                <tr>
                  <th className="px-4 py-3 font-medium">Khách hàng</th>
                  <th className="px-4 py-3 font-medium">Số điện thoại</th>
                  <th className="px-4 py-3 font-medium text-right">Điểm</th>
                  <th className="px-4 py-3 font-medium">Loại</th>
                  <th className="px-4 py-3 font-medium">Trạng thái</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {items.map((customer) => (
                  <tr key={customer.customerId} onClick={() => setSelected(customer.customerId)} className="cursor-pointer hover:bg-gray-50">
                    <td className="px-4 py-3">
                      <p className="font-medium text-gray-900">{customer.fullName}</p>
                      <p className="text-xs font-mono text-gray-500">{customer.customerCode}</p>
                    </td>
                    <td className="px-4 py-3 font-mono">{customer.phone || '—'}</td>
                    <td className="px-4 py-3 text-right">{customer.totalPoints}</td>
                    <td className="px-4 py-3 text-xs text-gray-600">{customer.hasAccount ? 'Online' : 'Tại quầy'}</td>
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
        {list && <AdminPagination page={list.page} pageSize={list.size} totalItems={list.totalItems} totalPages={list.totalPages} onPageChange={setPage} itemLabel="khách hàng" />}
      </div>
      <CustomerFormModal open={creating} api={api} onClose={() => setCreating(false)}
        onSaved={(saved) => { setCreating(false); setNotice({ type: 'success', text: `Đã thêm ${saved.fullName} (${saved.customerCode})` }); load({ silent: true }); }} />
      {selected && <CustomerDrawer key={selected} api={api} customerId={selected} canLock={canLock} onClose={() => setSelected(null)} onChanged={() => load({ silent: true })} />}
    </div>
  );
};

export default CustomerBoard;
