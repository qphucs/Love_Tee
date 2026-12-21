import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Gift, Loader2, PackagePlus, Plus, Power, RotateCcw } from 'lucide-react';
import Modal from '../../components/ui/Modal';
import NumberInput from '../../components/ui/NumberInput';
import { MobileCard } from '../../components/ui';
import ImageUploadField from '../../components/admin/ImageUploadField';
import Loading from '../../components/shared/Loading';
import ErrorState from '../../components/shared/ErrorState';
import MoneyText from '../../components/shared/MoneyText';
import Pagination from '../../components/shared/Pagination';
import SearchBox from '../../components/shared/SearchBox';
import Highlight from '../../components/shared/Highlight';
import RowActions from '../../components/shared/RowActions';
import NoResults from '../../components/shared/NoResults';
import useListQuery from '../../hooks/useListQuery';
import useConfirm from '../../hooks/useConfirm';
import useToast from '../../hooks/useToast';
import useUnsavedChanges, { isDirty } from '../../hooks/useUnsavedChanges';
import { adminGiftApi } from '../../services/adminApi';

const FILTER_DEFAULTS = { status: '' };

const receiptLink = (gift) => `/admin/inventory?tab=import&new=import&variantId=${gift.variantId}`;

const GiftThumb = ({ gift, size = 'h-12 w-12' }) => (gift.imageUrl
  ? <img src={gift.imageUrl} alt="" className={`${size} shrink-0 rounded-lg object-cover bg-warm-50`} />
  : <span className={`${size} shrink-0 rounded-lg bg-amber-50 flex items-center justify-center`}><Gift className="w-5 h-5 text-amber-700" aria-hidden="true" /></span>);

const ActivePill = ({ active }) => (
  <span className={`inline-flex whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold ${active ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-500'}`}>
    {active ? 'Đang bật' : 'Đã tắt'}
  </span>
);

const emptyForm = { name: '', description: '', imageUrl: '', weightG: 100 };

/** Create / edit a gift: name, picture, description, weight. Its single SKU is made by the backend (0 ₫). */
const GiftFormModal = ({ open, gift, onClose, onSaved }) => {
  const initial = gift ? { name: gift.name, description: gift.description || '', imageUrl: gift.imageUrl || '', weightG: gift.weightG ?? 100 } : emptyForm;
  const [form, setForm] = useState(initial);
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);
  const { guardClose, release } = useUnsavedChanges(open && isDirty(form, initial));
  const close = guardClose(onClose);
  const set = (field) => (value) => {
    setForm((current) => ({ ...current, [field]: value }));
    setErrors((current) => ({ ...current, [field]: undefined }));
  };

  const save = async () => {
    const found = {};
    if (!form.name.trim()) found.name = 'Vui lòng nhập tên quà tặng';
    if (!form.imageUrl) found.imageUrl = 'Vui lòng chọn ảnh quà tặng';
    if (!(Number(form.weightG) > 0)) found.weightG = 'Cân nặng phải lớn hơn 0';
    setErrors(found);
    if (Object.keys(found).length) return;
    setSaving(true);
    setFormError('');
    const payload = { name: form.name.trim(), description: form.description.trim() || null, imageUrl: form.imageUrl, weightG: Number(form.weightG) };
    try {
      const saved = gift ? await adminGiftApi.update(gift.productId, payload) : await adminGiftApi.create(payload);
      release();
      onSaved(saved, gift ? 'Đã lưu quà tặng' : `Đã tạo quà tặng ${saved?.productCode || ''}. Nhập kho để bắt đầu tặng.`);
    } catch (err) {
      const fieldErrors = Object.fromEntries((err.fieldErrors || []).map((item) => [item.field, item.message]));
      setErrors(fieldErrors);
      setFormError(Object.keys(fieldErrors).length ? '' : err.message);
    } finally {
      setSaving(false);
    }
  };

  const fieldClass = 'input-field py-2';
  return (
    <Modal open={open} title={gift ? `Sửa quà tặng ${gift.productCode}` : 'Tạo quà tặng'} size="md" onClose={close} closeDisabled={saving}
      footer={(
        <>
          <button type="button" onClick={close} disabled={saving} className="px-4 py-2 rounded-xl border border-gray-200 text-sm">Hủy</button>
          <button type="button" onClick={save} disabled={saving}
            className="px-4 py-2 rounded-xl bg-primary-600 text-white text-sm font-medium inline-flex items-center gap-2 disabled:opacity-60">
            {saving && <Loader2 className="w-4 h-4 animate-spin" />} {gift ? 'Lưu thay đổi' : 'Tạo quà tặng'}
          </button>
        </>
      )}>
      <div className="space-y-4">
        <div>
          <label htmlFor="giftName" className="block text-sm font-medium text-gray-700 mb-1">Tên quà tặng *</label>
          <input id="giftName" value={form.name} maxLength={150} onChange={(event) => set('name')(event.target.value)} className={fieldClass}
            placeholder="Ví dụ: Móc khoá đôi" />
          {errors.name && <p className="text-xs text-red-600 mt-1">{errors.name}</p>}
        </div>
        <ImageUploadField value={form.imageUrl} onChange={set('imageUrl')} folder="gifts" label="Ảnh quà tặng" required error={errors.imageUrl} />
        <div>
          <label htmlFor="giftDescription" className="block text-sm font-medium text-gray-700 mb-1">Mô tả</label>
          <textarea id="giftDescription" rows={3} value={form.description} maxLength={2000} onChange={(event) => set('description')(event.target.value)} className={fieldClass} />
        </div>
        <div>
          <label htmlFor="giftWeight" className="block text-sm font-medium text-gray-700 mb-1">Cân nặng 1 cái (g, tính phí ship)</label>
          <NumberInput id="giftWeight" value={form.weightG} onValueChange={set('weightG')} min={1} max={30000} suffix="g" label="Cân nặng" error={errors.weightG} className={fieldClass} />
        </div>
        <p className="text-xs text-gray-500 rounded-xl bg-warm-50 px-3 py-2">
          Quà có giá bán 0 ₫ và không bán riêng (không hiện ở shop, giỏ hàng, quầy). Nhập kho bằng phiếu nhập như hàng thường; giá nhập dùng để tính tổng giá nhập.
        </p>
        {formError && <p role="alert" className="text-sm text-red-600">{formError}</p>}
      </div>
    </Modal>
  );
};

