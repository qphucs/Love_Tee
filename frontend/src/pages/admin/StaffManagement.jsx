import { useCallback, useEffect, useState } from 'react';
import {
  Users, UserCheck, UserX, UserPlus, Download, Upload, Plus, Eye, Edit3, Lock, Unlock, KeyRound,
  FileSpreadsheet, Loader2, UserSearch,
} from 'lucide-react';
import staffApi from '../../services/staffApi';
import { ROLE_LABELS } from '../../utils/constants';
import Modal from '../../components/ui/Modal';
import Drawer, { DetailGrid } from '../../components/admin/Drawer';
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
import Highlight from '../../components/shared/Highlight';
import NoResults from '../../components/shared/NoResults';
import { CHECK_FIELDS_MESSAGE } from '../../services/apiClient';
import usePaged from '../../hooks/usePaged';
import { formatDateTime } from '../../utils/formatDate';

const PHONE = /^0\d{9}$/;
const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const EMPTY = { fullName: '', email: '', phone: '', positionName: 'Nhân viên bán hàng', storeId: '', password: '', confirmPassword: '' };
const selectClass = 'bg-white border border-gray-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary-200';
// Spring sort fields of the staff list
const SORT_FIELDS = { code: 'staffCode', name: 'fullName', createdAt: 'createdAt' };

/** URL filters → parameters of GET /admin/staff. */
const toApiQuery = ({ keyword, status, position, storeId, sort, page, size }) => {
  const [field, direction] = (sort || '').split(',');
  return {
    keyword: keyword || undefined,
    status: status === '' || status === undefined ? undefined : status === 'active',
    position: position || undefined,
    storeId: storeId || undefined,
    sort: SORT_FIELDS[field] ? `${SORT_FIELDS[field]},${direction || 'asc'}` : 'staffId,desc',
    page,
    size,
  };
};

