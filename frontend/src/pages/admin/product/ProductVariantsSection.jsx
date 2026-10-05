import { useState } from 'react';
import { Plus, Edit, EyeOff, Eye, Boxes, Loader2, X } from 'lucide-react';
import { adminProductApi } from '../../../services/adminApi';
import formatCurrency from '../../../utils/formatCurrency';
import StatusBadge from '../../../components/admin/StatusBadge';
import { GENDER_LABELS, GENDER_OPTIONS, inputClass, toNumberOrNull } from './productFormOptions';

const EMPTY_VARIANT = { sku: '', barcode: '', gender: 'unisex', size: '', color: '', priceOverride: '', weightG: '300', initialStock: '0' };

const Modal = ({ title, onClose, children }) => (
  <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
    <div className="absolute inset-0 bg-gray-900/50" onClick={onClose} />
    <div role="dialog" aria-modal="true" className="relative bg-white rounded-2xl shadow-xl w-full max-w-lg p-6 max-h-[90vh] overflow-y-auto">
      <div className="flex items-center justify-between mb-5">
        <h3 className="text-lg font-semibold text-gray-900">{title}</h3>
        <button type="button" onClick={onClose} className="text-gray-400 hover:text-gray-600" aria-label="Đóng">
          <X className="w-5 h-5" />
        </button>
      </div>
      {children}
    </div>
  </div>
);

