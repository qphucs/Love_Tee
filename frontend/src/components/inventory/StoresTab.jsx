import { useCallback, useEffect, useState } from 'react';
import { Edit, Loader2, Plus, Power, Search, Warehouse, Store as StoreIcon } from 'lucide-react';
import Modal from '../ui/Modal';
import Notice from '../admin/Notice';
import StatusBadge from '../admin/StatusBadge';
import ConfirmDialog from '../admin/ConfirmDialog';
import Loading from '../shared/Loading';
import ErrorState from '../shared/ErrorState';
import Pagination from '../shared/Pagination';
import SortHeader from '../shared/SortHeader';
import { adminStoreApi } from '../../services/adminApi';
import useListParams, { useDebouncedSearch } from '../../hooks/useListParams';
import { formatDateTime } from '../../utils/formatDate';

const EMPTY = { storeName: '', phone: '', address: '', isWarehouse: false };

/**
 * "Cửa hàng & kho" (admin): add, edit, turn on / off. The code is generated (CH + number). Exactly one active
 * warehouse (the stock of the online shop); a store with active staff or an open shift cannot be turned off.
 */
const StoresTab = ({ onStoresChanged }) => {
  const { params, page, size, setParams, setPage, setSize } = useListParams({ keyword: '', status: '', type: '', sort: '' }, { prefix: 'st' });
  const applyKeyword = useCallback((keyword) => setParams({ keyword }), [setParams]);
  const [keywordInput, setKeywordInput] = useDebouncedSearch(params.keyword, applyKeyword);
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState(null);
  const [editing, setEditing] = useState(null); // { store?, form }
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);
  const [toggle, setToggle] = useState(null);
  const [toggling, setToggling] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setResult(await adminStoreApi.search({ ...params, page, size }));
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, [params, page, size]);

  useEffect(() => {
    load();
  }, [load]);

  const openForm = (store) => {
    setFormError('');
    setEditing(store ? { store, form: { storeName: store.storeName, phone: store.phone || '', address: store.address, isWarehouse: store.isWarehouse } }
      : { form: { ...EMPTY } });
  };

  const save = async (event) => {
    event.preventDefault();
    const { form, store } = editing;
    if (!form.storeName.trim()) { setFormError('Vui lòng nhập tên cửa hàng/kho'); return; }
    if (!form.address.trim()) { setFormError('Vui lòng nhập địa chỉ'); return; }
    if (form.phone && !/^0\d{9,10}$/.test(form.phone.trim())) { setFormError('Số điện thoại gồm 10–11 chữ số và bắt đầu bằng 0'); return; }
    setSaving(true);
    try {
      const payload = { storeName: form.storeName.trim(), phone: form.phone.trim() || null, address: form.address.trim(), isWarehouse: form.isWarehouse };
      const saved = store ? await adminStoreApi.update(store.storeId, payload) : await adminStoreApi.create(payload);
      setEditing(null);
      setNotice({ type: 'success', text: store ? `Đã cập nhật ${saved.storeName}.` : `Đã thêm ${saved.storeName} (${saved.storeCode}).` });
      load();
      onStoresChanged?.();
    } catch (err) {
      setFormError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const confirmToggle = async () => {
    setToggling(true);
    try {
      const saved = await adminStoreApi.setStatus(toggle.storeId, !toggle.isActive);
      setNotice({ type: 'success', text: `${saved.isActive ? 'Đã bật' : 'Đã tắt'} ${saved.storeName}.` });
      load();
      onStoresChanged?.();
    } catch (err) {
      setNotice({ type: 'error', text: err.message });
    } finally {
      setToggling(false);
      setToggle(null);
    }
  };

  const toggleBlocked = (() => {
    if (!toggle?.isActive) return null;
    if (toggle.isWarehouse) return 'Đây là kho tổng đang hoạt động duy nhất (đơn online lấy hàng từ kho này) nên không tắt được.';
    const reasons = [];
    if (toggle.activeStaff > 0) reasons.push(`${toggle.activeStaff} nhân viên đang làm việc`);
    if (toggle.openShifts > 0) reasons.push(`${toggle.openShifts} ca bán hàng đang mở`);
    return reasons.length ? `Chưa tắt được: còn ${reasons.join(' và ')}. Hãy chuyển nhân viên / đóng ca trước.` : null;
  })();
  const items = result?.items || [];
  const onSort = (sort) => setParams({ sort });
  const updateForm = (name, value) => { setEditing((current) => ({ ...current, form: { ...current.form, [name]: value } })); setFormError(''); };

  return (
    <div className="space-y-4">
      <Notice notice={notice} onClose={() => setNotice(null)} />
      <div className="bg-white rounded-2xl border border-gray-100 p-4 flex flex-col lg:flex-row gap-3 lg:items-center">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input type="search" value={keywordInput} onChange={(event) => setKeywordInput(event.target.value)} placeholder="Mã, tên, địa chỉ, SĐT"
            aria-label="Tìm cửa hàng" className="w-full pl-9 pr-3 py-2 bg-gray-50 border border-gray-100 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary-200" />
        </div>
        <select value={params.type} onChange={(event) => setParams({ type: event.target.value })} aria-label="Loại" className="px-3 py-2 border border-gray-200 rounded-xl bg-white text-sm">
          <option value="">Cửa hàng và kho</option>
          <option value="store">Cửa hàng</option>
          <option value="warehouse">Kho tổng</option>
        </select>
        <select value={params.status} onChange={(event) => setParams({ status: event.target.value })} aria-label="Trạng thái" className="px-3 py-2 border border-gray-200 rounded-xl bg-white text-sm">
          <option value="">Mọi trạng thái</option>
          <option value="active">Đang hoạt động</option>
          <option value="inactive">Ngừng</option>
        </select>
        <button type="button" onClick={() => openForm(null)} className="px-4 py-2 rounded-xl bg-primary-600 text-white text-sm font-medium inline-flex items-center gap-2 hover:bg-primary-700">
          <Plus className="w-4 h-4" /> Thêm cửa hàng / kho
        </button>
      </div>

      <div className="bg-white rounded-2xl border border-gray-100 overflow-hidden">
        {loading && !result ? <Loading text="Đang tải cửa hàng..." /> : error ? (
          <div className="p-4"><ErrorState title="Không tải được cửa hàng" message={error.message} onRetry={load} /></div>
        ) : items.length === 0 ? (
          <p className="text-sm text-gray-500 text-center py-16">Không có cửa hàng nào khớp bộ lọc.</p>
        ) : (
          <div className={`overflow-x-auto ${loading ? 'opacity-60' : ''}`}>
            <table className="w-full text-sm min-w-[900px]">
              <thead className="bg-gray-50 text-gray-500 text-left">
                <tr>
                  <SortHeader field="code" label="Mã" sort={params.sort} onSort={onSort} />
                  <SortHeader field="name" label="Tên" sort={params.sort} onSort={onSort} />
                  <th className="px-4 py-3 font-medium">Loại</th>
                  <th className="px-4 py-3 font-medium">Liên hệ</th>
                  <th className="px-4 py-3 font-medium text-right">Nhân viên</th>
                  <th className="px-4 py-3 font-medium text-right">Ca mở</th>
                  <th className="px-4 py-3 font-medium text-right">Tồn (SKU / SP)</th>
                  <th className="px-4 py-3 font-medium">Trạng thái</th>
                  <SortHeader field="createdAt" label="Ngày tạo" sort={params.sort} onSort={onSort} first="desc" />
                  <th className="px-4 py-3 font-medium text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {items.map((store) => (
                  <tr key={store.storeId} className={store.isActive ? '' : 'opacity-60'}>
                    <td className="px-4 py-3 font-mono text-xs">{store.storeCode}</td>
                    <td className="px-4 py-3 font-medium text-gray-900">{store.storeName}</td>
                    <td className="px-4 py-3">
                      {store.isWarehouse
                        ? <span className="inline-flex items-center gap-1 text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded-full text-xs font-medium"><Warehouse className="w-3.5 h-3.5" /> Kho tổng</span>
                        : <span className="inline-flex items-center gap-1 text-gray-700 bg-gray-100 px-2 py-0.5 rounded-full text-xs font-medium"><StoreIcon className="w-3.5 h-3.5" /> Cửa hàng</span>}
                    </td>
                    <td className="px-4 py-3 text-xs text-gray-600 max-w-[260px]"><p>{store.phone || '—'}</p><p className="truncate">{store.address}</p></td>
                    <td className="px-4 py-3 text-right">{store.activeStaff}</td>
                    <td className="px-4 py-3 text-right">{store.openShifts}</td>
                    <td className="px-4 py-3 text-right">{store.skuInStock} / {store.units}</td>
                    <td className="px-4 py-3"><StatusBadge active={store.isActive} activeText="Đang hoạt động" inactiveText="Ngừng" /></td>
                    <td className="px-4 py-3 text-xs text-gray-500 whitespace-nowrap">{formatDateTime(store.createdAt, { seconds: false })}</td>
                    <td className="px-4 py-3">
                      <div className="flex justify-end gap-1 text-gray-400">
                        <button type="button" onClick={() => openForm(store)} className="p-1.5 hover:text-primary-600" title="Sửa" aria-label={`Sửa ${store.storeName}`}><Edit className="w-4 h-4" /></button>
                        <button type="button" onClick={() => setToggle(store)} className={`p-1.5 ${store.isActive ? 'hover:text-red-600' : 'hover:text-green-600'}`}
                          title={store.isActive ? 'Tắt' : 'Bật'} aria-label={store.isActive ? `Tắt ${store.storeName}` : `Bật ${store.storeName}`}><Power className="w-4 h-4" /></button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {result && !error && (
          <Pagination page={result.page} size={result.size} totalItems={result.totalItems} totalPages={result.totalPages}
            onPageChange={setPage} onSizeChange={setSize} />
        )}
      </div>

      <Modal open={Boolean(editing)} size="md" onClose={() => setEditing(null)} closeDisabled={saving}
        title={editing?.store ? `Sửa ${editing.store.storeCode}` : 'Thêm cửa hàng / kho'}
        footer={(
          <>
            <button type="button" onClick={() => setEditing(null)} disabled={saving} className="px-4 py-2 rounded-xl border border-gray-200 text-sm">Hủy</button>
            <button type="submit" form="store-form" disabled={saving} className="px-4 py-2 rounded-xl bg-primary-600 text-white text-sm font-medium inline-flex items-center gap-2 disabled:opacity-60">
              {saving && <Loader2 className="w-4 h-4 animate-spin" />} Lưu
            </button>
          </>
        )}>
        {editing && (
          <form id="store-form" onSubmit={save} noValidate className="space-y-3 text-sm">
            {formError && <p className="text-red-600 bg-red-50 rounded-lg p-2">{formError}</p>}
            <div><span className="block font-medium text-gray-700">Mã</span><p className="font-mono mt-1">{editing.store?.storeCode || 'Tự sinh khi lưu (CH + số)'}</p></div>
            <label className="block"><span className="font-medium text-gray-700">Tên *</span>
              <input value={editing.form.storeName} maxLength={100} onChange={(event) => updateForm('storeName', event.target.value)} className="input-field py-2 mt-1" /></label>
            <label className="block"><span className="font-medium text-gray-700">Số điện thoại</span>
              <input value={editing.form.phone} inputMode="tel" maxLength={11} onChange={(event) => updateForm('phone', event.target.value.replace(/\D/g, ''))} className="input-field py-2 mt-1" placeholder="0283456789" /></label>
            <label className="block"><span className="font-medium text-gray-700">Địa chỉ *</span>
              <textarea value={editing.form.address} maxLength={500} rows={2} onChange={(event) => updateForm('address', event.target.value)} className="input-field py-2 mt-1" /></label>
            <label className="flex items-start gap-2">
              <input type="checkbox" checked={editing.form.isWarehouse} onChange={(event) => updateForm('isWarehouse', event.target.checked)} className="mt-0.5 rounded text-primary-500" />
              <span>Là kho tổng <span className="block text-xs text-gray-500">Kho tổng cấp hàng cho đơn online. Chỉ có một kho tổng đang hoạt động.</span></span>
            </label>
          </form>
        )}
      </Modal>

      <ConfirmDialog open={Boolean(toggle)} title={toggle?.isActive ? `Tắt ${toggle?.storeName}?` : `Bật ${toggle?.storeName}?`}
        message={toggle?.isActive
          ? `Chỉ tắt được khi không còn nhân viên đang làm (${toggle?.activeStaff}) và không còn ca bán hàng đang mở (${toggle?.openShifts}). Kho tổng duy nhất không tắt được. Tồn kho vẫn được giữ.`
          : 'Cửa hàng/kho sẽ hoạt động lại: nhận nhân viên, mở ca và lập phiếu kho.'}
        confirmText={toggle?.isActive ? 'Tắt' : 'Bật'} danger={toggle?.isActive} loading={toggling} blocked={toggleBlocked}
        onConfirm={confirmToggle} onCancel={() => setToggle(null)} />
    </div>
  );
};

export default StoresTab;
