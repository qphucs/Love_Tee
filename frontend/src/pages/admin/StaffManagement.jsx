import { useEffect, useState } from 'react';
import {
  Plus, Edit3, Eye, Lock, Unlock, KeyRound,
  Loader2, UserSearch,
} from 'lucide-react';
import staffApi from '../../services/staffApi';
import { posApi } from '../../services/storeApi';
import { ROLE_LABELS } from '../../utils/constants';
import Modal from '../../components/ui/Modal';
import { DetailGrid } from '../../components/admin/Drawer';
import StatusBadge from '../../components/admin/StatusBadge';
import Loading from '../../components/shared/Loading';
import ErrorState from '../../components/shared/ErrorState';
import MoneyText from '../../components/shared/MoneyText';
import Pagination from '../../components/shared/Pagination';
import SortHeader from '../../components/shared/SortHeader';
import useListQuery from '../../hooks/useListQuery';
import useConfirm from '../../hooks/useConfirm';
import useToast from '../../hooks/useToast';
import useUnsavedChanges, { isDirty } from '../../hooks/useUnsavedChanges';
import SearchBox from '../../components/shared/SearchBox';
import DateRangeFilter from '../../components/shared/DateRangeFilter';
import { dateRangeParams } from '../../utils/dateRange';
import Highlight from '../../components/shared/Highlight';
import NoResults from '../../components/shared/NoResults';
import { CHECK_FIELDS_MESSAGE } from '../../services/apiClient';
import { formatCurrency } from '../../utils/formatCurrency';
import { formatDateTime } from '../../utils/formatDate';

const PHONE = /^0\d{9}$/;
const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const EMPTY = { fullName: '', email: '', phone: '', positionName: 'Nhân viên', hourlyWage: '', password: '', confirmPassword: '' };
const POSITION_OPTIONS = ['Nhân viên', 'Quản lý'];
/** Old free-text titles (or an admin profile) fall back to one of the two allowed positions. */
const normalizePosition = (value) => (value === 'Quản lý' || value === 'Quản trị viên' ? 'Quản lý' : 'Nhân viên');
// Spring sort fields of the staff list
const SORT_FIELDS = { code: 'staffCode', name: 'fullName', createdAt: 'createdAt' };

/** URL filters → parameters of GET /admin/staff. */
const toApiQuery = ({ keyword, status, from, to, sort, page, size }) => {
  const [field, direction] = (sort || '').split(',');
  return {
    keyword: keyword || undefined,
    status: status === '' || status === undefined ? undefined : status === 'active',
    ...dateRangeParams(from, to), // fromDate / toDate: ngày tạo hồ sơ
    sort: SORT_FIELDS[field] ? `${SORT_FIELDS[field]},${direction || 'asc'}` : 'staffId,desc',
    page,
    size,
  };
};

