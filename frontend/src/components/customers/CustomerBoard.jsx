import { useCallback, useEffect, useState } from 'react';
import { ChevronRight, Heart, Loader2, Lock, MapPin, Pencil, Ticket, Unlock, UserPlus, UserSearch } from 'lucide-react';
import { CellStack, MobileCard } from '../ui';
import formatCurrency from '../../utils/formatCurrency';
import Modal from '../ui/Modal';
import Drawer, { DetailGrid } from '../admin/Drawer';
import Loading from '../shared/Loading';
import ErrorState from '../shared/ErrorState';
import MoneyText from '../shared/MoneyText';
import Pagination from '../shared/Pagination';
import SortHeader from '../shared/SortHeader';
import useListQuery from '../../hooks/useListQuery';
import useConfirm from '../../hooks/useConfirm';
import useToast from '../../hooks/useToast';
import useWideScreen from '../../hooks/useWideScreen';
import useUnsavedChanges, { isDirty } from '../../hooks/useUnsavedChanges';
import SearchBox from '../shared/SearchBox';
import DateRangeFilter from '../shared/DateRangeFilter';
import { dateRangeParams } from '../../utils/dateRange';
import Highlight from '../shared/Highlight';
import NoResults from '../shared/NoResults';
import { CHECK_FIELDS_MESSAGE } from '../../services/apiClient';
import usePaged from '../../hooks/usePaged';
import { formatDate, formatDateTime } from '../../utils/formatDate';
import { formatNumber } from '../../utils/numberFormat';
import { SOON_DAYS } from '../pos/CoupleInsight';
import { INVOICE_STATUS } from '../../utils/invoiceStatus';
import { CHANNEL_LABELS } from '../invoices/invoiceLabels';
import CustomerWalletSection from '../wallet/CustomerWalletSection';

const PHONE = /^0\d{9}$/;
const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const GENDERS = { male: 'Nam', female: 'Nữ', other: 'Khác' };
const COUPLE_STATUS = { active: 'Đang yêu', pending: 'Đang chờ lời mời' };

