import { useState } from 'react';
import { Edit, Loader2, Plus, Power, Warehouse, Store as StoreIcon } from 'lucide-react';
import Modal from '../ui/Modal';
import StatusBadge from '../admin/StatusBadge';
import Loading from '../shared/Loading';
import ErrorState from '../shared/ErrorState';
import Pagination from '../shared/Pagination';
import SortHeader from '../shared/SortHeader';
import { adminStoreApi } from '../../services/adminApi';
import useListQuery from '../../hooks/useListQuery';
import useConfirm from '../../hooks/useConfirm';
import useToast from '../../hooks/useToast';
import useUnsavedChanges, { isDirty } from '../../hooks/useUnsavedChanges';
import SearchBox from '../shared/SearchBox';
import Highlight from '../shared/Highlight';
import NoResults from '../shared/NoResults';
import { CHECK_FIELDS_MESSAGE } from '../../services/apiClient';
import { formatDateTime } from '../../utils/formatDate';

const EMPTY = { storeName: '', phone: '', address: '', isWarehouse: false };

/**
 * "Cửa hàng & kho" (admin): add, edit, turn on / off. The code is generated (CH + number). Exactly one active
 * warehouse (the stock of the online shop); a store with active staff or an open shift cannot be turned off.
 */
const StoresTab = ({ onStoresChanged }) => {
  const storeList = useListQuery({
    defaults: { status: '', type: '', sort: '' },
    prefix: 'st',
    fetcher: (query, options) => adminStoreApi.search(query, options),
  });
  const { params, setParams, setPage, setSize, result, loading, error, keyword, reload: load } = storeList;
  const toast = useToast();
  const confirm = useConfirm();
  const [editing, setEditing] = useState(null); // { store?, form, initial }
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);
  const { guardClose, release } = useUnsavedChanges(isDirty(editing?.form, editing?.initial));
  const closeForm = guardClose(() => setEditing(null));

  const openForm = (store) => {
    setFormError('');
    const form = store ? { storeName: store.storeName, phone: store.phone || '', address: store.address, isWarehouse: store.isWarehouse } : { ...EMPTY };
    setEditing({ store, form, initial: form });
  };

  const save = async (event) => {
    event.preventDefault();
    const { form, store } = editing;
    const invalid = (message) => { setFormError(message); toast.error(CHECK_FIELDS_MESSAGE); };
    if (!form.storeName.trim()) { invalid('Vui lòng nhập tên cửa hàng/kho'); return; }
    if (!form.address.trim()) { invalid('Vui lòng nhập địa chỉ'); return; }
    if (form.phone && !/^0\d{9,10}$/.test(form.phone.trim())) { invalid('Số điện thoại gồm 10–11 chữ số và bắt đầu bằng 0'); return; }
    setSaving(true);
    try {
      const payload = { storeName: form.storeName.trim(), phone: form.phone.trim() || null, address: form.address.trim(), isWarehouse: form.isWarehouse };
      const saved = store ? await adminStoreApi.update(store.storeId, payload) : await adminStoreApi.create(payload);
      release();
      setEditing(null);
      toast.success(store ? `Đã lưu cửa hàng ${saved.storeCode} · ${saved.storeName}` : `Đã thêm ${saved.storeCode} · ${saved.storeName}`);
      load();
      onStoresChanged?.();
    } catch (err) {
      setFormError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const blockedReason = (store) => {
    if (!store.isActive) return null;
    if (store.isWarehouse) return 'Đây là kho tổng đang hoạt động duy nhất (đơn online lấy hàng từ kho này) nên không tắt được.';
    const reasons = [];
    if (store.activeStaff > 0) reasons.push(`${store.activeStaff} nhân viên đang làm việc`);
    if (store.openShifts > 0) reasons.push(`${store.openShifts} ca bán hàng đang mở`);
    return reasons.length ? `Chưa tắt được: còn ${reasons.join(' và ')}. Hãy chuyển nhân viên / đóng ca trước.` : null;
  };

  const toggleStore = async (store) => {
    let saved = null;
    const ok = await confirm({
      title: store.isActive ? `Tắt ${store.storeCode} · ${store.storeName}?` : `Bật ${store.storeCode} · ${store.storeName}?`,
      message: store.isActive
        ? 'Chỉ tắt được khi không còn nhân viên đang làm và không còn ca bán hàng đang mở. Tồn kho vẫn được giữ.'
        : 'Cửa hàng/kho sẽ hoạt động lại: nhận nhân viên, mở ca và lập phiếu kho.',
      details: store.isActive ? [`Nhân viên đang làm: ${store.activeStaff}`, `Ca đang mở: ${store.openShifts}`] : [],
      blocked: blockedReason(store),
      confirmText: store.isActive ? 'Tắt cửa hàng' : 'Bật cửa hàng',
      tone: store.isActive ? 'danger' : 'default',
      onConfirm: async () => { saved = await adminStoreApi.setStatus(store.storeId, !store.isActive); },
    });
    if (!ok) return;
    toast.success(`${saved?.isActive ? 'Đã bật' : 'Đã tắt'} ${store.storeCode} · ${store.storeName}`);
    load();
    onStoresChanged?.();
  };
  const items = result?.items || [];
  const onSort = (sort) => setParams({ sort });
  const updateForm = (name, value) => { setEditing((current) => ({ ...current, form: { ...current.form, [name]: value } })); setFormError(''); };

  return (
    <div className="space-y-4">
      <div className="bg-white rounded-2xl border border-gray-100 p-4 flex flex-col lg:flex-row gap-3 lg:items-center">
        <SearchBox {...storeList.search} className="flex-1" placeholder="Tìm theo mã, tên, SĐT, địa chỉ…" ariaLabel="Tìm cửa hàng" />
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
          <NoResults keyword={keyword} emptyText="Không có cửa hàng nào khớp bộ lọc" icon={StoreIcon} onClear={storeList.search.onClear} />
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
                    <td className="px-4 py-3 font-mono text-xs"><Highlight text={store.storeCode} keyword={keyword} /></td>
                    <td className="px-4 py-3 font-medium text-gray-900"><Highlight text={store.storeName} keyword={keyword} /></td>
                    <td className="px-4 py-3">
                      {store.isWarehouse
                        ? <span className="inline-flex items-center gap-1 text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded-full text-xs font-medium"><Warehouse className="w-3.5 h-3.5" /> Kho tổng</span>
                        : <span className="inline-flex items-center gap-1 text-gray-700 bg-gray-100 px-2 py-0.5 rounded-full text-xs font-medium"><StoreIcon className="w-3.5 h-3.5" /> Cửa hàng</span>}
                    </td>
                    <td className="px-4 py-3 text-xs text-gray-600 max-w-[260px]"><p>{store.phone ? <Highlight text={store.phone} keyword={keyword} /> : '—'}</p><p className="truncate"><Highlight text={store.address} keyword={keyword} /></p></td>
                    <td className="px-4 py-3 text-right">{store.activeStaff}</td>
                    <td className="px-4 py-3 text-right">{store.openShifts}</td>
                    <td className="px-4 py-3 text-right">{store.skuInStock} / {store.units}</td>
                    <td className="px-4 py-3"><StatusBadge active={store.isActive} activeText="Đang hoạt động" inactiveText="Ngừng" /></td>
                    <td className="px-4 py-3 text-xs text-gray-500 whitespace-nowrap">{formatDateTime(store.createdAt, { seconds: false })}</td>
                    <td className="px-4 py-3">
                      <div className="flex justify-end gap-1 text-gray-400">
                        <button type="button" onClick={() => openForm(store)} className="p-1.5 hover:text-primary-600" title="Sửa" aria-label={`Sửa ${store.storeName}`}><Edit className="w-4 h-4" /></button>
                        <button type="button" onClick={() => toggleStore(store)} className={`p-1.5 ${store.isActive ? 'hover:text-red-600' : 'hover:text-green-600'}`}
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

      <Modal open={Boolean(editing)} size="md" onClose={closeForm} closeDisabled={saving}
        title={editing?.store ? `Sửa ${editing.store.storeCode}` : 'Thêm cửa hàng / kho'}
        footer={(
          <>
            <button type="button" onClick={closeForm} disabled={saving} className="px-4 py-2 rounded-xl border border-gray-200 text-sm">Hủy</button>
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
    </div>
  );
};

export default StoresTab;
