import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Plus, Edit, Trash2, RotateCcw, History, PackagePlus, Loader2 } from 'lucide-react';
import { adminProductApi } from '../../../services/adminApi';
import formatCurrency from '../../../utils/formatCurrency';
import StatusBadge from '../../../components/admin/StatusBadge';
import DiscontinueDialog from '../../../components/admin/DiscontinueDialog';
import Modal from '../../../components/ui/Modal';
import { GENDER_LABELS, GENDER_OPTIONS, inputClass, toNumberOrNull } from './productFormOptions';

const EMPTY_VARIANT = { barcode: '', gender: 'unisex', size: '', color: '', priceOverride: '', weightG: '300' };

const stockClass = (stock) => (stock === 0 ? 'text-red-600' : stock <= 5 ? 'text-amber-600' : 'text-gray-900');

/**
 * Variants (size / color / gender) of an existing product with their stock in each store and warehouse.
 * The SKU is generated and never changes; gender, size and color are fixed after the creation. Stock is read only
 * here: "Nhập kho" opens a stock receipt in the Kho hàng page with the SKU chosen.
 */
const ProductVariantsSection = ({ product, onChanged, onNotice, onShowHistory }) => {
  const { productId, priceBase, isActive: productActive } = product;
  const variants = product.variants || [];
  const [editing, setEditing] = useState(null); // { variant?, form }
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');
  const [statusTarget, setStatusTarget] = useState(null);

  const openForm = (variant) => {
    setFormError('');
    setEditing(variant ? {
      variant,
      form: { barcode: variant.barcode || '', gender: variant.gender, size: variant.size, color: variant.color,
        priceOverride: variant.priceOverride ?? '', weightG: String(variant.weightG ?? 300) },
    } : { form: { ...EMPTY_VARIANT } });
  };

  const updateForm = (name, value) => {
    setEditing((previous) => ({ ...previous, form: { ...previous.form, [name]: value } }));
    setFormError('');
  };

  const saveVariant = async (event) => {
    event.preventDefault();
    const { form, variant } = editing;
    if (!form.size.trim() || !form.color.trim()) {
      setFormError('Vui lòng nhập size và màu.');
      return;
    }
    if (form.size.trim().length > 10) {
      setFormError('Size tối đa 10 ký tự.');
      return;
    }
    if (form.barcode && !/^[0-9A-Za-z-]+$/.test(form.barcode.trim())) {
      setFormError('Mã vạch chỉ gồm chữ, số và dấu gạch ngang.');
      return;
    }
    if (form.priceOverride !== '' && Number(form.priceOverride) < 0) {
      setFormError('Giá riêng không được âm.');
      return;
    }
    if (!variant && variants.some((existing) => existing.gender === form.gender
      && existing.size.toLowerCase() === form.size.trim().toLowerCase()
      && existing.color.toLowerCase() === form.color.trim().toLowerCase())) {
      setFormError('Sản phẩm đã có biến thể cùng size, màu và giới tính.');
      return;
    }
    const payload = {
      barcode: form.barcode.trim() || null,
      gender: form.gender,
      size: form.size.trim(),
      color: form.color.trim(),
      priceOverride: toNumberOrNull(form.priceOverride),
      weightG: toNumberOrNull(form.weightG),
    };
    setSaving(true);
    try {
      const saved = variant
        ? await adminProductApi.updateVariant(variant.variantId, payload)
        : await adminProductApi.addVariant(productId, payload);
      setEditing(null);
      onNotice({ type: 'success', text: variant ? `Đã cập nhật biến thể ${saved.sku}.` : `Đã thêm biến thể ${saved.sku} (tồn 0, hãy nhập kho để bán).` });
      await onChanged();
    } catch (err) {
      setFormError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const statusDone = async (message) => {
    setStatusTarget(null);
    onNotice({ type: 'success', text: message });
    await onChanged();
  };

  return (
    <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-6">
      <div className="flex items-center justify-between gap-3 mb-5">
        <div>
          <h3 className="text-lg font-semibold text-gray-900">Biến thể & tồn kho</h3>
          <p className="text-xs text-gray-500">SKU tự sinh và không đổi. Tồn kho chỉ thay đổi qua phiếu kho, bán hàng và huỷ đơn.</p>
        </div>
        <button type="button" onClick={() => openForm(null)} disabled={!productActive}
          title={productActive ? 'Thêm biến thể' : 'Sản phẩm đang ngừng kinh doanh'}
          className="px-3 py-2 rounded-xl bg-primary-600 text-white text-sm font-medium flex items-center gap-1 hover:bg-primary-700 disabled:opacity-40">
          <Plus className="w-4 h-4" /> Thêm biến thể
        </button>
      </div>

      {variants.length === 0 ? (
        <p className="py-8 text-center text-sm text-gray-500 border border-dashed border-gray-200 rounded-xl">
          Sản phẩm chưa có biến thể nên chưa thể bán. Hãy thêm ít nhất một biến thể.
        </p>
      ) : (
        <div className="overflow-x-auto border border-gray-100 rounded-xl">
          <table className="w-full text-sm text-left">
            <thead className="bg-gray-50 text-gray-500 whitespace-nowrap">
              <tr>
                <th className="px-3 py-3 font-medium">SKU</th>
                <th className="px-3 py-3 font-medium">Size / Màu / Giới tính</th>
                <th className="px-3 py-3 font-medium">Giá bán</th>
                <th className="px-3 py-3 font-medium">Tồn theo nơi</th>
                <th className="px-3 py-3 font-medium text-right">Tổng</th>
                <th className="px-3 py-3 font-medium">Trạng thái</th>
                <th className="px-3 py-3" />
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {variants.map((variant) => {
                const places = (variant.inventories || []).filter((row) => row.stockQuantity > 0);
                return (
                  <tr key={variant.variantId} className={variant.isActive ? '' : 'bg-gray-50/60'}>
                    <td className="px-3 py-3 font-mono text-xs text-gray-700 whitespace-nowrap">
                      {variant.sku}
                      {variant.barcode && <p className="text-gray-400">{variant.barcode}</p>}
                    </td>
                    <td className="px-3 py-3 whitespace-nowrap">{variant.size} / {variant.color} / {GENDER_LABELS[variant.gender] || variant.gender}</td>
                    <td className="px-3 py-3 whitespace-nowrap">
                      {formatCurrency(variant.price)}
                      {variant.priceOverride == null && <span className="text-xs text-gray-400"> (giá gốc)</span>}
                    </td>
                    <td className="px-3 py-3 text-xs text-gray-600">
                      {places.length === 0 ? <span className="text-gray-400">Chưa có hàng</span> : places.map((row) => (
                        <p key={row.inventoryId} className="whitespace-nowrap">{row.storeName}: <strong className="text-gray-900">{row.stockQuantity}</strong></p>
                      ))}
                    </td>
                    <td className={`px-3 py-3 text-right font-semibold ${stockClass(variant.stockQuantity)}`}>{variant.stockQuantity}</td>
                    <td className="px-3 py-3"><StatusBadge active={variant.isActive} activeText="Đang bán" inactiveText="Ngừng KD" /></td>
                    <td className="px-3 py-3">
                      <div className="flex justify-end gap-1 text-gray-400">
                        {variant.isActive && (
                          <Link to={`/admin/inventory?tab=documents&new=import&variantId=${variant.variantId}`}
                            className="p-1.5 rounded-lg text-emerald-600 hover:bg-emerald-50" title="Nhập kho" aria-label={`Nhập kho ${variant.sku}`}>
                            <PackagePlus className="w-4 h-4" />
                          </Link>
                        )}
                        <button type="button" onClick={() => onShowHistory(variant.variantId)} className="p-1.5 hover:text-primary-600" title="Lịch sử kho" aria-label={`Lịch sử kho ${variant.sku}`}>
                          <History className="w-4 h-4" />
                        </button>
                        <button type="button" onClick={() => openForm(variant)} className="p-1.5 hover:text-primary-600" title="Sửa biến thể" aria-label={`Sửa ${variant.sku}`}>
                          <Edit className="w-4 h-4" />
                        </button>
                        {variant.isActive ? (
                          <button type="button" onClick={() => setStatusTarget({ kind: 'variant', id: variant.variantId, code: variant.sku, name: `${variant.size} / ${variant.color} / ${GENDER_LABELS[variant.gender]}`, isActive: true })}
                            className="p-1.5 hover:text-red-600" title="Ngừng kinh doanh biến thể" aria-label={`Ngừng kinh doanh ${variant.sku}`}>
                            <Trash2 className="w-4 h-4" />
                          </button>
                        ) : (
                          <button type="button" disabled={!productActive}
                            onClick={() => setStatusTarget({ kind: 'variant', id: variant.variantId, code: variant.sku, name: `${variant.size} / ${variant.color} / ${GENDER_LABELS[variant.gender]}`, isActive: false })}
                            className="p-1.5 hover:text-green-600 disabled:opacity-30" title={productActive ? 'Mở bán lại' : 'Sản phẩm đang ngừng kinh doanh'} aria-label={`Mở bán lại ${variant.sku}`}>
                            <RotateCcw className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <Modal open={Boolean(editing)} size="md" onClose={() => setEditing(null)} closeDisabled={saving}
        title={editing?.variant ? `Sửa biến thể ${editing.variant.sku}` : 'Thêm biến thể'}
        footer={(
          <>
            <button type="button" onClick={() => setEditing(null)} disabled={saving} className="px-4 py-2 rounded-xl border border-gray-200 text-sm text-gray-600">Hủy</button>
            <button type="submit" form="variant-form" disabled={saving} className="px-4 py-2 rounded-xl bg-primary-600 text-white text-sm font-medium flex items-center gap-2 disabled:opacity-60">
              {saving && <Loader2 className="w-4 h-4 animate-spin" />} Lưu biến thể
            </button>
          </>
        )}>
        {editing && (
          <form id="variant-form" onSubmit={saveVariant} noValidate className="space-y-4 text-sm">
            {formError && <p className="text-red-600 bg-red-50 rounded-lg p-2">{formError}</p>}
            <div>
              <span className="block font-medium text-gray-700 mb-1">SKU</span>
              <p className="font-mono text-gray-900">{editing.variant?.sku || `Tự sinh: ${product.productCode}-{MÀU}-{SIZE}`}</p>
            </div>
            {editing.variant ? (
              <div className="rounded-xl bg-gray-50 p-3 text-gray-700">
                {editing.variant.size} / {editing.variant.color} / {GENDER_LABELS[editing.variant.gender]}
                <p className="text-xs text-gray-500 mt-1">Size, màu và giới tính tạo nên SKU nên không đổi được. Cần khác thì ngừng biến thể này và thêm biến thể mới.</p>
              </div>
            ) : (
              <div className="grid grid-cols-3 gap-3">
                <label className="block">
                  <span className="text-gray-700 font-medium">Size *</span>
                  <input value={editing.form.size} maxLength={10} onChange={(e) => updateForm('size', e.target.value)} className={`${inputClass} mt-1`} placeholder="M" />
                </label>
                <label className="block">
                  <span className="text-gray-700 font-medium">Màu *</span>
                  <input value={editing.form.color} maxLength={50} onChange={(e) => updateForm('color', e.target.value)} className={`${inputClass} mt-1`} placeholder="Trắng" />
                </label>
                <label className="block">
                  <span className="text-gray-700 font-medium">Giới tính *</span>
                  <select value={editing.form.gender} onChange={(e) => updateForm('gender', e.target.value)} className={`${inputClass} mt-1`}>
                    {GENDER_OPTIONS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
                  </select>
                </label>
              </div>
            )}
            <div className="grid grid-cols-2 gap-3">
              <label className="block">
                <span className="text-gray-700 font-medium">Mã vạch</span>
                <input value={editing.form.barcode} maxLength={50} onChange={(e) => updateForm('barcode', e.target.value)} className={`${inputClass} mt-1`} placeholder="Không bắt buộc" />
              </label>
              <label className="block">
                <span className="text-gray-700 font-medium">Khối lượng (g)</span>
                <input type="number" min="1" value={editing.form.weightG} onChange={(e) => updateForm('weightG', e.target.value)} className={`${inputClass} mt-1`} />
              </label>
              <label className="block col-span-2">
                <span className="text-gray-700 font-medium">Giá riêng (₫)</span>
                <input type="number" min="0" value={editing.form.priceOverride} onChange={(e) => updateForm('priceOverride', e.target.value)}
                  className={`${inputClass} mt-1`} placeholder={`Để trống = giá gốc ${formatCurrency(priceBase)}`} />
                <span className="text-xs text-gray-400">Đổi giá không ảnh hưởng hoá đơn cũ.</span>
              </label>
            </div>
            {!editing.variant && <p className="text-xs text-gray-500">Biến thể mới có tồn kho 0. Lập phiếu nhập kho để bán.</p>}
          </form>
        )}
      </Modal>

      <DiscontinueDialog target={statusTarget} onDone={statusDone} onCancel={() => setStatusTarget(null)} />
    </div>
  );
};

export default ProductVariantsSection;