/** Hoạt động / Đã khóa: pill with a dot, red when locked. */
const CustomerStatus = ({ status }) => {
  const blocked = status === 'blocked';
  return (
    <span className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold ${blocked ? 'bg-red-50 text-red-600' : 'bg-green-100 text-green-700'}`}>
      <span className={`h-1.5 w-1.5 rounded-full ${blocked ? 'bg-red-500' : 'bg-green-600'}`} aria-hidden="true" />
      {blocked ? 'Đã khóa' : 'Hoạt động'}
    </span>
  );
};

const customerType = (customer) => (customer.adminAccount ? 'Quản trị' : customer.hasAccount ? 'Online' : 'Tại quầy');

/** First letter of the name in a round tile. */
const Avatar = ({ name }) => (
  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-warm-100 text-sm font-semibold text-warm-700" aria-hidden="true">
    {(name || '?').trim().charAt(0).toUpperCase()}
  </span>
);

const StatTile = ({ label, value, tone = '' }) => (
  <div className="rounded-2xl bg-gray-50 px-4 py-3">
    <p className="text-xs text-warm-500">{label}</p>
    <p className={`mt-1 break-words text-base sm:text-lg font-semibold tabular-nums ${tone || 'text-warm-900'}`}>{value}</p>
  </div>
);
const today = () => new Date().toISOString().slice(0, 10);

/**
 * Create a customer without an account, or correct one. Store staff (isAdmin false): name and phone. The admin also
 * email (only customers without an account: the email of an online customer is their sign-in email), gender and
 * date of birth. Phone and email must be unique (checked again by the backend). The code is generated.
 */
export const CustomerFormModal = ({ open, customer, api, onClose, onSaved, initialPhone = '', isAdmin = false }) => {
  const [form, setForm] = useState({ fullName: '', phone: '', email: '', gender: '', dob: '' });
  const [initial, setInitial] = useState(null);
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const full = !customer || isAdmin;
  const toast = useToast();
  const { guardClose, release } = useUnsavedChanges(open && isDirty(form, initial));
  const close = guardClose(onClose);

  useEffect(() => {
    if (!open) return;
    const next = customer
      ? { fullName: customer.fullName, phone: customer.phone || '', email: customer.email || '', gender: customer.gender || '', dob: customer.dob || '' }
      : { fullName: '', phone: initialPhone, email: '', gender: '', dob: '' };
    setForm(next);
    setInitial(next);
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
    if (Object.keys(found).length) {
      toast.error(CHECK_FIELDS_MESSAGE);
      return;
    }
    const payload = { fullName: form.fullName.trim(), phone: form.phone.trim() };
    if (full) Object.assign(payload, { email: form.email.trim() || null, gender: form.gender || null, dob: form.dob || null });
    setSaving(true);
    try {
      const saved = customer ? await api.updateCustomer(customer.customerId, payload) : await api.createCustomer(payload);
      release();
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
    <Modal open={open} size="sm" title={customer ? `Sửa ${customer.customerCode}` : 'Thêm khách hàng'} onClose={close} closeDisabled={saving}
      footer={(
        <>
          <button type="button" onClick={close} disabled={saving} className="px-4 py-2 rounded-xl border border-gray-200 text-sm">Hủy</button>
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
              <p className="text-xs text-gray-500">{CHANNEL_LABELS[invoice.invoiceChannel]} · {formatDateTime(invoice.createdAt, { seconds: false })}</p>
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
const CustomerDrawer = ({ api, customerId, isAdmin, onClose, onChanged, onOpenCustomer, inline = false }) => {
  const [detail, setDetail] = useState(null);
  const [error, setError] = useState(null);
  const [editing, setEditing] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const confirm = useConfirm();
  const toast = useToast();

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
    const current = detail.customer;
    const next = current.status === 'blocked' ? 'active' : 'blocked';
    const ok = await confirm(next === 'blocked' ? {
      title: `Khoá khách hàng ${current.customerCode}?`,
      message: `${current.fullName} sẽ không đăng nhập được. Dữ liệu, điểm và hoá đơn vẫn giữ nguyên.`,
      confirmText: 'Khoá khách hàng',
      tone: 'danger',
      onConfirm: () => api.setStatus(customerId, next),
    } : {
      title: `Mở khoá khách hàng ${current.customerCode}?`,
      message: `${current.fullName} sẽ đăng nhập và mua hàng lại được.`,
      confirmText: 'Mở khoá',
      onConfirm: () => api.setStatus(customerId, next),
    });
    if (!ok) return;
    toast.success(next === 'blocked' ? `Đã khoá khách hàng ${current.customerCode}` : `Đã mở khoá khách hàng ${current.customerCode}`);
    await load();
    onChanged();
  };

  const customer = detail?.customer;
  const blocked = customer?.status === 'blocked';
  return (
    <Drawer open inline={inline} onClose={onClose} title={customer ? `${customer.customerCode} · ${customer.fullName}` : 'Khách hàng'}
      badge={customer && <CustomerStatus status={customer.status} />}
      footer={customer && (
        <>
          <button type="button" onClick={() => setEditing(true)} className="px-4 py-2 rounded-xl bg-warm-100 text-sm font-medium inline-flex items-center gap-1.5 hover:bg-warm-200">
            <Pencil className="w-4 h-4" /> {isAdmin ? 'Sửa thông tin' : 'Sửa tên / SĐT'}
          </button>
          {isAdmin && customer.adminAccount && (
            <span className="px-3 py-1.5 rounded-lg text-xs bg-indigo-50 text-indigo-700" title="Hồ sơ mua hàng của tài khoản quản trị: không khoá ở đây">
              Tài khoản quản trị · không khoá được
            </span>
          )}
          {isAdmin && !customer.adminAccount && (
            <button type="button" onClick={toggleLock}
              className={`px-4 py-2 rounded-xl text-sm font-medium inline-flex items-center gap-1.5 ${blocked ? 'bg-warm-900 text-white hover:bg-black' : 'bg-red-50 text-red-600 hover:bg-red-100'}`}>
              {blocked ? <Unlock className="w-4 h-4" /> : <Lock className="w-4 h-4" />} {blocked ? 'Mở khóa' : 'Khóa'}
            </button>
          )}
        </>
      )}>
      {error ? <ErrorState title="Không tải được khách hàng" message={error.message} onRetry={load} /> : !detail ? <Loading text="Đang tải..." /> : (
        <div className="space-y-6 text-sm">
          <div className="grid grid-cols-3 gap-2">
            <StatTile label="Đơn hàng" value={formatNumber(customer.orderCount ?? 0)} />
            <StatTile label="Chi tiêu" value={formatCurrency(Number(customer.totalSpent) || 0)} />
            <StatTile label="Điểm" value={formatNumber(customer.totalPoints ?? 0)} tone="text-primary-600" />
          </div>
          {!isAdmin && <p className="-mt-4 text-xs text-gray-500">Tổng đơn và chi tiêu tính trên đơn online và hoá đơn tại cửa hàng của bạn.</p>}
          <section>
          <h3 className="font-semibold text-gray-900 mb-2">Thông tin</h3>
          <DetailGrid rows={[
            ['Mã khách', <span key="code" className="font-mono">{customer.customerCode}</span>],
            ['Số điện thoại', <span key="phone" className="font-mono">{customer.phone || '—'}</span>],
            ['Email', customer.email],
            ['Loại khách', customer.adminAccount ? 'Tài khoản quản trị (mua hàng như khách)' : customer.hasAccount ? 'Có tài khoản online' : 'Khách tại quầy'],
            ['Giới tính', GENDERS[customer.gender]],
            ['Ngày sinh', customer.dob ? formatDate(customer.dob) : null],
            ['Ngày tạo', formatDateTime(customer.createdAt, { seconds: false })],
            ['Cập nhật', formatDateTime(customer.updatedAt, { seconds: false })],
          ]} />
          </section>

          <section>
            <h3 className="font-semibold text-gray-900 mb-2 flex items-center gap-2"><Heart className="w-4 h-4" /> Cặp đôi</h3>
            {!detail.couple ? <p className="text-gray-500">Chưa ghép đôi.</p> : (
              <>
                {detail.couple.loveDays != null && (
                  <div className="mb-3 rounded-xl bg-rose-50 border border-rose-100 px-4 py-3">
                    <p className="text-rose-700 font-semibold">❤ Đã yêu {formatNumber(detail.couple.loveDays)} ngày</p>
                    {detail.couple.nextMilestoneName && (
                      <p className={`text-xs mt-1 ${detail.couple.daysToNextMilestone <= SOON_DAYS ? 'text-amber-700 font-semibold' : 'text-gray-600'}`}>
                        {detail.couple.daysToNextMilestone === 0 ? 'Hôm nay' : `Còn ${formatNumber(detail.couple.daysToNextMilestone)} ngày`} đến mốc
                        {' '}{detail.couple.nextMilestoneName} (ngày yêu thứ {formatNumber(detail.couple.nextMilestoneDays)})
                      </p>
                    )}
                  </div>
                )}
                <DetailGrid rows={[
                  ['Tên cặp', detail.couple.coupleName || '—'],
                  ['Trạng thái', COUPLE_STATUS[detail.couple.status] || detail.couple.status],
                  ['Người yêu', detail.couple.partnerId && detail.couple.partnerId !== customerId ? (
                    <button key="partner" type="button" onClick={() => onOpenCustomer?.(detail.couple.partnerId)} className="text-primary-600 hover:underline font-medium">
                      {detail.couple.partnerName}{detail.couple.partnerCode ? ` (${detail.couple.partnerCode})` : ''}
                    </button>
                  ) : `${detail.couple.partnerName || '—'}${detail.couple.partnerCode ? ` (${detail.couple.partnerCode})` : ''}`],
                  ['Điểm chung', detail.couple.sharedPoints],
                  detail.couple.anniversaryDate && ['Ngày kỷ niệm', formatDate(detail.couple.anniversaryDate)],
                  detail.couple.pairedAt && ['Ghép đôi lúc', formatDateTime(detail.couple.pairedAt, { seconds: false })],
                  detail.couple.partnerSizes?.length > 0 && ['Size người yêu hay mua', detail.couple.partnerSizes.map((item) => `${item.size} (${item.quantity})`).join(' · ')],
                ]} />
              </>
            )}
            {detail.usualSizes?.length > 0 && (
              <p className="mt-2 text-xs text-gray-600">Khách hay mua size: <strong>{detail.usualSizes.map((item) => `${item.size} (${item.quantity})`).join(' · ')}</strong></p>
            )}
          </section>

          <section>
            <h3 className="font-semibold text-gray-900 mb-2">Đơn gần đây</h3>
            <CustomerInvoices api={api} customerId={customerId} reloadKey={reloadKey} />
          </section>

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

          {/* Ví LoveTee and bank accounts: admin only, online customers only */}
          {isAdmin && customer.hasAccount && <CustomerWalletSection customer={customer} />}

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


        </div>
      )}
      <CustomerFormModal open={editing} customer={customer} api={api} isAdmin={isAdmin} onClose={() => setEditing(false)}
        onSaved={(saved) => { setEditing(false); toast.success(`Đã lưu khách hàng ${saved?.customerCode || customer?.customerCode || ''}`.trim()); load(); setReloadKey((key) => key + 1); onChanged(); }} />
    </Drawer>
  );
};

/**
 * Customers: search (code, name, phone, email), filters status / type, sort by column, server paging kept in the URL.
 * Staff create counter customers and correct name / phone; the admin also edits email, gender, birthday and locks.
 */
const CustomerBoard = ({ api, isAdmin = false }) => {
  const wide = useWideScreen();
  const customerList = useListQuery({
    defaults: { status: '', type: '', couple: '', sort: '', from: '', to: '' },
    fetcher: ({ from, to, ...query }, options) => api.getCustomers({ ...query, ...dateRangeParams(from, to) }, options),
  });
  const { params, setParams, setPage, setSize, result: list, loading, error, keyword, reload: load } = customerList;
  const toast = useToast();
  const [creating, setCreating] = useState(false);
  const [selected, setSelected] = useState(null);

  const items = list?.items || [];
  const onSort = (sort) => setParams({ sort });
  return (
    <div className="list-page space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-gray-900">Khách hàng</h2>
          <p className="text-sm text-gray-500 mt-1">Mã khách tự sinh, số điện thoại không trùng. {isAdmin ? 'Khách chỉ khoá / mở khoá, không xoá.' : 'Nhân viên sửa được họ tên và số điện thoại.'}</p>
        </div>
        <button type="button" onClick={() => setCreating(true)} className="btn-primary px-4 py-2.5 text-sm inline-flex items-center gap-2">
          <UserPlus className="w-4 h-4" /> Thêm khách hàng
        </button>
      </div>
      <div className="bg-white rounded-2xl border border-gray-100 p-4 flex flex-col md:flex-row md:flex-wrap gap-3">
        <SearchBox {...customerList.search} className="flex-1" placeholder="Tìm theo mã, họ tên, SĐT, email…" ariaLabel="Tìm khách hàng" />
        <select value={params.type} onChange={(event) => setParams({ type: event.target.value })} aria-label="Loại khách" className="px-3 py-2 border border-gray-200 rounded-xl bg-white text-sm">
          <option value="">Tất cả loại khách</option>
          <option value="online">Có tài khoản online</option>
          <option value="counter">Khách tại quầy</option>
        </select>
        <select value={params.status} onChange={(event) => setParams({ status: event.target.value })} aria-label="Trạng thái" className="px-3 py-2 border border-gray-200 rounded-xl bg-white text-sm">
          <option value="">Tất cả trạng thái</option>
          <option value="active">Hoạt động</option>
          <option value="blocked">Đã khóa</option>
        </select>
        <select value={params.couple} onChange={(event) => setParams({ couple: event.target.value })} aria-label="Cặp đôi" className="px-3 py-2 border border-gray-200 rounded-xl bg-white text-sm">
          <option value="">Cặp đôi: Tất cả</option>
          <option value="in_love">Đang yêu</option>
          <option value="single">Độc thân</option>
        </select>
        <DateRangeFilter from={params.from} to={params.to} onChange={setParams} label="Ngày đăng ký" />
      </div>
      <div className={`list-body ${selected && wide ? 'grid grid-rows-[minmax(0,1fr)] grid-cols-[minmax(0,1fr)_minmax(360px,28rem)] items-start gap-5' : ''}`}>
      <div className="list-card self-stretch min-w-0 bg-white rounded-2xl border border-gray-100 overflow-hidden">
        {loading && !list ? <Loading text="Đang tải khách hàng..." /> : error ? (
          <div className="p-4"><ErrorState title="Không tải được khách hàng" message={error.message} onRetry={() => load()} /></div>
        ) : items.length === 0 ? (
          <NoResults keyword={keyword} emptyText="Không có khách hàng nào" icon={UserSearch} onClear={customerList.search.onClear} />
        ) : (
          <div className={`list-fill ${loading ? 'opacity-60' : ''}`}>
            <ul className="md:hidden space-y-2 p-3 bg-warm-50/60">
              {items.map((customer) => (
                <li key={customer.customerId}>
                  <MobileCard active={customer.customerId === selected} onClick={() => setSelected(customer.customerId)}
                    status={<CustomerStatus status={customer.status} />}
                    title={<>{customer.fullName}{customer.partnerName && <Heart className="ml-1 inline h-3.5 w-3.5 fill-primary-500 text-primary-500" aria-label="Có cặp đôi" />}</>}
                    subtitle={[customer.phone, `${customer.orderCount ?? 0} đơn`].filter(Boolean).join(' · ')}
                    amount={formatCurrency(Number(customer.totalSpent) || 0)} />
                </li>
              ))}
            </ul>
            <div className="list-scroll hidden md:block overflow-x-auto">
            <table className="w-full text-sm min-w-[1040px]">
              <thead className="bg-gray-50 text-gray-500 text-left whitespace-nowrap">
                <tr>
                  <th className="px-4 py-3 font-medium">STT</th>
                  <SortHeader field="name" label="Khách hàng" sort={params.sort} onSort={onSort} />
                  <th className="px-4 py-3 font-medium">SĐT</th>
                  <th className="px-4 py-3 font-medium">Email</th>
                  <SortHeader field="orders" label="Số đơn" sort={params.sort} onSort={onSort} first="desc" align="right" />
                  <SortHeader field="spent" label="Chi tiêu" sort={params.sort} onSort={onSort} first="desc" align="right" />
                  <SortHeader field="points" label="Điểm" sort={params.sort} onSort={onSort} first="desc" align="right" />
                  <th className="px-4 py-3 font-medium">Trạng thái</th>
                  <SortHeader field="createdAt" label="Ngày đăng ký" sort={params.sort} onSort={onSort} first="desc" />
                  <th className="px-2 py-3"><span className="sr-only">Mở chi tiết</span></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {items.map((customer, index) => {
                  const open = customer.customerId === selected;
                  return (
                    <tr key={customer.customerId} onClick={() => setSelected(customer.customerId)}
                      className={`cursor-pointer ${open ? 'bg-primary-50' : 'hover:bg-gray-50'}`}>
                      <td className="px-4 py-3 text-gray-500 tabular-nums">{list.page * list.size + index + 1}</td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <Avatar name={customer.fullName} />
                          <CellStack
                            primary={(
                              <span className="font-medium">
                                <Highlight text={customer.fullName} keyword={keyword} />
                                {customer.partnerName && (
                                  <Heart className="ml-1.5 inline h-3.5 w-3.5 align-[-2px] fill-primary-500 text-primary-500"
                                    aria-label={`Đang yêu ${customer.partnerName}`} />
                                )}
                              </span>
                            )}
                            secondary={<><span className="font-mono">{customer.customerCode}</span> · {customerType(customer)}</>} />
                        </div>
                      </td>
                      <td className="px-4 py-3 font-mono whitespace-nowrap">
                        {customer.phone ? <Highlight text={customer.phone} keyword={keyword} /> : <span className="text-warm-400">—</span>}
                      </td>
                      <td className="px-4 py-3 text-gray-600">
                        {customer.email
                          ? <span className="block max-w-[220px] truncate" title={customer.email}><Highlight text={customer.email} keyword={keyword} /></span>
                          : <span className="text-warm-400">—</span>}
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums">{formatNumber(customer.orderCount ?? 0)}</td>
                      <td className="px-4 py-3 text-right"><MoneyText value={customer.totalSpent} className="font-semibold" /></td>
                      <td className="px-4 py-3 text-right tabular-nums font-semibold text-primary-600">{formatNumber(customer.totalPoints ?? 0)}</td>
                      <td className="px-4 py-3"><CustomerStatus status={customer.status} /></td>
                      <td className="px-4 py-3 text-xs text-gray-500 whitespace-nowrap">{formatDateTime(customer.createdAt, { seconds: false })}</td>
                      <td className="px-2 py-3 text-right">
                        <button type="button" aria-label={`Mở chi tiết ${customer.customerCode}`}
                          onClick={(event) => { event.stopPropagation(); setSelected(customer.customerId); }}
                          className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-warm-400 hover:bg-warm-100 hover:text-warm-900">
                          <ChevronRight className="h-4 w-4" aria-hidden="true" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            </div>
          </div>
        )}
        {list && !error && (
          <Pagination page={list.page} size={list.size} totalItems={list.totalItems} totalPages={list.totalPages} onPageChange={setPage} onSizeChange={setSize} />
        )}
      </div>
      {selected && <CustomerDrawer key={selected} api={api} customerId={selected} isAdmin={isAdmin} inline={wide} onClose={() => setSelected(null)} onChanged={load} onOpenCustomer={(id) => setSelected(id)} />}
      </div>
      <CustomerFormModal open={creating} api={api} isAdmin={isAdmin} onClose={() => setCreating(false)}
        onSaved={(saved) => { setCreating(false); toast.success(`Đã thêm khách hàng ${saved.customerCode} · ${saved.fullName}`); load(); }} />
    </div>
  );
};

export default CustomerBoard;
