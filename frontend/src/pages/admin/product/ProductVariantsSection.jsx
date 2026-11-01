import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Plus, Edit, Trash2, RotateCcw, History, PackagePlus, Loader2, Info } from 'lucide-react';
import { adminProductApi } from '../../../services/adminApi';
import formatCurrency from '../../../utils/formatCurrency';
import StatusBadge from '../../../components/admin/StatusBadge';
import Modal from '../../../components/ui/Modal';
import { MoneyInput } from '../../../components/ui/NumberInput';
import IdField from '../../../components/admin/IdField';
import useAttributeOptions from '../../../hooks/useAttributeOptions';
import useProductStatusChange from '../../../hooks/useProductStatusChange';
import useToast from '../../../hooks/useToast';
import useConfirm from '../../../hooks/useConfirm';
import { saveConfirmingLoss } from '../../../utils/belowCost';
import useUnsavedChanges, { isDirty } from '../../../hooks/useUnsavedChanges';
import { CHECK_FIELDS_MESSAGE } from '../../../services/apiClient';
import { genderSuffix, inputClass } from './productFormOptions';

// priceOverride is a number (null = empty)
const EMPTY_VARIANT = { color: '', sizes: [], priceOverride: null };
const sameText = (a, b) => (a || '').trim().toLowerCase() === (b || '').trim().toLowerCase();
const chipClass = (on) => `inline-flex items-center justify-center gap-2 min-w-12 h-10 px-3.5 rounded-lg border text-sm ${on ? 'border-primary-600 bg-primary-50 text-primary-700 font-semibold' : 'border-gray-200 bg-white text-gray-700 hover:border-primary-300'}`;

const RESERVED_HELP = 'Đang giữ cho các đơn online chờ xác nhận. Hàng chỉ bị trừ khi đơn được xác nhận.';
const AVAILABLE_HELP = 'Có thể bán = Số tồn − Đang giữ: số khách còn đặt online được.';
const stockClass = (stock) => (stock === 0 ? 'text-red-600' : stock <= 5 ? 'text-amber-600' : 'text-gray-900');

