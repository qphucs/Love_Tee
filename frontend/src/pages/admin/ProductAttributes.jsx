import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Plus, Edit, Power, Palette, Ruler, Loader2, AlertCircle, ArrowLeft, X } from 'lucide-react';
import { adminAttributeApi } from '../../services/adminApi';
import StatusBadge from '../../components/admin/StatusBadge';
import { DetailGrid } from '../../components/admin/Drawer';
import Modal from '../../components/ui/Modal';
import Loading from '../../components/shared/Loading';
import ErrorState from '../../components/shared/ErrorState';
import Pagination from '../../components/shared/Pagination';
import NoResults from '../../components/shared/NoResults';
import SearchBox from '../../components/shared/SearchBox';
import RowActions from '../../components/shared/RowActions';
import useAttributeOptions from '../../hooks/useAttributeOptions';
import useClientPaging from '../../hooks/useClientPaging';
import useLocalSearch from '../../hooks/useLocalSearch';
import useConfirm from '../../hooks/useConfirm';
import useToast from '../../hooks/useToast';
import { inputClass } from './product/productFormOptions';
import { matchesKeyword } from '../../utils/searchText';

const TABS = [
  { key: 'sizes', label: 'Size', icon: Ruler },
  { key: 'colors', label: 'Màu sắc', icon: Palette },
];

const SIZE_NAME = /^[A-Za-z0-9][A-Za-z0-9 ./+-]{0,9}$/;
const HEX = /^#[0-9A-Fa-f]{6}$/;
const DEFAULT_HEX = '#B42330';

/**
 * "Size & màu sắc" of Quản lý sản phẩm: the lists the product form chooses from. Entries are never deleted, only turned
 * off (hidden from the form; variants that use them keep them). The name of a colour can change: only the text shown, the
 * SKUs of the variants stay. The name of a size cannot. A colour also has its code (the swatch the shop shows).
 */
