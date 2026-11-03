import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Plus, Trash2, RotateCcw, History, PackagePlus, Loader2, Info } from 'lucide-react';
import { adminProductApi } from '../../../services/adminApi';
import { inventoryApi } from '../../../services/storeApi';
import formatCurrency from '../../../utils/formatCurrency';
import StatusBadge from '../../../components/admin/StatusBadge';
import Modal from '../../../components/ui/Modal';
import { MoneyInput } from '../../../components/ui/NumberInput';
import useAttributeOptions from '../../../hooks/useAttributeOptions';
import useProductStatusChange from '../../../hooks/useProductStatusChange';
import useToast from '../../../hooks/useToast';
import useConfirm from '../../../hooks/useConfirm';
import { saveConfirmingLoss } from '../../../utils/belowCost';
import useUnsavedChanges, { isDirty } from '../../../hooks/useUnsavedChanges';
import { CHECK_FIELDS_MESSAGE } from '../../../services/apiClient';
import colorSwatch from '../../../utils/colorSwatch';
import useColorCatalog from '../../../hooks/useColorCatalog';
import ProductImportModal from './ProductImportModal';
import { genderSuffix, inputClass, marginOf } from './productFormOptions';

// priceOverride is a number (null = empty)
const EMPTY_VARIANT = { color: '', sizes: [], priceOverride: null };
const sameText = (a, b) => (a || '').trim().toLowerCase() === (b || '').trim().toLowerCase();
const chipClass = (on) => `inline-flex items-center justify-center gap-2 min-w-12 h-10 px-3.5 rounded-lg border text-sm ${on ? 'border-primary-600 bg-primary-50 text-primary-700 font-semibold' : 'border-gray-200 bg-white text-gray-700 hover:border-primary-300'}`;

const RESERVED_HELP = 'Đang giữ cho các đơn online chờ xác nhận. Hàng chỉ bị trừ khi đơn được xác nhận.';
const AVAILABLE_HELP = 'Có thể bán = Số lượng − Đang giữ: số khách còn đặt online được.';
const stockClass = (stock) => (stock === 0 ? 'text-red-600' : stock <= 5 ? 'text-amber-600' : 'text-gray-900');
const overrideOf = (variant) => (variant.priceOverride == null ? null : Number(variant.priceOverride));

/**
 * Variants of an existing product. The SKU is generated and never changes; size and colour are fixed after the creation.
 * The sale price of a line is edited in the table (empty = the general price, old invoices keep theirs). Stock is read only:
 * "Nhập kho" opens a stock receipt here, on the product page.
 */
