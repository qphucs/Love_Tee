import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Plus, Edit, Trash2, RotateCcw, History, PackagePlus, Loader2, Info } from 'lucide-react';
import { adminProductApi } from '../../../services/adminApi';
import formatCurrency from '../../../utils/formatCurrency';
import StatusBadge from '../../../components/admin/StatusBadge';
import Modal from '../../../components/ui/Modal';
import NumberInput, { MoneyInput } from '../../../components/ui/NumberInput';
import useAttributeOptions from '../../../hooks/useAttributeOptions';
import useProductStatusChange from '../../../hooks/useProductStatusChange';
import useToast from '../../../hooks/useToast';
import useConfirm from '../../../hooks/useConfirm';
import { saveConfirmingLoss } from '../../../utils/belowCost';
import useUnsavedChanges, { isDirty } from '../../../hooks/useUnsavedChanges';
import { CHECK_FIELDS_MESSAGE } from '../../../services/apiClient';
import { DEFAULT_GENDER, genderSuffix, inputClass } from './productFormOptions';

// priceOverride / weightG are numbers (null = empty)
const EMPTY_VARIANT = { barcode: '', gender: DEFAULT_GENDER, size: '', color: '', priceOverride: null, weightG: 300 };

const RESERVED_HELP = 'Đang giữ cho các đơn online chờ xác nhận. Hàng chỉ bị trừ khi đơn được xác nhận.';
const AVAILABLE_HELP = 'Có thể bán = Số tồn − Đang giữ: số khách còn đặt online được.';
const stockClass = (stock) => (stock === 0 ? 'text-red-600' : stock <= 5 ? 'text-amber-600' : 'text-gray-900');

/**
 * Variants (size / color / gender) of an existing product with their stock in each store and warehouse.
 * The SKU is generated and never changes; gender, size and color are fixed after the creation. Stock is read only
<<<<<<< HEAD
 * here: "Nhập hàng" opens a stock receipt in the Kho hàng page with the SKU chosen.
=======
 * here: "Nhập kho" opens a stock receipt in the Xuất nhập tồn page with the SKU chosen.
>>>>>>> origin/feature/cart-checkout-invoice
 */