/** Add (account role staff, active store, password) or edit (name, phone, position, store; the email is fixed). */
const StaffFormModal = ({ staff, stores, positions, onClose, onSaved }) => {
  const [initial] = useState(() => (staff
    ? { ...EMPTY, fullName: staff.fullName, email: staff.email || '', phone: staff.phone || '', positionName: staff.positionName || '', storeId: staff.storeId ? String(staff.storeId) : '' }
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
  const isAdminProfile = staff?.role === 'admin';

  const save = async () => {
    const found = {};
    if (!form.fullName.trim()) found.fullName = 'Vui lòng nhập họ tên';
    if (!staff && !EMAIL.test(form.email.trim())) found.email = 'Email không đúng định dạng';
    if (form.phone && !PHONE.test(form.phone.trim())) found.phone = 'Số điện thoại gồm 10 chữ số, bắt đầu bằng 0';
    if (!form.storeId && !isAdminProfile) found.storeId = 'Vui lòng chọn cửa hàng đang hoạt động';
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
        storeId: form.storeId ? Number(form.storeId) : null };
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
    <Modal open size="md" onClose={close} closeDisabled={saving} title={staff ? `Sửa nhân viên ${staff.staffCode}` : 'Thêm nhân viên mới'}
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
        <div><span className="block text-gray-700 mb-1">Mã nhân viên</span><p className="font-mono py-2">{staff?.staffCode || 'Tự sinh khi lưu (NV + số)'}</p></div>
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
          <input value={form.positionName} list="staff-positions" maxLength={100} onChange={set('positionName')} className="input-field py-2 mt-1" />
          <datalist id="staff-positions">{positions.map((position) => <option key={position} value={position} />)}</datalist></label>
        <label className="block sm:col-span-2"><span className="text-gray-700">Cửa hàng làm việc {isAdminProfile ? '' : '*'}</span>
          <select value={form.storeId} onChange={set('storeId')} className="input-field py-2 mt-1">
            <option value="">-- Chọn cửa hàng đang hoạt động --</option>
            {stores.filter((store) => store.isActive && !store.isWarehouse).map((store) => <option key={store.storeId} value={store.storeId}>{store.storeName} ({store.storeCode})</option>)}
          </select>
          {errors.storeId && <span className="text-xs text-red-600">{errors.storeId}</span>}</label>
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

/** POS shifts of the staff member, page by page. */
const ShiftList = ({ staffId }) => {
  const { result, error, setPage, setSize } = usePaged((page, size) => staffApi.getShifts(staffId, { page, size }).then((response) => response.data), String(staffId));
  if (error) return <ErrorState title="Không tải được ca bán hàng" message={error.message} />;
  if (!result) return <Loading text="Đang tải ca..." />;
  if (!result.items.length) return <p className="text-gray-500">Chưa có ca bán hàng.</p>;
  return (
    <div className="border border-gray-100 rounded-xl overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full text-sm min-w-[620px]">
          <thead className="bg-gray-50 text-gray-500 text-left">
            <tr><th className="px-3 py-2 font-medium">Ca</th><th className="px-3 py-2 font-medium">Mở / đóng</th><th className="px-3 py-2 font-medium text-right">Hoá đơn</th>
              <th className="px-3 py-2 font-medium text-right">Doanh thu</th><th className="px-3 py-2 font-medium text-right">Tiền mặt dự kiến / thực tế</th></tr>
          </thead>
          <tbody className="divide-y divide-gray-50">
            {result.items.map((shift) => (
              <tr key={shift.shiftId}>
                <td className="px-3 py-2">#{shift.shiftId}<p className="text-xs text-gray-500">{shift.storeName}</p></td>
                <td className="px-3 py-2 text-xs text-gray-600">{formatDateTime(shift.openedAt, { seconds: false })}<br />{shift.closedAt ? formatDateTime(shift.closedAt, { seconds: false }) : <span className="text-emerald-600 font-medium">Đang mở</span>}</td>
                <td className="px-3 py-2 text-right">{shift.invoiceCount}</td>
                <td className="px-3 py-2 text-right"><MoneyText value={shift.revenue} /></td>
                <td className="px-3 py-2 text-right text-xs">
                  {shift.expectedCash == null ? '—' : <><MoneyText value={shift.expectedCash} /> / <MoneyText value={shift.actualCash} /></>}
                  {shift.difference != null && Number(shift.difference) !== 0 && (
                    <p className={Number(shift.difference) < 0 ? 'text-red-600' : 'text-amber-600'}>Lệch <MoneyText value={shift.difference} /></p>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Pagination page={result.page} size={result.size} totalItems={result.totalItems} totalPages={result.totalPages} onPageChange={setPage} onSizeChange={setSize} />
    </div>
  );
};

/** Detail: information, store, POS sales and the recent shifts. */
const StaffDrawer = ({ staffId, onClose, onEdit, onReset }) => {
  const [detail, setDetail] = useState(null);
  const [error, setError] = useState(null);
  useEffect(() => {
    let cancelled = false;
    staffApi.getStaffById(staffId).then((response) => { if (!cancelled) setDetail(response.data); }).catch((err) => { if (!cancelled) setError(err); });
    return () => { cancelled = true; };
  }, [staffId]);
  const staff = detail?.staff;
  return (
    <Drawer open onClose={onClose} title={staff ? `${staff.staffCode} · ${staff.fullName}` : 'Nhân viên'}
      badge={staff && <StatusBadge active={staff.isActive} activeText="Đang làm" inactiveText="Nghỉ việc" />}
      actions={staff && (
        <>
          <button type="button" onClick={() => onEdit(staff)} className="px-3 py-1.5 rounded-lg border border-gray-200 text-sm inline-flex items-center gap-1 hover:bg-gray-50"><Edit3 className="w-4 h-4" /> Sửa</button>
          <button type="button" onClick={() => onReset(staff)} className="px-3 py-1.5 rounded-lg border border-gray-200 text-sm inline-flex items-center gap-1 hover:bg-gray-50"><KeyRound className="w-4 h-4" /> Đặt lại mật khẩu</button>
        </>
      )}>
      {error ? <ErrorState title="Không tải được nhân viên" message={error.message} /> : !detail ? <Loading text="Đang tải..." /> : (
        <div className="space-y-6 text-sm">
          <DetailGrid rows={[
            ['Mã nhân viên', <span key="code" className="font-mono">{staff.staffCode}</span>],
            ['Vai trò', ROLE_LABELS[staff.role] || staff.role],
            ['Email đăng nhập', staff.email],
            ['Số điện thoại', staff.phone],
            ['Chức vụ', staff.positionName],
            ['Cửa hàng', staff.storeName ? `${staff.storeName} (${staff.storeCode})` : '—'],
            ['Tài khoản', staff.accountStatus === 'active' ? 'Đăng nhập được' : 'Đã khoá'],
            ['Ngày tạo', formatDateTime(staff.createdAt, { seconds: false })],
          ]} />
          {detail.openShift && (
            <p className="rounded-xl bg-emerald-50 text-emerald-700 p-3">Đang mở ca #{detail.openShift.shiftId} tại {detail.openShift.storeName} từ {formatDateTime(detail.openShift.openedAt, { seconds: false })}.</p>
          )}
          <section className="grid grid-cols-2 gap-3">
            <div className="rounded-xl bg-gray-50 p-3"><p className="text-gray-500">Doanh số tại quầy (tháng này)</p><MoneyText value={detail.sales.monthRevenue} className="text-lg font-bold text-gray-900" /><p className="text-xs text-gray-500">{detail.sales.monthInvoiceCount} hoá đơn</p></div>
            <div className="rounded-xl bg-gray-50 p-3"><p className="text-gray-500">Doanh số tại quầy (tất cả)</p><MoneyText value={detail.sales.revenue} className="text-lg font-bold text-gray-900" /><p className="text-xs text-gray-500">{detail.sales.invoiceCount} hoá đơn</p></div>
          </section>
          <section>
            <h3 className="font-semibold text-gray-900 mb-2">Các ca gần đây</h3>
            <ShiftList staffId={staffId} />
          </section>
        </div>
      )}
    </Drawer>
  );
};

/**
 * Staff management: KPIs, search (code, name, phone, email), filters, sort, server paging kept in the URL, Excel
 * import / export. Creating a staff member creates their account (role staff) in an active store; "nghỉ việc" locks
 * the account. Codes are generated; the sign-in email never changes; the admin can reset a password.
 */
const StaffManagement = () => {
  const list = useListQuery({
    defaults: { status: '', position: '', storeId: '', sort: '' },
    fetcher: async (query, options) => (await staffApi.getStaffList(toApiQuery(query), options)).data,
  });
  const { params, setParams, setPage, setSize, result, loading, error, keyword, reload: load } = list;
  const toast = useToast();
  const confirm = useConfirm();
  const [statistics, setStatistics] = useState(null);
  const [positions, setPositions] = useState([]);
  const [stores, setStores] = useState([]);
  const [form, setForm] = useState(null); // { staff? }
  const [viewing, setViewing] = useState(null);
  const [resetting, setResetting] = useState(null);
  const [importOpen, setImportOpen] = useState(false);
  const [importFile, setImportFile] = useState(null);
  const [importResult, setImportResult] = useState(null);
  const [importing, setImporting] = useState(false);


  const loadMeta = useCallback(() => {
    staffApi.getStatistics().then((response) => setStatistics(response.data)).catch(() => setStatistics(null));
    staffApi.getPositions().then((response) => setPositions(response.data || [])).catch(() => setPositions([]));
    staffApi.getStores(true).then((response) => setStores(response.data || [])).catch(() => setStores([]));
  }, []);

  useEffect(() => {
    loadMeta();
  }, [loadMeta]);

  const refresh = (message) => {
    toast.success(message);
    load();
    loadMeta();
  };

  const toggleStaff = async (staff) => {
    const ok = await confirm(staff.isActive ? {
      title: `Cho ${staff.staffCode} · ${staff.fullName} nghỉ việc?`,
      message: 'Tài khoản bị khoá, không đăng nhập và không mở ca được. Dữ liệu, hoá đơn và lịch sử vẫn giữ nguyên.',
      details: ['Không thực hiện được nếu nhân viên đang có ca bán hàng mở.'],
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

  const runImport = async () => {
    if (!importFile) return;
    setImporting(true);
    setImportResult(null);
    try {
      const response = await staffApi.importExcel(importFile);
      setImportResult(response.data);
      if (response.data.successCount > 0) refresh(`Đã nhập ${response.data.successCount} nhân viên.`);
    } catch (err) {
      setImportResult({ error: err.message });
    } finally {
      setImporting(false);
    }
  };

  const exportExcel = async () => {
    try {
      const { keyword: exportKeyword, status, position, storeId } = toApiQuery(params);
      await staffApi.exportExcel({ keyword: exportKeyword, status, position, storeId });
      toast.success('Đã xuất danh sách nhân viên ra Excel');
    } catch {
      // apiClient already showed the error
    }
  };

  const kpis = [
    { title: 'Tổng nhân viên', value: statistics?.totalStaff, icon: <Users className="w-6 h-6 text-blue-500" />, bg: 'bg-blue-50' },
    { title: 'Đang làm', value: statistics?.activeStaff, icon: <UserCheck className="w-6 h-6 text-green-500" />, bg: 'bg-green-50' },
    { title: 'Nghỉ việc', value: statistics?.inactiveStaff, icon: <UserX className="w-6 h-6 text-gray-500" />, bg: 'bg-gray-100' },
    { title: 'Mới tháng này', value: statistics?.newThisMonth, icon: <UserPlus className="w-6 h-6 text-pink-500" />, bg: 'bg-pink-50' },
  ];
  const items = result?.items || [];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h2 className="text-xl font-bold text-gray-900">Quản lý Nhân viên</h2>
          <p className="text-sm text-gray-500 mt-1">Mã nhân viên tự sinh; nghỉ việc thì khoá tài khoản (không xoá).</p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button type="button" onClick={() => { setImportFile(null); setImportResult(null); setImportOpen(true); }}
            className="px-4 py-2 bg-white border border-gray-200 text-gray-700 rounded-xl text-sm font-medium flex items-center gap-2 hover:bg-gray-50 shadow-sm">
            <Upload className="w-4 h-4 text-gray-500" /> Nhập Excel
          </button>
          <button type="button" onClick={exportExcel} className="px-4 py-2 bg-white border border-gray-200 text-gray-700 rounded-xl text-sm font-medium flex items-center gap-2 hover:bg-gray-50 shadow-sm">
            <Download className="w-4 h-4 text-gray-500" /> Xuất Excel
          </button>
          <button type="button" onClick={() => setForm({})} className="px-4 py-2 bg-primary-600 text-white rounded-xl text-sm font-semibold flex items-center gap-2 hover:bg-primary-700 shadow-sm">
            <Plus className="w-4 h-4" /> Thêm nhân viên mới
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {kpis.map((kpi) => (
          <div key={kpi.title} className="bg-white rounded-2xl p-5 shadow-sm border border-gray-100 flex items-center justify-between">
            <div><p className="text-sm font-medium text-gray-500 mb-1">{kpi.title}</p><h3 className="text-2xl font-bold text-gray-900">{kpi.value ?? '—'}</h3></div>
            <div className={`w-12 h-12 rounded-xl flex items-center justify-center ${kpi.bg}`}>{kpi.icon}</div>
          </div>
        ))}
      </div>

      <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-4 flex flex-col xl:flex-row gap-3">
        <SearchBox {...list.search} className="flex-1" placeholder="Tìm theo mã, họ tên, SĐT, email, cửa hàng…" ariaLabel="Tìm nhân viên" />
        <div className="flex flex-wrap gap-2">
          <select value={params.status} onChange={(event) => setParams({ status: event.target.value })} className={selectClass} aria-label="Trạng thái">
            <option value="">Mọi trạng thái</option><option value="active">Đang làm</option><option value="inactive">Nghỉ việc</option>
          </select>
          <select value={params.position} onChange={(event) => setParams({ position: event.target.value })} className={selectClass} aria-label="Chức vụ">
            <option value="">Mọi chức vụ</option>{positions.map((position) => <option key={position} value={position}>{position}</option>)}
          </select>
          <select value={params.storeId} onChange={(event) => setParams({ storeId: event.target.value })} className={selectClass} aria-label="Cửa hàng">
            <option value="">Mọi cửa hàng</option>{stores.filter((store) => !store.isWarehouse).map((store) => <option key={store.storeId} value={store.storeId}>{store.storeName}{store.isActive ? '' : ' (ngừng)'}</option>)}
          </select>
        </div>
      </div>

      <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
        {loading && !result ? <Loading text="Đang tải nhân viên..." /> : error ? (
          <div className="p-4"><ErrorState title="Không tải được nhân viên" message={error.message} onRetry={load} /></div>
        ) : items.length === 0 ? (
          <NoResults keyword={keyword} emptyText="Không có nhân viên phù hợp" icon={UserSearch} onClear={list.search.onClear} />
        ) : (
          <div className={`overflow-x-auto ${loading ? 'opacity-60' : ''}`}>
            <table className="w-full text-left text-sm whitespace-nowrap">
              <thead className="bg-gray-50 text-gray-500">
                <tr>
                  <SortHeader field="code" label="Mã" sort={params.sort} onSort={(sort) => setParams({ sort })} />
                  <SortHeader field="name" label="Họ tên" sort={params.sort} onSort={(sort) => setParams({ sort })} />
                  <th className="px-4 py-3 font-medium">Liên hệ</th>
                  <th className="px-4 py-3 font-medium">Chức vụ / vai trò</th>
                  <th className="px-4 py-3 font-medium">Cửa hàng</th>
                  <th className="px-4 py-3 font-medium">Trạng thái</th>
                  <SortHeader field="createdAt" label="Ngày tạo" sort={params.sort} onSort={(sort) => setParams({ sort })} first="desc" />
                  <th className="px-4 py-3 font-medium text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {items.map((staff) => (
                  <tr key={staff.staffId} className={`hover:bg-gray-50 ${staff.isActive ? '' : 'bg-gray-50/60'}`}>
                    <td className="px-4 py-3 font-mono text-xs"><Highlight text={staff.staffCode} keyword={keyword} /></td>
                    <td className="px-4 py-3"><button type="button" onClick={() => setViewing(staff.staffId)} className="font-medium text-gray-900 hover:text-primary-600"><Highlight text={staff.fullName} keyword={keyword} /></button></td>
                    <td className="px-4 py-3 text-xs text-gray-600"><p><Highlight text={staff.email} keyword={keyword} /></p><p className="font-mono">{staff.phone ? <Highlight text={staff.phone} keyword={keyword} /> : '—'}</p></td>
                    <td className="px-4 py-3 text-xs"><p>{staff.positionName || '—'}</p><p className="text-gray-500">{ROLE_LABELS[staff.role] || staff.role}</p></td>
                    <td className="px-4 py-3 text-gray-600">{staff.storeName ? <Highlight text={staff.storeName} keyword={keyword} /> : '—'}</td>
                    <td className="px-4 py-3"><StatusBadge active={staff.isActive} activeText="Đang làm" inactiveText="Nghỉ việc" /></td>
                    <td className="px-4 py-3 text-xs text-gray-500">{formatDateTime(staff.createdAt, { seconds: false })}</td>
                    <td className="px-4 py-3">
                      <div className="flex justify-end gap-1 text-gray-400">
                        <button type="button" onClick={() => setViewing(staff.staffId)} className="p-1.5 hover:text-primary-600" title="Chi tiết" aria-label={`Xem ${staff.fullName}`}><Eye className="w-4 h-4" /></button>
                        <button type="button" onClick={() => setForm({ staff })} className="p-1.5 hover:text-primary-600" title="Sửa" aria-label={`Sửa ${staff.fullName}`}><Edit3 className="w-4 h-4" /></button>
                        <button type="button" onClick={() => setResetting(staff)} className="p-1.5 hover:text-primary-600" title="Đặt lại mật khẩu" aria-label={`Đặt lại mật khẩu ${staff.fullName}`}><KeyRound className="w-4 h-4" /></button>
                        <button type="button" onClick={() => toggleStaff(staff)} className={`p-1.5 ${staff.isActive ? 'hover:text-red-600' : 'hover:text-green-600'}`}
                          title={staff.isActive ? 'Chuyển nghỉ việc' : 'Làm việc lại'} aria-label={staff.isActive ? `Cho ${staff.fullName} nghỉ việc` : `Mở lại ${staff.fullName}`}>
                          {staff.isActive ? <Lock className="w-4 h-4" /> : <Unlock className="w-4 h-4" />}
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
        <StaffFormModal staff={form.staff} stores={stores} positions={positions} onClose={() => setForm(null)}
          onSaved={(message) => { setForm(null); refresh(message); }} />
      )}
      {resetting && <ResetPasswordModal staff={resetting} onClose={() => setResetting(null)} onDone={(message) => { setResetting(null); toast.success(message); }} />}
      {viewing && (
        <StaffDrawer key={viewing} staffId={viewing} onClose={() => setViewing(null)}
          onEdit={(staff) => { setViewing(null); setForm({ staff }); }} onReset={(staff) => setResetting(staff)} />
      )}

      <Modal open={importOpen} size="md" onClose={() => setImportOpen(false)} closeDisabled={importing} title="Nhập nhân viên từ Excel"
        footer={(
          <>
            <button type="button" onClick={() => setImportOpen(false)} disabled={importing} className="px-4 py-2 rounded-xl border border-gray-200 text-sm">Đóng</button>
            <button type="button" onClick={runImport} disabled={importing || !importFile} className="px-4 py-2 rounded-xl bg-primary-600 text-white text-sm font-medium inline-flex items-center gap-2 disabled:opacity-60">
              {importing && <Loader2 className="w-4 h-4 animate-spin" />} Nhập
            </button>
          </>
        )}>
        <div className="space-y-3 text-sm">
          <p className="text-gray-600">File .xlsx theo mẫu: họ tên, email, SĐT, chức vụ, mã cửa hàng (đang hoạt động), mật khẩu. Mã nhân viên tự sinh.</p>
          <button type="button" onClick={() => staffApi.downloadTemplate().catch((err) => setImportResult({ error: err.message }))} className="text-primary-600 inline-flex items-center gap-1 hover:underline">
            <FileSpreadsheet className="w-4 h-4" /> Tải file mẫu (.xlsx)
          </button>
          <input type="file" accept=".xlsx" onChange={(event) => { setImportFile(event.target.files?.[0] || null); setImportResult(null); }} className="block w-full text-sm" />
          {importResult?.error && <p className="text-red-600">{importResult.error}</p>}
          {importResult && !importResult.error && (
            <div className="rounded-xl bg-gray-50 p-3">
              <p>Tổng {importResult.totalRows} dòng: <strong className="text-emerald-600">{importResult.successCount} thành công</strong>, <strong className="text-red-600">{importResult.failureCount} lỗi</strong>.</p>
              {importResult.errors?.length > 0 && (
                <ul className="mt-2 max-h-40 overflow-y-auto text-xs text-red-600 space-y-0.5">
                  {importResult.errors.map((item, index) => <li key={index}>Dòng {item.rowNumber} · {item.field}: {item.reason}</li>)}
                </ul>
              )}
            </div>
          )}
        </div>
      </Modal>
    </div>
  );
};

export default StaffManagement;