const ProductVariantsSection = ({ product, onChanged, onShowHistory }) => {
  useColorCatalog(); // swatches use the colour codes of "Size & màu sắc"
  const { productId, productCode, productName, priceBase, isActive: productActive } = product;
  const variants = product.variants || [];
  const [adding, setAdding] = useState(null); // { form, initial }
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');
  const [importing, setImporting] = useState(false);
  const [prices, setPrices] = useState({}); // variantId → price being typed
  const toast = useToast();
  const confirm = useConfirm();
  const changeStatus = useProductStatusChange();
  const attributes = useAttributeOptions(); // sizes and colours to choose from ("Size & màu sắc")
  const { guardClose, release } = useUnsavedChanges(isDirty(adding?.form, adding?.initial));
  const closeForm = guardClose(() => setAdding(null));

  const openForm = () => {
    setFormError('');
    const form = { ...EMPTY_VARIANT };
    setAdding({ form, initial: form });
  };

  /** Sizes of the list this colour does not have yet on this product (a discontinued variant still has it). */
  const missingSizes = (color) => attributes.activeSizes.filter((size) => !variants.some((variant) => sameText(variant.size, size.name) && sameText(variant.color, color)));
  const selectableColors = attributes.activeColors.filter((color) => missingSizes(color.name).length > 0);

  const updateForm = (changes) => {
    setAdding((previous) => ({ ...previous, form: { ...previous.form, ...changes } }));
    setFormError('');
  };

  const toggleSize = (size) => updateForm({ sizes: adding.form.sizes.includes(size)
    ? adding.form.sizes.filter((item) => item !== size)
    : [...adding.form.sizes, size] });

  const saveVariants = async (thenImport) => {
    const { form } = adding;
    const invalid = (message) => {
      setFormError(message);
      toast.error(CHECK_FIELDS_MESSAGE);
    };
    if (!form.color || form.sizes.length === 0) return invalid('Vui lòng chọn màu và ít nhất một size.');
    if (form.priceOverride != null && form.priceOverride < 0) return invalid('Giá riêng không được âm.');
    setSaving(true);
    try {
      const saved = await adminProductApi.addVariants(productId, form);
      release();
      setAdding(null);
      toast.success(`Đã thêm ${saved.length} biến thể${thenImport ? '' : ' (số lượng 0, hãy nhập kho để bán)'}`);
      await onChanged();
      if (thenImport) setImporting(true);
    } catch (err) {
      setFormError(err.message);
    } finally {
      setSaving(false);
    }
  };

  /** Saved when the field is left: only when it changed, a price under the cost asks to confirm. */
  const savePrice = async (variant) => {
    const typed = prices[variant.variantId];
    const clear = () => setPrices(({ [variant.variantId]: _done, ...rest }) => rest);
    if (typed === undefined || typed === overrideOf(variant)) {
      clear();
      return;
    }
    try {
      const saved = await saveConfirmingLoss((confirmBelowCost) => adminProductApi.updateVariant(variant.variantId,
        { gender: variant.gender, size: variant.size, color: variant.color, priceOverride: typed, confirmBelowCost },
        confirmBelowCost ? undefined : { silent: true }), confirm);
      if (saved) {
        toast.success(`Đã lưu giá ${saved.sku}. Giá mới không làm thay đổi hoá đơn cũ.`);
        await onChanged();
      }
    } catch (err) {
      toast.error(err.message);
    } finally {
      clear();
    }
  };

  const saveImport = async ({ declaredQuantity, supplierName, note, lines }) => {
    const created = await inventoryApi.createDocument({
      type: 'import', declaredQuantity, supplierName, note,
      // the price was typed with the product: a receipt buys at the variant's own cost, so the cost stays as it is
      lines: lines.map(({ key, quantity }) => ({ variantId: key, quantity, unitCost: variants.find((variant) => variant.variantId === key)?.costPrice })),
    });
    setImporting(false);
    toast.success(`Đã lập phiếu ${created.document.documentCode}`);
    await onChanged();
  };

  const toggleStatus = async (variant) => {
    const changed = await changeStatus({ kind: 'variant', id: variant.variantId, code: variant.sku,
      name: `${variant.size} / ${variant.color}${genderSuffix(variant.gender)}`, isActive: variant.isActive });
    if (changed) await onChanged();
  };

  const canImport = productActive && variants.some((variant) => variant.isActive);

  return (
    <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-6">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
        <div className="flex-1 min-w-[16rem]">
          <h3 className="text-lg font-semibold text-gray-900">Biến thể & số lượng</h3>
          <p className="text-xs text-gray-500">ID biến thể = SKU tự sinh, không sửa được. Giá bán sửa trực tiếp ở từng dòng; để trống = theo giá chung.</p>
        </div>
        <button type="button" onClick={() => setImporting(true)} disabled={!canImport}
          title={canImport ? 'Lập phiếu nhập hàng' : 'Sản phẩm chưa có biến thể đang bán'}
          className="px-3 py-2 rounded-xl border border-primary-600 text-primary-600 text-sm font-medium flex items-center gap-1 hover:bg-primary-50 disabled:opacity-40">
          <PackagePlus className="w-4 h-4" /> Nhập kho
        </button>
        <button type="button" onClick={openForm} disabled={!productActive}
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
                <th className="px-3 py-3 font-medium" title="Giá vốn = bình quân các lần nhập hàng">Giá vốn</th>
                <th className="px-3 py-3 font-medium">Giá bán</th>
                <th className="px-3 py-3 font-medium">Lãi</th>
                <th className="px-3 py-3 font-medium text-right">Số lượng</th>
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
                const typing = prices[variant.variantId] !== undefined;
                const override = typing ? prices[variant.variantId] : overrideOf(variant);
                const price = override ?? priceBase;
                const margin = variant.costPrice == null ? null : marginOf(price, variant.costPrice);
                return (
                  <tr key={variant.variantId} className={variant.isActive ? '' : 'bg-gray-50/60'}>
                    <td className="px-3 py-3 font-mono text-xs text-gray-700 whitespace-nowrap">{variant.sku}</td>
                    <td className="px-3 py-3 whitespace-nowrap">
                      <span className="inline-flex items-center gap-2">
                        <span className="w-3.5 h-3.5 rounded-full border border-gray-300 keep-round" style={{ backgroundColor: colorSwatch(variant.color) }} aria-hidden="true" />
                        {variant.size} / {variant.color}{genderSuffix(variant.gender)}
                      </span>
                    </td>
                    <td className="px-3 py-3 whitespace-nowrap">
                      {variant.costPrice == null
                        ? <span className="text-xs text-gray-400">Chưa nhập kho</span>
                        : <span className="text-gray-700">{formatCurrency(variant.costPrice)}</span>}
                    </td>
                    <td className="px-3 py-2">
                      <MoneyInput value={override} min={0} disabled={!variant.isActive} label={`Giá bán ${variant.sku}`} aria-label={`Giá bán ${variant.sku}`}
                        placeholder={new Intl.NumberFormat('vi-VN').format(Number(priceBase))} arrows={false}
                        onValueChange={(value) => setPrices((current) => ({ ...current, [variant.variantId]: value }))}
                        onBlur={() => savePrice(variant)} onEnter={(event) => event.target.blur()}
                        className="w-32 px-2 py-1.5 border border-gray-200 rounded-lg font-semibold" />
                      <span className="block mt-0.5 text-[11px] text-gray-500">{override == null ? 'Theo giá chung' : 'Giá riêng'}</span>
                    </td>
                    <td className={`px-3 py-3 whitespace-nowrap text-xs font-semibold ${margin == null ? 'text-gray-400' : margin.loss ? 'text-red-600' : 'text-green-600'}`}>
                      {margin == null ? '—' : margin.text}
                    </td>
                    <td className={`px-3 py-3 text-right font-semibold ${stockClass(variant.stockQuantity)}`}>{variant.stockQuantity}</td>
                    <td className="px-3 py-3 text-right text-gray-600">{variant.reservedQuantity > 0 ? variant.reservedQuantity : '—'}</td>
                    <td className="px-3 py-3 text-right font-semibold text-gray-900">{variant.availableQuantity ?? variant.stockQuantity}</td>
                    <td className="px-3 py-3"><StatusBadge active={variant.isActive} activeText="Đang bán" inactiveText="Ngừng KD" /></td>
                    <td className="px-3 py-3">
                      <div className="flex justify-end gap-1 text-gray-400">
                        <button type="button" onClick={() => onShowHistory(variant.variantId)} className="p-1.5 hover:text-primary-600" title="Lịch sử xuất nhập" aria-label={`Lịch sử xuất nhập ${variant.sku}`}>
                          <History className="w-4 h-4" />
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

      {importing && (
        <ProductImportModal productName={productName} productCode={productCode} onClose={() => setImporting(false)} onSave={saveImport}
          rows={variants.filter((variant) => variant.isActive).map((variant) => ({
            key: variant.variantId, sku: variant.sku, label: `${variant.size} / ${variant.color}${genderSuffix(variant.gender)}`, stock: variant.stockQuantity,
          }))} />
      )}

      <Modal open={Boolean(adding)} size="md" onClose={closeForm} closeDisabled={saving} title="Thêm biến thể"
        footer={(
          <>
            <button type="button" onClick={closeForm} disabled={saving} className="px-4 py-2 rounded-xl border border-gray-200 text-sm text-gray-600">Hủy</button>
            <button type="button" onClick={() => saveVariants(false)} disabled={saving} className="px-4 py-2 rounded-xl border border-primary-600 text-primary-600 text-sm font-medium flex items-center gap-2 disabled:opacity-60">
              {saving && <Loader2 className="w-4 h-4 animate-spin" />} Lưu biến thể
            </button>
            <button type="button" onClick={() => saveVariants(true)} disabled={saving} className="px-4 py-2 rounded-xl bg-primary-600 text-white text-sm font-medium flex items-center gap-2 disabled:opacity-60">
              Lưu & nhập kho
            </button>
          </>
        )}>
        {adding && (
          <div className="space-y-4 text-sm">
            {formError && <p className="text-red-600 bg-red-50 rounded-lg p-2">{formError}</p>}
            <p className="rounded-lg bg-gray-50 px-3 py-2.5 text-gray-600">
              Chỉ hiện size và màu <strong>chưa có</strong>.{variants.length > 0 && <> Đã có: {variants.map((variant) => `${variant.size}/${variant.color}`).join(', ')}.</>}
            </p>
            <div>
              <p className="font-semibold text-gray-800 mb-2">1. Chọn màu <span className="text-primary-600">*</span></p>
              {selectableColors.length === 0 && !attributes.loading && <p className="text-amber-700">Sản phẩm đã có đủ mọi tổ hợp size và màu đang dùng.</p>}
              <div className="flex flex-wrap gap-2">
                {selectableColors.map((color) => (
                  <button key={color.colorId} type="button" aria-pressed={sameText(adding.form.color, color.name)}
                    onClick={() => updateForm({ color: color.name, sizes: [] })}
                    className={chipClass(sameText(adding.form.color, color.name))}>
                    <span className="w-3.5 h-3.5 rounded-full border border-gray-300 keep-round" style={{ backgroundColor: color.hexCode }} aria-hidden="true" />
                    {color.name}
                  </button>
                ))}
              </div>
            </div>
            {adding.form.color && (
              <div>
                <p className="font-semibold text-gray-800 mb-2">2. Chọn size còn thiếu của màu {adding.form.color} <span className="text-primary-600">*</span></p>
                <div className="flex flex-wrap gap-2">
                  {missingSizes(adding.form.color).map((size) => (
                    <button key={size.sizeId} type="button" aria-pressed={adding.form.sizes.includes(size.name)} onClick={() => toggleSize(size.name)}
                      className={chipClass(adding.form.sizes.includes(size.name))}>{size.name}</button>
                  ))}
                </div>
                <p className="mt-2 text-xs text-gray-500">Chọn được nhiều size. Sẽ tạo: <strong className="text-gray-900">{adding.form.sizes.length ? adding.form.sizes.map((size) => `${size}/${adding.form.color}`).join(', ') : 'chưa chọn size'}</strong></p>
              </div>
            )}
            <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-gray-500">
              Chưa có size hoặc màu cần dùng?
              <Link to="/admin/product-attributes" target="_blank" rel="noopener" className="font-medium text-primary-600 hover:underline">Thêm trong "Size & màu sắc"</Link>
              <button type="button" onClick={attributes.reload} disabled={attributes.loading}
                className="font-medium text-gray-600 hover:text-primary-600 disabled:opacity-50">Tải lại danh sách</button>
            </p>
            <label className="block">
              <span className="text-gray-700 font-medium">Giá bán riêng (₫)</span>
              <MoneyInput value={adding.form.priceOverride} onValueChange={(value) => updateForm({ priceOverride: value })} min={0}
                label="Giá riêng" className={`${inputClass} mt-1`} placeholder={`Để trống = giá chung ${formatCurrency(priceBase)}`} />
              <span className="text-xs text-gray-500">Giá gốc nhập khi nhập kho. Đổi giá không ảnh hưởng hoá đơn cũ.</span>
            </label>
            <p className="text-xs text-gray-500">ID (SKU) tự sinh: {productCode}-{'{MÀU}'}-{'{SIZE}'}. Biến thể mới có số lượng 0.</p>
          </div>
        )}
      </Modal>
    </div>
  );
};

export default ProductVariantsSection;