const ProductVariantsSection = ({ product, onChanged, onShowHistory }) => {
  const { productId, priceBase, isActive: productActive } = product;
  const variants = product.variants || [];
  const [editing, setEditing] = useState(null); // { variant?, form, initial }
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');
  const toast = useToast();
  const confirm = useConfirm();
  const changeStatus = useProductStatusChange();
  const attributes = useAttributeOptions(); // sizes and colours to choose from ("Size & màu sắc")
  const { guardClose, release } = useUnsavedChanges(isDirty(editing?.form, editing?.initial));
  const closeForm = guardClose(() => setEditing(null));

  const openForm = (variant) => {
    setFormError('');
    const form = variant
      ? { barcode: variant.barcode || '', gender: variant.gender, size: variant.size, color: variant.color,
        priceOverride: variant.priceOverride == null ? null : Number(variant.priceOverride), weightG: variant.weightG ?? 300 }
      : { ...EMPTY_VARIANT };
    setEditing({ variant, form, initial: form });
  };

  const updateForm = (name, value) => {
    setEditing((previous) => ({ ...previous, form: { ...previous.form, [name]: value } }));
    setFormError('');
  };

  const saveVariant = async (event) => {
    event.preventDefault();
    const { form, variant } = editing;
    const invalid = (message) => {
      setFormError(message);
      toast.error(CHECK_FIELDS_MESSAGE);
    };
    if (!form.size.trim() || !form.color.trim()) return invalid('Vui lòng nhập size và màu.');
    if (form.size.trim().length > 10) return invalid('Size tối đa 10 ký tự.');
    if (form.barcode && !/^[0-9A-Za-z-]+$/.test(form.barcode.trim())) return invalid('Mã vạch chỉ gồm chữ, số và dấu gạch ngang.');
    if (form.priceOverride != null && form.priceOverride < 0) return invalid('Giá riêng không được âm.');
    if (form.weightG != null && form.weightG < 1) return invalid('Khối lượng phải lớn hơn 0.');
    if (!variant && variants.some((existing) => existing.gender === form.gender
      && existing.size.toLowerCase() === form.size.trim().toLowerCase()
      && existing.color.toLowerCase() === form.color.trim().toLowerCase())) {
      return invalid('Sản phẩm đã có biến thể cùng size và màu.');
    }
    const payload = {
      barcode: form.barcode.trim() || null,
      gender: form.gender,
      size: form.size.trim(),
      color: form.color.trim(),
      priceOverride: form.priceOverride,
      weightG: form.weightG,
    };
    setSaving(true);
    try {
      const saved = variant
        ? await saveConfirmingLoss((confirmBelowCost) => adminProductApi.updateVariant(variant.variantId,
          { ...payload, confirmBelowCost }, confirmBelowCost ? undefined : { silent: true }), confirm)
        : await adminProductApi.addVariant(productId, payload);
      if (!saved) return;
      release();
      setEditing(null);
      toast.success(variant ? `Đã lưu biến thể ${saved.sku}` : `Đã thêm biến thể ${saved.sku} (tồn 0, hãy nhập hàng để bán)`);
      await onChanged();
    } catch (err) {
      setFormError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const toggleStatus = async (variant) => {
    const changed = await changeStatus({ kind: 'variant', id: variant.variantId, code: variant.sku,
      name: `${variant.size} / ${variant.color}${genderSuffix(variant.gender)}`, isActive: variant.isActive });
    if (changed) await onChanged();
  };

  return (
    <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-6">
      <div className="flex items-center justify-between gap-3 mb-5">
        <div>
          <h3 className="text-lg font-semibold text-gray-900">Biến thể & số tồn</h3>
          <p className="text-xs text-gray-500">SKU tự sinh và không đổi. Số tồn chỉ thay đổi qua phiếu xuất nhập, bán hàng và huỷ đơn.</p>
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
                <th className="px-3 py-3 font-medium">Size / Màu</th>
                <th className="px-3 py-3 font-medium">Giá bán</th>
                <th className="px-3 py-3 font-medium" title="Giá vốn = bình quân các lần nhập hàng; lãi = giá bán − giá vốn">Giá vốn / Lãi</th>
                <th className="px-3 py-3 font-medium text-right">Số tồn</th>
                <th className="px-3 py-3 font-medium text-right" title={RESERVED_HELP}>
                  <span className="inline-flex items-center gap-1 cursor-help">Đang giữ <Info className="w-3.5 h-3.5" aria-hidden="true" /></span>
                </th>
                <th className="px-3 py-3 font-medium text-right" title={AVAILABLE_HELP}>
                  <span className="inline-flex items-center gap-1 cursor-help">Có thể bán <Info className="w-3.5 h-3.5" aria-hidden="true" /></span>
                </th>
                <th className="px-3 py-3 font-medium">Trạng thái</th>
                <th className="px-3 py-3" />
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {variants.map((variant) => {
                return (
                  <tr key={variant.variantId} className={variant.isActive ? '' : 'bg-gray-50/60'}>
                    <td className="px-3 py-3 font-mono text-xs text-gray-700 whitespace-nowrap">
                      {variant.sku}
                      {variant.barcode && <p className="text-gray-400">{variant.barcode}</p>}
                    </td>
                    <td className="px-3 py-3 whitespace-nowrap">{variant.size} / {variant.color}{genderSuffix(variant.gender)}</td>
                    <td className="px-3 py-3 whitespace-nowrap">
                      {formatCurrency(variant.price)}
                      {variant.priceOverride == null && <span className="text-xs text-gray-400"> (giá chung)</span>}
                    </td>
                    <td className="px-3 py-3 whitespace-nowrap">
                      {variant.costPrice == null ? (
                        <>
                          <span className="text-xs text-gray-400">Chưa có giá vốn</span>
                          {variant.isActive && (
                            <Link to={`/admin/inventory?tab=documents&new=import&variantId=${variant.variantId}`}
                              className="block text-xs font-medium text-emerald-600 hover:underline">Nhập hàng</Link>
                          )}
                        </>
                      ) : (() => {
                        const margin = Number(variant.price) - Number(variant.costPrice);
                        return (
                          <>
                            <span className="text-gray-700">{formatCurrency(variant.costPrice)}</span>
                            <p className={`text-xs font-semibold ${margin < 0 ? 'text-red-600' : 'text-green-600'}`}>
                              {margin < 0 ? 'Lỗ ' : 'Lãi '}{formatCurrency(Math.abs(margin))}
                              {Number(variant.price) > 0 && ` (${Math.round((margin / Number(variant.price)) * 100)}%)`}
                            </p>
                          </>
                        );
                      })()}
                    </td>
                    <td className={`px-3 py-3 text-right font-semibold ${stockClass(variant.stockQuantity)}`}>{variant.stockQuantity}</td>
                    <td className="px-3 py-3 text-right text-gray-600">{variant.reservedQuantity > 0 ? variant.reservedQuantity : '—'}</td>
                    <td className="px-3 py-3 text-right font-semibold text-gray-900">{variant.availableQuantity ?? variant.stockQuantity}</td>
                    <td className="px-3 py-3"><StatusBadge active={variant.isActive} activeText="Đang bán" inactiveText="Ngừng KD" /></td>
                    <td className="px-3 py-3">
                      <div className="flex justify-end gap-1 text-gray-400">
                        {variant.isActive && (
                          <Link to={`/admin/inventory?tab=documents&new=import&variantId=${variant.variantId}`}
                            className="p-1.5 rounded-lg text-emerald-600 hover:bg-emerald-50" title="Nhập hàng" aria-label={`Nhập hàng ${variant.sku}`}>
                            <PackagePlus className="w-4 h-4" />
                          </Link>
                        )}
                        <button type="button" onClick={() => onShowHistory(variant.variantId)} className="p-1.5 hover:text-primary-600" title="Lịch sử xuất nhập" aria-label={`Lịch sử xuất nhập ${variant.sku}`}>
                          <History className="w-4 h-4" />
                        </button>
                        <button type="button" onClick={() => openForm(variant)} className="p-1.5 hover:text-primary-600" title="Sửa biến thể" aria-label={`Sửa ${variant.sku}`}>
                          <Edit className="w-4 h-4" />
                        </button>
                        {variant.isActive ? (
                          <button type="button" onClick={() => toggleStatus(variant)}
                            className="p-1.5 hover:text-red-600" title="Ngừng kinh doanh biến thể" aria-label={`Ngừng kinh doanh ${variant.sku}`}>
                            <Trash2 className="w-4 h-4" />
                          </button>
                        ) : (
                          <button type="button" disabled={!productActive}
                            onClick={() => toggleStatus(variant)}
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

      <Modal open={Boolean(editing)} size="md" onClose={closeForm} closeDisabled={saving}
        title={editing?.variant ? `Sửa biến thể ${editing.variant.sku}` : 'Thêm biến thể'}
        footer={(
          <>
            <button type="button" onClick={closeForm} disabled={saving} className="px-4 py-2 rounded-xl border border-gray-200 text-sm text-gray-600">Hủy</button>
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
                {editing.variant.size} / {editing.variant.color}{genderSuffix(editing.variant.gender)}
                <p className="text-xs text-gray-500 mt-1">Size và màu tạo nên SKU nên không đổi được. Cần khác thì ngừng biến thể này và thêm biến thể mới.</p>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-3">
                <label className="block">
                  <span className="text-gray-700 font-medium">Size *</span>
                  <select value={editing.form.size} onChange={(e) => updateForm('size', e.target.value)} className={`${inputClass} mt-1`}>
                    <option value="">-- Chọn size --</option>
                    {attributes.activeSizes.map((size) => <option key={size.sizeId} value={size.name}>{size.name}</option>)}
                  </select>
                </label>
                <label className="block">
                  <span className="text-gray-700 font-medium">Màu *</span>
                  <select value={editing.form.color} onChange={(e) => updateForm('color', e.target.value)} className={`${inputClass} mt-1`}>
                    <option value="">-- Chọn màu --</option>
                    {attributes.activeColors.map((color) => <option key={color.colorId} value={color.name}>{color.name}</option>)}
                  </select>
                </label>
                <p className="col-span-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-gray-500">
                  Chưa có size hoặc màu cần dùng?
                  <Link to="/admin/product-attributes" target="_blank" rel="noopener" className="font-medium text-primary-600 hover:underline">Thêm trong "Size & màu sắc"</Link>
                  <button type="button" onClick={attributes.reload} disabled={attributes.loading}
                    className="font-medium text-gray-600 hover:text-primary-600 disabled:opacity-50">Tải lại danh sách</button>
                </p>
              </div>
            )}
            <div className="grid grid-cols-2 gap-3">
              <label className="block">
                <span className="text-gray-700 font-medium">Mã vạch</span>
                <input value={editing.form.barcode} maxLength={50} onChange={(e) => updateForm('barcode', e.target.value)} className={`${inputClass} mt-1`} placeholder="Không bắt buộc" />
              </label>
              <label className="block">
                <span className="text-gray-700 font-medium">Khối lượng (g)</span>
                <NumberInput value={editing.form.weightG} onValueChange={(value) => updateForm('weightG', value)} min={1} max={100000}
                  suffix="g" label="Khối lượng" className={`${inputClass} mt-1`} />
              </label>
              <label className="block col-span-2">
                <span className="text-gray-700 font-medium">Giá riêng (₫) — để trống = theo giá chung</span>
                <MoneyInput value={editing.form.priceOverride} onValueChange={(value) => updateForm('priceOverride', value)} min={0}
                  label="Giá riêng" className={`${inputClass} mt-1`} placeholder={`Để trống = giá chung ${formatCurrency(priceBase)}`} />
                <span className="text-xs text-gray-400">Đổi giá không ảnh hưởng hoá đơn cũ.</span>
              </label>
            </div>
            {!editing.variant && <p className="text-xs text-gray-500">Biến thể mới có số tồn 0. Lập phiếu nhập hàng để bán.</p>}
          </form>
        )}
      </Modal>
    </div>
  );
};

export default ProductVariantsSection;