/** Add (account role staff, password) or edit (name, phone, position; the email is fixed). */
const StaffFormModal = ({ staff, onClose, onSaved }) => {
  const [initial] = useState(() => (staff
    ? { ...EMPTY, fullName: staff.fullName, email: staff.email || '', phone: staff.phone || '', positionName: normalizePosition(staff.positionName),
      hourlyWage: staff.hourlyWage == null ? '' : String(Math.round(Number(staff.hourlyWage))) }
    : EMPTY));
  const [form, setForm] = useState(initial);
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const toast = useToast();
  const { guardClose, release } = useUnsavedChanges(isDirty(form, initial));
  const close = guardClose(onClose);
  const set = (field) => (event) => {
    setForm((current) => ({ ...current, [field]: event.target.value }));
    setErrors((current) => ({ ...current, [field]: undefined, form: undefined }));
  };

  const save = async () => {
    const found = {};
    if (!form.fullName.trim()) found.fullName = 'Vui lòng nhập họ tên';
    if (!staff && !EMAIL.test(form.email.trim())) found.email = 'Email không đúng định dạng';
    if (form.phone && !PHONE.test(form.phone.trim())) found.phone = 'Số điện thoại gồm 10 chữ số, bắt đầu bằng 0';
    if (form.hourlyWage !== '' && !(Number(form.hourlyWage) >= 0 && Number(form.hourlyWage) <= 10_000_000)) found.hourlyWage = 'Lương / giờ từ 0 đến 10.000.000đ';
    if (!staff) {
      if (form.password.length < 6) found.password = 'Mật khẩu tối thiểu 6 ký tự';
      if (form.password !== form.confirmPassword) found.confirmPassword = 'Mật khẩu xác nhận không khớp';
    }
    setErrors(found);
    if (Object.keys(found).length) {
      toast.error(CHECK_FIELDS_MESSAGE);
      return;
    }
    setSaving(true);
    try {
      const payload = { fullName: form.fullName.trim(), phone: form.phone.trim() || null, positionName: form.positionName.trim() || null,
        hourlyWage: form.hourlyWage === '' ? null : Number(form.hourlyWage) };
      const response = staff
        ? await staffApi.updateStaff(staff.staffId, payload)
        : await staffApi.createStaff({ ...payload, email: form.email.trim().toLowerCase(), password: form.password, confirmPassword: form.confirmPassword });
      release();
      onSaved(response.message || `Đã lưu nhân viên ${response.data?.staffCode || ''}`.trim(), response.data);
    } catch (err) {
      setErrors({ form: err.message });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal open size="sm" onClose={close} closeDisabled={saving} title={staff ? `Sửa nhân viên ${staff.staffCode}` : 'Thêm nhân viên mới'}
      footer={(
        <>
          <button type="button" onClick={close} disabled={saving} className="px-4 py-2 rounded-xl border border-gray-200 text-sm">Hủy</button>
          <button type="button" onClick={save} disabled={saving} className="px-4 py-2 rounded-xl bg-primary-600 text-white text-sm font-medium inline-flex items-center gap-2 disabled:opacity-60">
            {saving && <Loader2 className="w-4 h-4 animate-spin" />} Lưu
          </button>
        </>
      )}>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
        {errors.form && <p className="sm:col-span-2 text-red-600 bg-red-50 rounded-lg p-2">{errors.form}</p>}
        <div><span className="block text-gray-700 mb-1">Vai trò</span><p className="py-2">{staff ? ROLE_LABELS[staff.role] || staff.role : ROLE_LABELS.staff}</p></div>
        <label className="block"><span className="text-gray-700">Họ và tên *</span>
          <input value={form.fullName} maxLength={100} onChange={set('fullName')} className="input-field py-2 mt-1" />
          {errors.fullName && <span className="text-xs text-red-600">{errors.fullName}</span>}</label>
        <label className="block"><span className="text-gray-700">Email đăng nhập *</span>
          <input type="email" value={form.email} maxLength={255} onChange={set('email')} disabled={Boolean(staff)} className="input-field py-2 mt-1 disabled:bg-gray-50 disabled:text-gray-500" />
          {staff && <span className="text-xs text-gray-500">Không sửa được sau khi tạo.</span>}
          {errors.email && <span className="text-xs text-red-600">{errors.email}</span>}</label>
        <label className="block"><span className="text-gray-700">Số điện thoại</span>
          <input value={form.phone} inputMode="tel" maxLength={10} onChange={(event) => set('phone')({ target: { value: event.target.value.replace(/\D/g, '') } })} className="input-field py-2 mt-1 font-mono" />
          {errors.phone && <span className="text-xs text-red-600">{errors.phone}</span>}</label>
        <label className="block"><span className="text-gray-700">Chức vụ</span>
          <select value={form.positionName} onChange={set('positionName')} className="input-field py-2 mt-1">
            {POSITION_OPTIONS.map((position) => <option key={position} value={position}>{position}</option>)}
          </select></label>
        <label className="block"><span className="text-gray-700">Lương theo giờ (đ)</span>
          <input value={form.hourlyWage} inputMode="numeric" maxLength={8} placeholder="VD 25000"
            onChange={(event) => set('hourlyWage')({ target: { value: event.target.value.replace(/\D/g, '') } })} className="input-field py-2 mt-1" />
          <span className="text-xs text-gray-500">Dùng cho Bảng công. Để trống nếu chưa thoả thuận.</span>
          {errors.hourlyWage && <span className="block text-xs text-red-600">{errors.hourlyWage}</span>}</label>
        {!staff && (
          <>
            <label className="block"><span className="text-gray-700">Mật khẩu *</span>
              <input type="password" autoComplete="new-password" value={form.password} onChange={set('password')} className="input-field py-2 mt-1" />
              {errors.password && <span className="text-xs text-red-600">{errors.password}</span>}</label>
            <label className="block"><span className="text-gray-700">Nhập lại mật khẩu *</span>
              <input type="password" autoComplete="new-password" value={form.confirmPassword} onChange={set('confirmPassword')} className="input-field py-2 mt-1" />
              {errors.confirmPassword && <span className="text-xs text-red-600">{errors.confirmPassword}</span>}</label>
            <p className="sm:col-span-2 text-xs text-gray-500">Tạo nhân viên sẽ tạo tài khoản vai trò nhân viên bán hàng (staff) với email và mật khẩu này.</p>
          </>
        )}
      </div>
    </Modal>
  );
};

/** The admin types the new password twice. */
const ResetPasswordModal = ({ staff, onClose, onDone }) => {
  const [form, setForm] = useState({ newPassword: '', confirmPassword: '' });
  const [error, setError] = useState('');
  const confirm = useConfirm();
  const { guardClose, release } = useUnsavedChanges(Boolean(form.newPassword || form.confirmPassword));
  const close = guardClose(onClose);
  const saving = false;
  const save = async () => {
    if (form.newPassword.length < 6) { setError('Mật khẩu tối thiểu 6 ký tự'); return; }
    if (form.newPassword !== form.confirmPassword) { setError('Mật khẩu xác nhận không khớp'); return; }
    const ok = await confirm({
      title: `Đặt lại mật khẩu ${staff.staffCode}?`,
      message: `${staff.fullName} (${staff.email}) sẽ phải đăng nhập bằng mật khẩu mới; mật khẩu cũ không dùng được nữa.`,
      confirmText: 'Đặt lại mật khẩu',
      tone: 'warning',
      onConfirm: () => staffApi.resetPassword(staff.staffId, form),
    });
    if (!ok) return;
    release();
    onDone(`Đã đặt lại mật khẩu cho ${staff.staffCode} · ${staff.fullName}`);
  };
  return (
    <Modal open size="sm" onClose={close} closeDisabled={saving} title={`Đặt lại mật khẩu ${staff.staffCode}`}
      footer={(
        <>
          <button type="button" onClick={close} disabled={saving} className="px-4 py-2 rounded-xl border border-gray-200 text-sm">Hủy</button>
          <button type="button" onClick={save} disabled={saving} className="px-4 py-2 rounded-xl bg-primary-600 text-white text-sm font-medium inline-flex items-center gap-2 disabled:opacity-60">
            {saving && <Loader2 className="w-4 h-4 animate-spin" />} Đặt lại
          </button>
        </>
      )}>
      <div className="space-y-3 text-sm">
        <p className="text-gray-600">{staff.fullName} · {staff.email}. Báo mật khẩu mới trực tiếp cho nhân viên.</p>
        <input type="password" autoComplete="new-password" placeholder="Mật khẩu mới (≥ 6 ký tự)" value={form.newPassword}
          onChange={(event) => { setForm((current) => ({ ...current, newPassword: event.target.value })); setError(''); }} className="input-field py-2" />
        <input type="password" autoComplete="new-password" placeholder="Nhập lại mật khẩu mới" value={form.confirmPassword}
          onChange={(event) => { setForm((current) => ({ ...current, confirmPassword: event.target.value })); setError(''); }} className="input-field py-2" />
        {error && <p className="text-xs text-red-600">{error}</p>}
      </div>
    </Modal>
  );
};

/** Minutes worked in a shift: closed → opened..closed, open → opened..now. */
const shiftMinutes = (shift) => {
  const start = new Date(shift.openedAt).getTime();
  const end = shift.open || !shift.closedAt ? Date.now() : new Date(shift.closedAt).getTime();
  return Math.max(0, Math.round((end - start) / 60000));
};

/** 1250 → "20 giờ 50 phút"; 1500 → "1 ngày 1 giờ". */
const formatDuration = (minutes) => {
  if (!minutes) return '0 phút';
  const days = Math.floor(minutes / 1440);
  const hours = Math.floor((minutes % 1440) / 60);
  const mins = minutes % 60;
  return [days && `${days} ngày`, hours && `${hours} giờ`, mins && `${mins} phút`].filter(Boolean).join(' ') || '0 phút';
};

/** Detail window: information, POS sales and work shifts. */
const StaffDetailModal = ({ staffId, onClose, onEdit, onReset, onToggle }) => {
  const [detail, setDetail] = useState(null);
  const [error, setError] = useState(null);
  const [shifts, setShifts] = useState(null);
  const [shiftsError, setShiftsError] = useState(null);
  useEffect(() => {
    let cancelled = false;
    staffApi.getStaffById(staffId).then((response) => { if (!cancelled) setDetail(response.data); }).catch((err) => { if (!cancelled) setError(err); });
    return () => { cancelled = true; };
  }, [staffId]);
  // Every shift of the staff member (100 per page, the API maximum) so the total working time is complete.
  useEffect(() => {
    let cancelled = false;
    const loadShifts = async () => {
      try {
        const first = await posApi.getShifts({ staffId, page: 0, size: 100 });
        const morePages = Math.min(Math.max((first.totalPages || 1) - 1, 0), 19);
        const rest = await Promise.all(Array.from({ length: morePages }, (_, index) => posApi.getShifts({ staffId, page: index + 1, size: 100 })));
        if (cancelled) return;
        setShifts([...(first.items || []), ...rest.flatMap((pageResult) => pageResult.items || [])]);
      } catch (err) {
        if (!cancelled) setShiftsError(err);
      }
    };
    loadShifts();
    return () => { cancelled = true; };
  }, [staffId]);
  const staff = detail?.staff;
  return (
    <Modal open size="lg" onClose={onClose} title={staff ? `${staff.staffCode} · ${staff.fullName}` : 'Chi tiết nhân viên'}
      footer={staff && (
        <>
          <button type="button" onClick={() => onEdit(staff)} className="px-4 py-2 rounded-xl bg-primary-600 text-white text-sm font-semibold hover:bg-primary-700 inline-flex items-center gap-1.5"><Edit3 className="w-4 h-4" /> Sửa</button>
          <button type="button" onClick={() => onReset(staff)} className="px-4 py-2 rounded-xl border border-gray-200 text-sm font-semibold text-gray-700 hover:bg-gray-50 inline-flex items-center gap-1.5"><KeyRound className="w-4 h-4" /> Đặt lại mật khẩu</button>
          <button type="button" onClick={() => onToggle(staff)}
            className={`px-4 py-2 rounded-xl border text-sm font-semibold inline-flex items-center gap-1.5 ${staff.isActive
              ? 'border-red-200 text-red-600 hover:bg-red-50' : 'border-green-200 text-green-700 hover:bg-green-50'}`}>
            {staff.isActive ? <Lock className="w-4 h-4" /> : <Unlock className="w-4 h-4" />} {staff.isActive ? 'Chuyển nghỉ việc' : 'Làm việc lại'}
          </button>
        </>
      )}>
      <div className="space-y-6">
        {staff && <div><StatusBadge active={staff.isActive} activeText="Đang làm" inactiveText="Nghỉ việc" /></div>}
        {error ? <ErrorState title="Không tải được nhân viên" message={error.message} /> : !detail ? <Loading text="Đang tải..." /> : (
          <div className="space-y-6 text-sm">
            <DetailGrid rows={[
              ['Mã NV', <span key="code" className="font-mono">{staff.staffCode}</span>],
              ['Vai trò', ROLE_LABELS[staff.role] || staff.role],
              ['Email', staff.email],
              ['SĐT', staff.phone || '—'],
              ['Chức vụ', normalizePosition(staff.positionName)],
              ['Lương / giờ', staff.hourlyWage == null ? 'Chưa đặt' : formatCurrency(staff.hourlyWage)],
              ['Tài khoản', staff.accountStatus === 'active' ? 'Đăng nhập được' : 'Đã khoá'],
              ['Ngày tạo', formatDateTime(staff.createdAt, { seconds: false })],
            ]} oneLine />
            <section className="grid grid-cols-2 gap-3">
              <div className="rounded-xl bg-gray-50 p-3"><p className="text-gray-500">Doanh số tại quầy (tháng này)</p><MoneyText value={detail.sales.monthRevenue} className="text-lg font-bold text-gray-900" /><p className="text-xs text-gray-500">{detail.sales.monthInvoiceCount} hoá đơn</p></div>
              <div className="rounded-xl bg-gray-50 p-3"><p className="text-gray-500">Doanh số tại quầy (tất cả)</p><MoneyText value={detail.sales.revenue} className="text-lg font-bold text-gray-900" /><p className="text-xs text-gray-500">{detail.sales.invoiceCount} hoá đơn</p></div>
            </section>

            <section>
              <h3 className="font-semibold text-gray-900 mb-2">Ca làm việc</h3>
              {shiftsError ? <p className="text-red-600">Không tải được ca làm việc: {shiftsError.message}</p>
                : !shifts ? <p className="text-gray-500">Đang tải ca làm việc...</p> : (
                  <>
                    <div className="mb-3 rounded-xl bg-gray-50 p-3">
                      <p className="text-gray-500">Tổng thời gian làm việc</p>
                      <p className="text-lg font-bold text-gray-900">{formatDuration(shifts.reduce((total, shift) => total + shiftMinutes(shift), 0))}</p>
                      <p className="text-xs text-gray-500">{shifts.length} ca{shifts.some((shift) => shift.open) ? ' · đang có ca mở' : ''}</p>
                    </div>
                    {shifts.length === 0 ? <p className="text-gray-500">Chưa có ca làm việc.</p> : (
                      <div className="max-h-72 overflow-y-auto rounded-xl border border-gray-100">
                        <table className="w-full text-xs whitespace-nowrap">
                          <thead className="bg-gray-50 text-gray-500 text-left sticky top-0">
                            <tr>
                              <th className="px-3 py-2 font-medium">Ca</th>
                              <th className="px-3 py-2 font-medium">Thời gian</th>
                              <th className="px-3 py-2 font-medium text-right">Thời lượng</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-gray-100">
                            {shifts.map((shift) => (
                              <tr key={shift.shiftId}>
                                <td className="px-3 py-2 font-mono text-gray-600">#{shift.shiftId}</td>
                                <td className="px-3 py-2">
                                  {formatDateTime(shift.openedAt, { seconds: false })}
                                  <span className="block text-gray-500">
                                    {shift.open ? <span className="font-semibold text-emerald-600">Đang mở</span> : `→ ${formatDateTime(shift.closedAt, { seconds: false })}`}
                                  </span>
                                </td>
                                <td className="px-3 py-2 text-right tabular-nums">{formatDuration(shiftMinutes(shift))}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </>
                )}
            </section>
          </div>
        )}
      </div>
    </Modal>
  );
};

/**
 * Staff management: KPIs, search (code, name, phone, email), filters, sort, server paging kept in the URL.
 * Creating a staff member creates their account (role staff); "nghỉ việc" locks
 * the account. Codes are generated; the sign-in email never changes; the admin can reset a password.
 */
const StaffManagement = () => {
  const list = useListQuery({
    defaults: { status: '', sort: '', from: '', to: '' },
    fetcher: async (query, options) => (await staffApi.getStaffList(toApiQuery(query), options)).data,
  });
  const { params, setParams, setPage, setSize, result, loading, error, keyword, reload: load } = list;
  const toast = useToast();
  const confirm = useConfirm();
  const [form, setForm] = useState(null); // { staff? }
  const [viewing, setViewing] = useState(null);
  const [detailVersion, setDetailVersion] = useState(0); // bumped after a change made from the detail, so it loads again
  const [resetting, setResetting] = useState(null);

  const refresh = (message) => {
    toast.success(message);
    load();
  };

  const toggleStaff = async (staff) => {
    const ok = await confirm(staff.isActive ? {
      title: `Cho ${staff.staffCode} · ${staff.fullName} nghỉ việc?`,
      message: 'Tài khoản bị khoá, không đăng nhập và không bán tại quầy được. Dữ liệu, hoá đơn và lịch sử vẫn giữ nguyên.',
      confirmText: 'Cho nghỉ việc',
      tone: 'danger',
      onConfirm: () => staffApi.updateStaffStatus(staff.staffId, false),
    } : {
      title: `${staff.staffCode} · ${staff.fullName} làm việc lại?`,
      message: 'Tài khoản được mở lại. Cửa hàng của nhân viên phải đang hoạt động.',
      confirmText: 'Làm việc lại',
      onConfirm: () => staffApi.updateStaffStatus(staff.staffId, true),
    });
    if (!ok) return;
    refresh(staff.isActive ? `${staff.staffCode} đã nghỉ việc, tài khoản bị khoá` : `${staff.staffCode} làm việc lại, tài khoản đã mở`);
  };

  const items = result?.items || [];

  return (
    <div className="list-page space-y-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h2 className="text-2xl font-bold text-gray-900">Quản lý Nhân viên</h2>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button type="button" onClick={() => setForm({})} className="px-4 py-2 bg-primary-600 text-white rounded-xl text-sm font-semibold flex items-center gap-2 hover:bg-primary-700 shadow-sm">
            <Plus className="w-4 h-4" /> Thêm nhân viên mới
          </button>
        </div>
      </div>

      <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-4 flex flex-col xl:flex-row gap-3">
        <SearchBox {...list.search} className="w-full xl:w-72" placeholder="Tìm theo mã, họ tên, SĐT, email…" ariaLabel="Tìm nhân viên" />
        <div className="flex flex-wrap gap-2">
          <div className="inline-flex rounded-xl border border-gray-200 bg-white p-0.5" role="group" aria-label="Trạng thái">
            {[{ value: '', label: 'Tất cả' }, { value: 'active', label: 'Đang làm' }, { value: 'inactive', label: 'Nghỉ việc' }].map((option) => {
              const active = params.status === option.value;
              return (
                <button key={option.value || 'all'} type="button" aria-pressed={active} onClick={() => setParams({ status: option.value })}
                  className={`px-3 py-1.5 rounded-[10px] text-sm font-medium whitespace-nowrap ${active ? 'bg-primary-600 text-white' : 'text-gray-600 hover:bg-gray-50'}`}>
                  {option.label}
                </button>
              );
            })}
          </div>
          <DateRangeFilter from={params.from} to={params.to} onChange={setParams} label="Ngày tạo" />
        </div>
      </div>

      <div className="list-card bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
        {loading && !result ? <Loading text="Đang tải nhân viên..." /> : error ? (
          <div className="p-4"><ErrorState title="Không tải được nhân viên" message={error.message} onRetry={load} /></div>
        ) : items.length === 0 ? (
          <NoResults keyword={keyword} emptyText="Không có nhân viên phù hợp" icon={UserSearch} onClear={list.search.onClear} />
        ) : (
          <div className={`list-scroll overflow-x-auto ${loading ? 'opacity-60' : ''}`}>
            <table className="w-full text-left text-sm whitespace-nowrap">
              <thead className="bg-gray-50 text-gray-500">
                <tr>
                  <th className="px-4 py-3 font-medium w-16">STT</th>
                  <SortHeader field="name" label="Họ tên" sort={params.sort} onSort={(sort) => setParams({ sort })} />
                  <th className="px-4 py-3 font-medium">SĐT</th>
                  <th className="px-4 py-3 font-medium">Email</th>
                  <th className="px-4 py-3 font-medium">Chức vụ</th>
                  <th className="px-4 py-3 font-medium">Trạng thái</th>
                  <SortHeader field="createdAt" label="Ngày tạo" sort={params.sort} onSort={(sort) => setParams({ sort })} first="desc" />
                  <th className="px-4 py-3 font-medium text-right">Chức năng</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {items.map((staff, index) => (
                  <tr key={staff.staffId} className={`hover:bg-gray-50 ${staff.isActive ? '' : 'bg-gray-50/60'}`}>
                    <td className="px-4 py-3 text-gray-500 tabular-nums">{result.page * result.size + index + 1}</td>
                    <td className="px-4 py-3 font-medium text-gray-900"><Highlight text={staff.fullName} keyword={keyword} /></td>
                    <td className="px-4 py-3 text-xs text-gray-600 font-mono">{staff.phone ? <Highlight text={staff.phone} keyword={keyword} /> : '—'}</td>
                    <td className="px-4 py-3 text-xs text-gray-600"><Highlight text={staff.email} keyword={keyword} /></td>
                    <td className="px-4 py-3 text-xs">{staff.positionName || '—'}</td>
                    <td className="px-4 py-3"><StatusBadge active={staff.isActive} activeText="Đang làm" inactiveText="Nghỉ việc" /></td>
                    <td className="px-4 py-3 text-xs text-gray-500">{formatDateTime(staff.createdAt, { seconds: false })}</td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-end">
                        <button type="button" onClick={() => setViewing(staff.staffId)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-gray-200 text-xs font-medium text-gray-700 hover:border-primary-300 hover:text-primary-600">
                          <Eye className="w-3.5 h-3.5" /> Chi tiết
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {result && !error && <Pagination page={result.page} size={result.size} totalItems={result.totalItems} totalPages={result.totalPages} onPageChange={setPage} onSizeChange={setSize} />}
      </div>

      {form && (
        <StaffFormModal staff={form.staff} onClose={() => setForm(null)}
          onSaved={(message) => { setForm(null); refresh(message); }} />
      )}
      {resetting && <ResetPasswordModal staff={resetting} onClose={() => setResetting(null)} onDone={(message) => { setResetting(null); toast.success(message); }} />}
      {viewing && (
        <StaffDetailModal key={`${viewing}-${detailVersion}`} staffId={viewing} onClose={() => setViewing(null)}
          onEdit={(staff) => { setViewing(null); setForm({ staff }); }}
          onReset={(staff) => { setViewing(null); setResetting(staff); }}
          onToggle={async (staff) => { await toggleStaff(staff); setDetailVersion((version) => version + 1); }} />
      )}
    </div>
  );
};

export default StaffManagement;