const ProductAttributes = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const tab = searchParams.get('tab') === 'colors' ? 'colors' : 'sizes';
  const isColors = tab === 'colors';
  const { sizes, colors, loading, error, reload } = useAttributeOptions();
  const rows = isColors ? colors : sizes;
  // search by name (and colour code), no case and no marks; the list is short, so it is filtered on the page
  const search = useLocalSearch();
  const visibleRows = search.keyword ? rows.filter((row) => matchesKeyword(search.keyword, row.name, row.hexCode)) : rows;
  const { pageItems, pagination } = useClientPaging(visibleRows);
  const toast = useToast();
  const confirm = useConfirm();
  const [editing, setEditing] = useState(null); // { entry?, form }
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);
  const [selectedId, setSelectedId] = useState(null); // the entry whose detail replaces the list

  const noun = isColors ? 'màu' : 'size';
  const nameOf = (entry) => entry.name;
  const idOf = (entry) => (isColors ? entry.colorId : entry.sizeId);
  const selected = selectedId == null ? null : rows.find((entry) => idOf(entry) === selectedId) || null;

  // another tab = another list: back to it; Escape goes back too (unless the edit form or a confirmation is open)
  useEffect(() => { setSelectedId(null); }, [tab]);
  useEffect(() => {
    if (!selected || editing) return undefined;
    const onKey = (event) => {
      if (event.key === 'Escape' && !document.querySelector('[role="dialog"], [role="alertdialog"]')) setSelectedId(null);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [selected, editing]);

  const openForm = (entry) => {
    setFormError('');
    setEditing({
      entry,
      form: {
        name: entry ? entry.name : '',
        hexCode: entry?.hexCode || DEFAULT_HEX,
        displayOrder: entry ? String(entry.displayOrder) : '',
      },
    });
  };

  const updateForm = (field, value) => {
    setEditing((current) => ({ ...current, form: { ...current.form, [field]: value } }));
    setFormError('');
  };

  const save = async (event) => {
    event.preventDefault();
    const { entry, form } = editing;
    const name = form.name.trim();
    const order = form.displayOrder.trim() === '' ? null : Number(form.displayOrder);
    if (!entry || isColors) {
      if (!name) return setFormError(`Vui lòng nhập tên ${noun}.`);
      if (!isColors && !SIZE_NAME.test(name)) return setFormError('Size chỉ gồm chữ, số, khoảng trắng và . / + - (tối đa 10 ký tự).');
      if (isColors && name.length > 50) return setFormError('Tên màu tối đa 50 ký tự.');
      if (rows.some((row) => row !== entry && nameOf(row).toLowerCase() === name.toLowerCase())) return setFormError(`${isColors ? 'Màu' : 'Size'} "${name}" đã có trong danh sách.`);
    }
    if (isColors && !HEX.test(form.hexCode)) return setFormError('Mã màu phải có dạng #RRGGBB, ví dụ #B42330.');
    if (order !== null && (!Number.isInteger(order) || order < 0)) return setFormError('Thứ tự phải là số nguyên không âm.');

    setSaving(true);
    try {
      if (isColors) {
        const hexCode = form.hexCode.toUpperCase();
        if (entry) await adminAttributeApi.updateColor(entry.colorId, { name, hexCode, displayOrder: order });
        else await adminAttributeApi.createColor({ name, hexCode, displayOrder: order });
      } else if (entry) {
        await adminAttributeApi.updateSize(entry.sizeId, { displayOrder: order });
      } else {
        await adminAttributeApi.createSize({ name, displayOrder: order });
      }
      toast.success(entry ? `Đã cập nhật ${noun} ${name}` : `Đã thêm ${noun} ${name}`);
      setEditing(null);
      reload();
    } catch (err) {
      setFormError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const toggle = async (entry) => {
    const next = !entry.isActive;
    const ok = await confirm({
      title: next ? `Bật ${noun} ${entry.name}?` : `Tắt ${noun} ${entry.name}?`,
      message: next
        ? `${isColors ? 'Màu' : 'Size'} "${entry.name}" sẽ hiện lại trong form sản phẩm.`
        : `${isColors ? 'Màu' : 'Size'} "${entry.name}" sẽ không còn hiện trong form tạo sản phẩm / biến thể.`,
      details: next ? [] : [
        entry.variantCount > 0
          ? `${entry.variantCount} biến thể đang bán dùng ${noun} này vẫn giữ nguyên.`
          : `Chưa có biến thể đang bán nào dùng ${noun} này.`,
        'Bật lại bất cứ lúc nào.',
      ],
      confirmText: next ? `Bật ${noun}` : `Tắt ${noun}`,
      tone: next ? 'default' : 'danger',
      onConfirm: () => (isColors
        ? adminAttributeApi.updateColorStatus(entry.colorId, next)
        : adminAttributeApi.updateSizeStatus(entry.sizeId, next)),
    });
    if (!ok) return;
    toast.success(`${next ? 'Đã bật' : 'Đã tắt'} ${noun} ${entry.name}`);
    reload();
  };

  return (
    <div className="list-page space-y-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h2 className="text-xl font-bold text-gray-900">Size & màu sắc</h2>
          <p className="text-sm text-gray-500">
            Các size và màu bạn chọn khi tạo sản phẩm hoặc thêm biến thể. Không xoá, chỉ tắt. Đổi tên màu không làm đổi SKU của biến thể; tên size không đổi được.
          </p>
        </div>
        <button type="button" onClick={() => openForm(null)}
          className="px-4 py-2 bg-primary-600 text-white rounded-xl text-sm font-medium flex items-center gap-2 hover:bg-primary-700 shadow-sm">
          <Plus className="w-4 h-4" /> Thêm {noun} mới
        </button>
      </div>

      {!selected && (
      <>
      <div className="flex gap-2" role="tablist" aria-label="Loại thuộc tính">
        {TABS.map(({ key, label, icon: Icon }) => {
          const count = key === 'colors' ? colors.length : sizes.length;
          const active = tab === key;
          return (
            <button key={key} type="button" role="tab" aria-selected={active}
              onClick={() => setSearchParams(key === 'sizes' ? {} : { tab: key })}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-medium border transition-colors ${active
                ? 'bg-primary-600 text-white border-primary-600' : 'bg-white text-gray-700 border-gray-200 hover:border-primary-300'}`}>
              <Icon className="w-4 h-4" /> {label} <span className={`text-xs ${active ? 'text-white/80' : 'text-gray-400'}`}>({count})</span>
            </button>
          );
        })}
      </div>

      <SearchBox {...search.search} className="max-w-md" placeholder={`Tìm ${noun} theo tên${isColors ? ' hoặc mã màu (#…)' : ''}…`} ariaLabel={`Tìm ${noun}`} />

      <div className="list-card bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
        {loading && rows.length === 0 ? <Loading text="Đang tải danh sách..." /> : error ? (
          <div className="p-4"><ErrorState title="Không tải được danh sách" message={error.message} onRetry={reload} /></div>
        ) : rows.length === 0 ? (
          <p className="py-14 text-center text-sm text-gray-500">Chưa có {noun} nào. Bấm "Thêm {noun} mới" để tạo.</p>
        ) : visibleRows.length === 0 ? (
          <NoResults keyword={search.keyword} emptyText={`Không có ${noun} nào khớp tìm kiếm`} onClear={search.search.onClear} />
        ) : (
          <div className="list-scroll overflow-x-auto">
            <table className="w-full text-left text-sm whitespace-nowrap">
              <thead className="bg-gray-50 text-gray-500">
                <tr>
                  <th className="px-4 py-3 font-medium w-14">STT</th>
                  <th className="px-4 py-3 font-medium">{isColors ? 'Màu' : 'Size'}</th>
                  {isColors && <th className="px-4 py-3 font-medium">Mã màu</th>}
                  <th className="px-4 py-3 font-medium text-right">Thứ tự</th>
                  <th className="px-4 py-3 font-medium text-right">Biến thể đang bán</th>
                  <th className="px-4 py-3 font-medium">Trạng thái</th>
                  <th className="px-4 py-3 font-medium text-right">Chức năng</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {pageItems.map((entry, index) => (
                  <tr key={idOf(entry)} onClick={() => setSelectedId(idOf(entry))}
                    className={`cursor-pointer hover:bg-gray-50 ${entry.isActive ? '' : 'bg-gray-50/60 text-gray-500'}`}>
                    <td className="px-4 py-3 text-gray-500 tabular-nums">{pagination.page * pagination.size + index + 1}</td>
                    <td className="px-4 py-3 font-medium text-gray-900">
                      <span className="inline-flex items-center gap-3">
                        {isColors && (
                          <span className="w-6 h-6 rounded-full border border-gray-200 shrink-0" style={{ backgroundColor: entry.hexCode }} aria-hidden="true" />
                        )}
                        {entry.name}
                      </span>
                    </td>
                    {isColors && <td className="px-4 py-3 font-mono text-xs text-gray-600">{entry.hexCode}</td>}
                    <td className="px-4 py-3 text-right text-gray-600">{entry.displayOrder}</td>
                    <td className="px-4 py-3 text-right text-gray-900">{entry.variantCount > 0 ? entry.variantCount : <span className="text-gray-400">—</span>}</td>
                    <td className="px-4 py-3"><StatusBadge active={entry.isActive} activeText="Đang dùng" inactiveText="Đã tắt" /></td>
                    <td className="px-4 py-3"><RowActions onDetail={() => setSelectedId(idOf(entry))} onEdit={() => openForm(entry)} label={entry.name} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {rows.length > 0 && !error && <Pagination {...pagination} />}
      </div>
      </>
      )}

      {selected && (
        <section aria-label={`Chi tiết ${noun}`} className="bg-white rounded-2xl border border-gray-100 shadow-sm">
          <div className="border-b border-gray-100 px-6 py-4 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <button type="button" onClick={() => setSelectedId(null)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 -ml-2 rounded-lg text-sm font-medium text-gray-600 hover:text-primary-600 hover:bg-gray-50 whitespace-nowrap">
                <ArrowLeft className="w-4 h-4" aria-hidden="true" /> Quay lại danh sách
              </button>
              <h2 className="text-lg font-bold text-gray-900 truncate">{isColors ? 'Màu' : 'Size'} {selected.name}</h2>
              <StatusBadge active={selected.isActive} activeText="Đang dùng" inactiveText="Đã tắt" />
            </div>
            <button type="button" onClick={() => setSelectedId(null)} className="p-1.5 rounded-lg text-gray-400 hover:text-gray-600 hover:bg-gray-100" aria-label="Đóng">
              <X className="w-5 h-5" />
            </button>
          </div>
          <div className="p-6 space-y-6">
            <div className="flex gap-2">
              <button type="button" onClick={() => openForm(selected)} title={isColors ? 'Sửa tên, mã màu và thứ tự' : 'Sửa thứ tự'}
                className="px-4 py-2 rounded-xl bg-primary-600 text-white text-sm font-semibold hover:bg-primary-700 inline-flex items-center gap-1.5">
                <Edit className="w-4 h-4" /> Sửa
              </button>
              <button type="button" onClick={() => toggle(selected)}
                className={`px-4 py-2 rounded-xl border text-sm font-semibold inline-flex items-center gap-1.5 ${selected.isActive
                  ? 'border-red-200 text-red-600 hover:bg-red-50' : 'border-green-200 text-green-700 hover:bg-green-50'}`}>
                <Power className="w-4 h-4" /> {selected.isActive ? `Tắt ${noun}` : `Bật ${noun}`}
              </button>
            </div>
            <DetailGrid rows={[
              ['ID', <span key="id" className="font-mono">{idOf(selected)}</span>],
              [isColors ? 'Tên màu' : 'Tên size', selected.name],
              isColors && ['Mã màu', <span key="hex" className="inline-flex items-center gap-2 font-mono"><span className="w-5 h-5 rounded-full border border-gray-200" style={{ backgroundColor: selected.hexCode }} aria-hidden="true" />{selected.hexCode}</span>],
              ['Thứ tự hiển thị', selected.displayOrder],
              ['Biến thể đang bán', selected.variantCount > 0 ? selected.variantCount : '—'],
            ]} />
          </div>
        </section>
      )}

      <Modal open={Boolean(editing)} size="sm" onClose={() => !saving && setEditing(null)} closeDisabled={saving}
        title={editing?.entry ? `Sửa ${noun} ${editing.entry.name}` : `Thêm ${noun} mới`}
        footer={(
          <>
            <button type="button" onClick={() => setEditing(null)} disabled={saving} className="px-4 py-2 rounded-xl border border-gray-200 text-sm text-gray-600">Hủy</button>
            <button type="submit" form="attribute-form" disabled={saving} className="px-4 py-2 rounded-xl bg-primary-600 text-white text-sm font-medium flex items-center gap-2 disabled:opacity-60">
              {saving && <Loader2 className="w-4 h-4 animate-spin" />} Lưu
            </button>
          </>
        )}>
        {editing && (
          <form id="attribute-form" onSubmit={save} noValidate className="space-y-4 text-sm">
            {formError && <p role="alert" className="text-red-600 bg-red-50 rounded-lg p-2">{formError}</p>}
            <label className="block">
              <span className="font-medium text-gray-700">{isColors ? 'Tên màu' : 'Tên size'} {(!editing.entry || isColors) && '*'}</span>
              <input value={editing.form.name} maxLength={isColors ? 50 : 10} disabled={Boolean(editing.entry) && !isColors} autoFocus={!editing.entry || isColors}
                onChange={(event) => updateForm('name', event.target.value)}
                className={`${inputClass} mt-1 disabled:opacity-60`} placeholder={isColors ? 'VD: Xanh rêu' : 'VD: 3XL'} />
              {editing.entry && !isColors
                ? <span className="text-xs text-gray-500">Tên size không đổi được vì đã nằm trong SKU của các biến thể.</span>
                : <span className="text-xs text-gray-500">{editing.entry ? `Tên cũ: "${editing.entry.name}". Không được trùng tên màu khác.` : isColors ? 'Tối đa 50 ký tự.' : 'Tối đa 10 ký tự: chữ, số, khoảng trắng và . / + -'}</span>}
            </label>
            {editing.entry && isColors && editing.form.name.trim() !== editing.entry.name && (
              <p className="flex gap-2 rounded-lg bg-amber-50 text-amber-800 p-3 text-xs">
                <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Đổi tên chỉ đổi chữ hiển thị. {editing.entry.variantCount} biến thể đang dùng màu này giữ nguyên SKU; biến thể tạo mới sẽ dùng tên mới.</span>
              </p>
            )}
            {isColors && (
              <div>
                <span className="font-medium text-gray-700">Mã màu *</span>
                <div className="mt-1 flex items-center gap-3">
                  <input type="color" aria-label="Chọn màu" value={HEX.test(editing.form.hexCode) ? editing.form.hexCode : DEFAULT_HEX}
                    onChange={(event) => updateForm('hexCode', event.target.value.toUpperCase())}
                    className="h-10 w-14 p-1 bg-white border border-gray-200 rounded-lg cursor-pointer" />
                  <input value={editing.form.hexCode} maxLength={7} aria-label="Mã màu" onChange={(event) => updateForm('hexCode', event.target.value)}
                    className={`${inputClass} font-mono`} placeholder="#B42330" />
                </div>
                <span className="text-xs text-gray-400">Khách thấy ô màu này ở trang sản phẩm.</span>
              </div>
            )}
            <label className="block">
              <span className="font-medium text-gray-700">Thứ tự hiển thị</span>
              <input type="number" min="0" step="1" value={editing.form.displayOrder} onChange={(event) => updateForm('displayOrder', event.target.value)}
                className={`${inputClass} mt-1`} placeholder={editing.entry ? '' : 'Để trống = cuối danh sách'} />
              <span className="text-xs text-gray-400">Số nhỏ hiện trước trong form sản phẩm.</span>
            </label>
          </form>
        )}
      </Modal>
    </div>
  );
};

export default ProductAttributes;