/**
 * /admin/gifts — "Quà tặng": the items handed over by gift vouchers. Each gift: picture, name, stock (held for online
 * orders waiting for confirmation), average cost and total import value (stock × average cost), vouchers giving it.
 */
const Gifts = () => {
  const giftList = useListQuery({ defaults: FILTER_DEFAULTS, fetcher: (query, options) => adminGiftApi.list(query, options) });
  const { params, setParams, setPage, setSize, result: list, loading, error, keyword, reload } = giftList;
  const toast = useToast();
  const confirm = useConfirm();
  const [editing, setEditing] = useState(null); // { gift | null }
  const items = list?.items || [];
  const hasFilters = Boolean(params.status || keyword);
  const totalValue = items.reduce((sum, gift) => sum + Number(gift.totalCost || 0), 0);

  const toggle = async (gift) => {
    let updated = null;
    const ok = await confirm({
      title: gift.active ? `Tắt quà ${gift.name}?` : `Bật quà ${gift.name}?`,
      message: gift.active ? 'Quà sẽ không chọn được cho voucher mới. Hàng trong kho vẫn giữ nguyên.' : 'Quà chọn lại được cho voucher quà tặng.',
      blocked: gift.active && gift.vouchers.length
        ? `Quà đang là quà của voucher ${gift.vouchers.join(', ')}. Hãy tắt voucher hoặc đổi quà của voucher trước.` : null,
      confirmText: gift.active ? 'Tắt quà' : 'Bật quà',
      tone: gift.active ? 'danger' : 'default',
      onConfirm: async () => { updated = await adminGiftApi.setStatus(gift.productId, !gift.active); },
    });
    if (!ok) return;
    toast.success(updated?.active ? 'Đã bật quà tặng' : 'Đã tắt quà tặng');
    reload();
  };

  const actions = (gift) => (
    <div className="flex items-center justify-end gap-1">
      <RowActions onDetail={() => setEditing({ gift })} onEdit={() => setEditing({ gift })} label={gift.name} />
      <Link to={receiptLink(gift)} title="Nhập kho" aria-label={`Nhập kho ${gift.name}`}
        className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-warm-500 hover:bg-warm-100 hover:text-warm-900"><PackagePlus className="h-4 w-4" /></Link>
      <button type="button" title={gift.active ? 'Tắt' : 'Bật'} aria-label={`${gift.active ? 'Tắt' : 'Bật'} ${gift.name}`} onClick={() => toggle(gift)}
        className={`inline-flex h-9 w-9 items-center justify-center rounded-lg hover:bg-warm-100 ${gift.active ? 'text-red-500' : 'text-green-600'}`}><Power className="h-4 w-4" /></button>
    </div>
  );

  return (
    <div className="list-page space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-gray-900">Quà tặng</h2>
          <p className="text-sm text-gray-500 mt-1">Quà kèm đơn của voucher quà tặng. Giá bán 0 ₫, có tồn kho và giá nhập riêng; kho được giữ / trừ / hoàn theo hoá đơn.</p>
        </div>
        <button type="button" onClick={() => setEditing({ gift: null })} className="btn-primary px-4 py-2.5 text-sm inline-flex items-center gap-2 self-start whitespace-nowrap shrink-0">
          <Plus className="w-4 h-4" /> Tạo quà tặng
        </button>
      </div>

      <div className="bg-white rounded-2xl border border-gray-100 p-4 flex flex-col sm:flex-row gap-3 text-sm">
        <SearchBox {...giftList.search} className="flex-1" placeholder="Tìm theo tên, mã quà…" ariaLabel="Tìm quà tặng" />
        <div className="flex gap-2">
          <select value={params.status} onChange={(event) => setParams({ status: event.target.value })} aria-label="Trạng thái" className="px-3 py-2 border border-gray-200 rounded-xl bg-white">
            <option value="">Bật & tắt</option>
            <option value="active">Đang bật</option>
            <option value="inactive">Đã tắt</option>
          </select>
          {hasFilters && (
            <button type="button" title="Xóa bộ lọc" aria-label="Xóa bộ lọc" onClick={() => setParams({ ...FILTER_DEFAULTS, keyword: '' })}
              className="px-2 rounded-xl border border-gray-200 text-gray-500 hover:text-primary-600"><RotateCcw className="w-4 h-4" /></button>
          )}
        </div>
      </div>

      <div className="list-card bg-white rounded-2xl border border-gray-100 overflow-hidden">
        {loading && !list ? <Loading text="Đang tải quà tặng..." /> : error ? (
          <div className="p-4"><ErrorState title="Không tải được quà tặng" message={error.message} onRetry={reload} /></div>
        ) : items.length === 0 ? (
          <NoResults keyword={keyword} emptyText={hasFilters ? 'Không có quà nào khớp bộ lọc' : 'Chưa có quà tặng nào'} icon={Gift} onClear={giftList.search.onClear} />
        ) : (
          <div className={`list-fill ${loading ? 'opacity-60' : ''}`}>
            <ul className="md:hidden space-y-2 p-3 bg-warm-50/60">
              {items.map((gift) => (
                <li key={gift.productId}>
                  <MobileCard onClick={() => setEditing({ gift })} code={gift.productCode} status={<ActivePill active={gift.active} />}
                    title={gift.name} subtitle={`Tồn ${gift.stock} · đang giữ ${gift.reserved} · còn tặng được ${gift.available}`}
                    amount={<MoneyText value={gift.totalCost} />} />
                </li>
              ))}
            </ul>
            <div className="list-scroll hidden md:block overflow-x-auto">
              <table className="w-full min-w-[860px] text-sm">
                <thead className="bg-gray-50 text-gray-500 text-left">
                  <tr>
                    <th className="px-4 py-3 font-medium w-14">STT</th>
                    <th className="px-4 py-3 font-medium">Quà tặng</th>
                    <th className="px-4 py-3 font-medium text-right">Tồn kho</th>
                    <th className="px-4 py-3 font-medium text-right">Đang giữ</th>
                    <th className="px-4 py-3 font-medium text-right">Còn tặng được</th>
                    <th className="px-4 py-3 font-medium text-right">Giá nhập TB</th>
                    <th className="px-4 py-3 font-medium text-right">Tổng giá nhập</th>
                    <th className="px-4 py-3 font-medium">Voucher đang tặng</th>
                    <th className="px-4 py-3 font-medium">Trạng thái</th>
                    <th className="px-2 py-3 font-medium text-right">Chức năng</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-50">
                  {items.map((gift, index) => (
                    <tr key={gift.productId} className={gift.active ? '' : 'opacity-70'}>
                      <td className="px-4 py-3 text-gray-500 tabular-nums">{(list.page ?? 0) * (list.size ?? 10) + index + 1}</td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <GiftThumb gift={gift} />
                          <div className="min-w-0">
                            <p className="font-medium text-gray-900 truncate"><Highlight text={gift.name} keyword={keyword} /></p>
                            <p className="font-mono text-xs text-gray-500"><Highlight text={gift.productCode} keyword={keyword} /> · {gift.sku}</p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums font-semibold">{gift.stock}</td>
                      <td className="px-4 py-3 text-right tabular-nums text-gray-600">{gift.reserved}</td>
                      <td className={`px-4 py-3 text-right tabular-nums font-semibold ${gift.available === 0 ? 'text-red-600' : 'text-green-700'}`}>{gift.available}</td>
                      <td className="px-4 py-3 text-right"><MoneyText value={gift.averageCost} /></td>
                      <td className="px-4 py-3 text-right font-semibold"><MoneyText value={gift.totalCost} /></td>
                      <td className="px-4 py-3 text-xs">{gift.vouchers.length ? <span className="font-mono">{gift.vouchers.join(', ')}</span> : <span className="text-gray-400">—</span>}</td>
                      <td className="px-4 py-3"><ActivePill active={gift.active} /></td>
                      <td className="px-2 py-3">{actions(gift)}</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot className="bg-gray-50 text-sm">
                  <tr>
                    <td className="px-4 py-2.5 text-gray-500" colSpan={6}>Tổng giá nhập của các quà trên trang</td>
                    <td className="px-4 py-2.5 text-right font-bold"><MoneyText value={totalValue} /></td>
                    <td colSpan={3} />
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>
        )}
        {list && !error && (
          <Pagination page={list.page} size={list.size} totalItems={list.totalItems} totalPages={list.totalPages} onPageChange={setPage} onSizeChange={setSize} />
        )}
      </div>

      {editing && (
        <GiftFormModal open gift={editing.gift} onClose={() => setEditing(null)}
          onSaved={(saved, text) => { setEditing(null); toast.success(text); reload(); }} />
      )}
    </div>
  );
};

export default Gifts;