/** Variants (size / color / gender) of an existing product, with stock per store. */
const ProductVariantsSection = ({ productId, priceBase, variants, stores, onChanged, onNotice }) => {
  const [editing, setEditing] = useState(null); // { variantId?: number, form }
  const [stockEditing, setStockEditing] = useState(null); // { variant, storeId, stockQuantity, shelfLocation }
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');
  const [busyId, setBusyId] = useState(null);

  const openCreate = () => {
    setFormError('');
    setEditing({ form: { ...EMPTY_VARIANT } });
  };

  const openEdit = (variant) => {
    setFormError('');
    setEditing({
      variantId: variant.variantId,
      form: {
        sku: variant.sku || '',
        barcode: variant.barcode || '',
        gender: variant.gender,
        size: variant.size,
        color: variant.color,
        priceOverride: variant.priceOverride ?? '',
        weightG: String(variant.weightG ?? 300),
      },
    });
  };

  const openStock = (variant) => {
    const defaultStore = stores.find((store) => store.isWarehouse) || stores[0];
    const current = variant.inventories?.find((row) => row.storeId === defaultStore?.storeId);
    setFormError('');
    setStockEditing({
      variant,
      storeId: defaultStore ? String(defaultStore.storeId) : '',
      stockQuantity: String(current?.stockQuantity ?? 0),
      shelfLocation: current?.shelfLocation || '',
    });
  };

  const changeStockStore = (storeId) => {
    const current = stockEditing.variant.inventories?.find((row) => String(row.storeId) === storeId);
    setStockEditing((previous) => ({
      ...previous,
      storeId,
      stockQuantity: String(current?.stockQuantity ?? 0),
      shelfLocation: current?.shelfLocation || '',
    }));
  };

  const updateForm = (name, value) => setEditing((previous) => ({ ...previous, form: { ...previous.form, [name]: value } }));

  const saveVariant = async (event) => {
    event.preventDefault();
    const { form, variantId } = editing;
    if (!form.size.trim() || !form.color.trim()) {
      setFormError('Vui lòng nhập size và màu.');
      return;
    }
    const payload = {
      sku: form.sku.trim() || null,
      barcode: form.barcode.trim() || null,
      gender: form.gender,
      size: form.size.trim(),
      color: form.color.trim(),
      priceOverride: toNumberOrNull(form.priceOverride),
      weightG: toNumberOrNull(form.weightG),
    };
    if (!variantId) payload.initialStock = toNumberOrNull(form.initialStock);

    setSaving(true);
    setFormError('');
    try {
      if (variantId) {
        await adminProductApi.updateVariant(variantId, payload);
      } else {
        await adminProductApi.addVariant(productId, payload);
      }
      setEditing(null);
      onNotice({ type: 'success', text: variantId ? 'Đã cập nhật biến thể.' : 'Đã thêm biến thể.' });
      await onChanged();
    } catch (err) {
      setFormError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const saveStock = async (event) => {
    event.preventDefault();
    const quantity = Number(stockEditing.stockQuantity);
    if (!stockEditing.storeId) {
      setFormError('Vui lòng chọn kho.');
      return;
    }
    if (!Number.isInteger(quantity) || quantity < 0) {
      setFormError('Số lượng tồn phải là số nguyên không âm.');
      return;
    }
    setSaving(true);
    setFormError('');
    try {
      await adminProductApi.updateInventory({
        storeId: Number(stockEditing.storeId),
        variantId: stockEditing.variant.variantId,
        stockQuantity: quantity,
        shelfLocation: stockEditing.shelfLocation.trim() || null,
      });
      setStockEditing(null);
      onNotice({ type: 'success', text: `Đã cập nhật tồn kho ${stockEditing.variant.sku}.` });
      await onChanged();
    } catch (err) {
      setFormError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const toggleStatus = async (variant) => {
    setBusyId(variant.variantId);
    try {
      await adminProductApi.updateVariantStatus(variant.variantId, !variant.isActive);
      onNotice({ type: 'success', text: `${variant.isActive ? 'Đã ngừng bán' : 'Đã mở bán'} biến thể ${variant.sku}.` });
      await onChanged();
    } catch (err) {
      onNotice({ type: 'error', text: err.message });
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-6">
      <div className="flex items-center justify-between mb-5">
        <div>
          <h3 className="text-lg font-semibold text-gray-900">Biến thể & tồn kho</h3>
          <p className="text-xs text-gray-500">Ngừng bán thay vì xóa; tồn kho 0 nghĩa là hết hàng.</p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="px-3 py-2 rounded-xl bg-primary-600 text-white text-sm font-medium flex items-center gap-1 hover:bg-primary-700"
        >
          <Plus className="w-4 h-4" /> Thêm biến thể
        </button>
      </div>

      {variants.length === 0 ? (
        <p className="py-8 text-center text-sm text-gray-500 border border-dashed border-gray-200 rounded-xl">
          Sản phẩm chưa có biến thể nên chưa thể bán. Hãy thêm ít nhất một biến thể.
        </p>
      ) : (
        <div className="overflow-x-auto border border-gray-100 rounded-xl">
          <table className="w-full text-sm text-left whitespace-nowrap">
            <thead className="bg-gray-50 text-gray-500">
              <tr>
                <th className="px-4 py-3 font-medium">SKU</th>
                <th className="px-4 py-3 font-medium">Size / Màu</th>
                <th className="px-4 py-3 font-medium">Giới tính</th>
                <th className="px-4 py-3 font-medium">Giá bán</th>
                <th className="px-4 py-3 font-medium">Tồn</th>
                <th className="px-4 py-3 font-medium">Trạng thái</th>
                <th className="px-4 py-3" />
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {variants.map((variant) => (
                <tr key={variant.variantId} className={variant.isActive ? '' : 'bg-gray-50/60'}>
                  <td className="px-4 py-3 font-mono text-xs text-gray-700">{variant.sku}</td>
                  <td className="px-4 py-3">{variant.size} / {variant.color}</td>
                  <td className="px-4 py-3">{GENDER_LABELS[variant.gender] || variant.gender}</td>
                  <td className="px-4 py-3">
                    {formatCurrency(variant.price)}
                    {variant.priceOverride == null && <span className="text-xs text-gray-400"> (giá gốc)</span>}
                  </td>
                  <td className={`px-4 py-3 font-medium ${variant.stockQuantity > 0 ? 'text-gray-900' : 'text-red-600'}`}>
                    {variant.stockQuantity}
                  </td>
                  <td className="px-4 py-3">
                    <StatusBadge active={variant.isActive} inactiveText="Ngừng bán" />
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex justify-end gap-1 text-gray-400">
                      <button type="button" onClick={() => openStock(variant)} className="p-1 hover:text-primary-600" title="Cập nhật tồn kho" aria-label={`Tồn kho ${variant.sku}`}>
                        <Boxes className="w-4 h-4" />
                      </button>
                      <button type="button" onClick={() => openEdit(variant)} className="p-1 hover:text-primary-600" title="Sửa biến thể" aria-label={`Sửa ${variant.sku}`}>
                        <Edit className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        disabled={busyId === variant.variantId}
                        onClick={() => toggleStatus(variant)}
                        className={`p-1 ${variant.isActive ? 'hover:text-red-600' : 'hover:text-green-600'}`}
                        title={variant.isActive ? 'Ngừng bán' : 'Mở bán lại'}
                        aria-label={variant.isActive ? `Ngừng bán ${variant.sku}` : `Mở bán ${variant.sku}`}
                      >
                        {busyId === variant.variantId ? <Loader2 className="w-4 h-4 animate-spin" />
                          : variant.isActive ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {editing && (
        <Modal title={editing.variantId ? 'Sửa biến thể' : 'Thêm biến thể'} onClose={() => !saving && setEditing(null)}>
          <form onSubmit={saveVariant} className="space-y-4">
            {formError && <p className="text-sm text-red-600 bg-red-50 rounded-lg p-2">{formError}</p>}
            <div className="grid grid-cols-2 gap-4">
              <label className="block text-sm">
                <span className="text-gray-700 font-medium">Size *</span>
                <input value={editing.form.size} onChange={(e) => updateForm('size', e.target.value)} className={`${inputClass} mt-1`} placeholder="M" />
              </label>
              <label className="block text-sm">
                <span className="text-gray-700 font-medium">Màu *</span>
                <input value={editing.form.color} onChange={(e) => updateForm('color', e.target.value)} className={`${inputClass} mt-1`} placeholder="Trắng" />
              </label>
              <label className="block text-sm">
                <span className="text-gray-700 font-medium">Giới tính *</span>
                <select value={editing.form.gender} onChange={(e) => updateForm('gender', e.target.value)} className={`${inputClass} mt-1`}>
                  {GENDER_OPTIONS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
                </select>
              </label>
              <label className="block text-sm">
                <span className="text-gray-700 font-medium">Khối lượng (g)</span>
                <input type="number" min="1" value={editing.form.weightG} onChange={(e) => updateForm('weightG', e.target.value)} className={`${inputClass} mt-1`} />
              </label>
              <label className="block text-sm">
                <span className="text-gray-700 font-medium">SKU</span>
                <input value={editing.form.sku} onChange={(e) => updateForm('sku', e.target.value)} className={`${inputClass} mt-1`} placeholder="Để trống để tự tạo" />
              </label>
              <label className="block text-sm">
                <span className="text-gray-700 font-medium">Mã vạch</span>
                <input value={editing.form.barcode} onChange={(e) => updateForm('barcode', e.target.value)} className={`${inputClass} mt-1`} />
              </label>
              <label className="block text-sm col-span-2">
                <span className="text-gray-700 font-medium">Giá riêng (₫)</span>
                <input
                  type="number"
                  min="0"
                  value={editing.form.priceOverride}
                  onChange={(e) => updateForm('priceOverride', e.target.value)}
                  className={`${inputClass} mt-1`}
                  placeholder={`Để trống = giá gốc ${formatCurrency(priceBase)}`}
                />
              </label>
              {!editing.variantId && (
                <label className="block text-sm col-span-2">
                  <span className="text-gray-700 font-medium">Tồn kho ban đầu (kho tổng)</span>
                  <input type="number" min="0" value={editing.form.initialStock} onChange={(e) => updateForm('initialStock', e.target.value)} className={`${inputClass} mt-1`} />
                </label>
              )}
            </div>
            <div className="flex justify-end gap-3 pt-2">
              <button type="button" onClick={() => setEditing(null)} disabled={saving} className="px-4 py-2 rounded-xl border border-gray-200 text-sm text-gray-600">
                Hủy
              </button>
              <button type="submit" disabled={saving} className="px-4 py-2 rounded-xl bg-primary-600 text-white text-sm font-medium flex items-center gap-2 disabled:opacity-60">
                {saving && <Loader2 className="w-4 h-4 animate-spin" />} Lưu biến thể
              </button>
            </div>
          </form>
        </Modal>
      )}

      {stockEditing && (
        <Modal title={`Tồn kho ${stockEditing.variant.sku}`} onClose={() => !saving && setStockEditing(null)}>
          <form onSubmit={saveStock} className="space-y-4">
            {formError && <p className="text-sm text-red-600 bg-red-50 rounded-lg p-2">{formError}</p>}
            {stockEditing.variant.inventories?.length > 0 && (
              <ul className="text-sm text-gray-600 bg-gray-50 rounded-xl p-3 space-y-1">
                {stockEditing.variant.inventories.map((row) => (
                  <li key={row.inventoryId} className="flex justify-between">
                    <span>{row.storeName || `Kho #${row.storeId}`}</span>
                    <span className="font-medium">{row.stockQuantity}</span>
                  </li>
                ))}
              </ul>
            )}
            {stores.length === 0 ? (
              <p className="text-sm text-red-600">Chưa có cửa hàng/kho đang hoạt động.</p>
            ) : (
              <>
                <label className="block text-sm">
                  <span className="text-gray-700 font-medium">Cửa hàng / kho</span>
                  <select value={stockEditing.storeId} onChange={(e) => changeStockStore(e.target.value)} className={`${inputClass} mt-1`}>
                    {stores.map((store) => (
                      <option key={store.storeId} value={store.storeId}>
                        {store.storeName}{store.isWarehouse ? ' (kho)' : ''}
                      </option>
                    ))}
                  </select>
                </label>
                <div className="grid grid-cols-2 gap-4">
                  <label className="block text-sm">
                    <span className="text-gray-700 font-medium">Số lượng tồn</span>
                    <input
                      type="number"
                      min="0"
                      value={stockEditing.stockQuantity}
                      onChange={(e) => setStockEditing((previous) => ({ ...previous, stockQuantity: e.target.value }))}
                      className={`${inputClass} mt-1`}
                    />
                  </label>
                  <label className="block text-sm">
                    <span className="text-gray-700 font-medium">Vị trí kệ</span>
                    <input
                      value={stockEditing.shelfLocation}
                      onChange={(e) => setStockEditing((previous) => ({ ...previous, shelfLocation: e.target.value }))}
                      className={`${inputClass} mt-1`}
                    />
                  </label>
                </div>
              </>
            )}
            <div className="flex justify-end gap-3 pt-2">
              <button type="button" onClick={() => setStockEditing(null)} disabled={saving} className="px-4 py-2 rounded-xl border border-gray-200 text-sm text-gray-600">
                Hủy
              </button>
              <button type="submit" disabled={saving || stores.length === 0} className="px-4 py-2 rounded-xl bg-primary-600 text-white text-sm font-medium flex items-center gap-2 disabled:opacity-60">
                {saving && <Loader2 className="w-4 h-4 animate-spin" />} Lưu tồn kho
              </button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
};

export default ProductVariantsSection;