/**
 * Variants (size / color / gender) of an existing product with their stock in each store and warehouse.
 * The SKU is generated and never changes; gender, size and color are fixed after the creation. Stock is read only
 * here: "Nhập hàng" opens a stock receipt in the Quản lý xuất nhập tồn page with the SKU chosen.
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
      ? { priceOverride: variant.priceOverride == null ? null : Number(variant.priceOverride) }
      : { ...EMPTY_VARIANT };
    setEditing({ variant, form, initial: form });
  };

  /** Sizes of the list this colour does not have yet on this product (a discontinued variant still has it). */
  const missingSizes = (color) => attributes.activeSizes.filter((size) => !variants.some((variant) => sameText(variant.size, size.name) && sameText(variant.color, color)));
  const selectableColors = attributes.activeColors.filter((color) => missingSizes(color.name).length > 0);

  const toggleSize = (size) => updateForm('sizes', editing.form.sizes.includes(size)
    ? editing.form.sizes.filter((item) => item !== size)
    : [...editing.form.sizes, size]);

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
    if (!variant && (!form.color || form.sizes.length === 0)) return invalid('Vui lòng chọn màu và ít nhất một size.');
    if (form.priceOverride != null && form.priceOverride < 0) return invalid('Giá riêng không được âm.');
    setSaving(true);
    try {
      const saved = variant
        ? await saveConfirmingLoss((confirmBelowCost) => adminProductApi.updateVariant(variant.variantId,
          { gender: variant.gender, size: variant.size, color: variant.color, priceOverride: form.priceOverride, confirmBelowCost },
          confirmBelowCost ? undefined : { silent: true }), confirm)
        : await adminProductApi.addVariants(productId, form);
      if (!saved) return;
      release();
      setEditing(null);
      toast.success(variant ? `Đã lưu biến thể ${saved.sku}` : `Đã thêm ${saved.length} biến thể (số lượng 0, hãy nhập hàng để bán)`);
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
          <p className="text-xs text-gray-500">ID (SKU) tự sinh và không đổi. Số tồn chỉ thay đổi qua phiếu xuất nhập, bán hàng và huỷ đơn.</p>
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
                <th className="px-3 py-3 font-medium">ID</th>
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
            {editing.variant ? <IdField value={editing.variant.sku} /> : null}
            {editing.variant ? (
              <div className="rounded-xl bg-gray-50 p-3 text-gray-700">
                {editing.variant.size} / {editing.variant.color}{genderSuffix(editing.variant.gender)}
                <p className="text-xs text-gray-500 mt-1">Size và màu tạo nên SKU nên không đổi được. Cần khác thì ngừng biến thể này và thêm biến thể mới.</p>
              </div>
            ) : (
              <div className="space-y-4">
                <p className="rounded-lg bg-gray-50 px-3 py-2.5 text-gray-600">
                  Chỉ hiện size và màu <strong>chưa có</strong>.{variants.length > 0 && <> Đã có: {variants.map((variant) => `${variant.size}/${variant.color}`).join(', ')}.</>}
                </p>
                <div>
                  <p className="font-semibold text-gray-800 mb-2">1. Chọn màu <span className="text-primary-600">*</span></p>
                  {selectableColors.length === 0 && !attributes.loading && <p className="text-amber-700">Sản phẩm đã có đủ mọi tổ hợp size và màu đang dùng.</p>}
                  <div className="flex flex-wrap gap-2">
                    {selectableColors.map((color) => (
                      <button key={color.colorId} type="button" aria-pressed={sameText(editing.form.color, color.name)}
                        onClick={() => setEditing((previous) => ({ ...previous, form: { ...previous.form, color: color.name, sizes: [] } }))}
                        className={chipClass(sameText(editing.form.color, color.name))}>
                        <span className="w-3.5 h-3.5 rounded-full border border-gray-300 keep-round" style={{ backgroundColor: color.hexCode }} aria-hidden="true" />
                        {color.name}
                      </button>
                    ))}
                  </div>
                </div>
                {editing.form.color && (
                  <div>
                    <p className="font-semibold text-gray-800 mb-2">2. Chọn size còn thiếu của màu {editing.form.color} <span className="text-primary-600">*</span></p>
                    <div className="flex flex-wrap gap-2">
                      {missingSizes(editing.form.color).map((size) => (
                        <button key={size.sizeId} type="button" aria-pressed={editing.form.sizes.includes(size.name)} onClick={() => toggleSize(size.name)}
                          className={chipClass(editing.form.sizes.includes(size.name))}>{size.name}</button>
                      ))}
                    </div>
                    <p className="mt-2 text-xs text-gray-500">Chọn được nhiều size. Sẽ tạo: <strong className="text-gray-900">{editing.form.sizes.length ? editing.form.sizes.map((size) => `${size}/${editing.form.color}`).join(', ') : 'chưa chọn size'}</strong></p>
                  </div>
                )}
                <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-gray-500">
                  Chưa có size hoặc màu cần dùng?
                  <Link to="/admin/product-attributes" target="_blank" rel="noopener" className="font-medium text-primary-600 hover:underline">Thêm trong "Size & màu sắc"</Link>
                  <button type="button" onClick={attributes.reload} disabled={attributes.loading}
                    className="font-medium text-gray-600 hover:text-primary-600 disabled:opacity-50">Tải lại danh sách</button>
                </p>
              </div>
            )}
            <label className="block">
              <span className="text-gray-700 font-medium">Giá bán riêng (₫)</span>
              <MoneyInput value={editing.form.priceOverride} onValueChange={(value) => updateForm('priceOverride', value)} min={0}
                label="Giá riêng" className={`${inputClass} mt-1`} placeholder={`Để trống = giá chung ${formatCurrency(priceBase)}`} />
              <span className="text-xs text-gray-500">Đổi giá không ảnh hưởng hoá đơn cũ.</span>
            </label>
            {!editing.variant && (
              <p className="text-xs text-gray-500">ID (SKU) tự sinh: {product.productCode}-{'{MÀU}'}-{'{SIZE}'}. Biến thể mới có số lượng 0, lập phiếu nhập hàng để bán.</p>
            )}
          </form>
        )}
      </Modal>
    </div>
  );
};

export default ProductVariantsSection;
