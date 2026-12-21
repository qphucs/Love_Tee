import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Plus, History, PackagePlus, Loader2, QrCode, ChevronDown, Search, X } from 'lucide-react';
import ProductQrModal from './ProductQrModal';
import { adminProductApi } from '../../../services/adminApi';
import { inventoryApi } from '../../../services/storeApi';
import formatCurrency from '../../../utils/formatCurrency';
import { percentOff } from '../../../utils/priceDisplay';
import { CellStack, Switch } from '../../../components/ui';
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
import { ColorImagesWindow, ColorThumb } from './ColorImages';
import { DEFAULT_GENDER, GENDER_LABELS, genderSuffix, inputClass, marginOf } from './productFormOptions';

// priceOverride is a number (null = empty)
const EMPTY_VARIANT = { colors: [], sizes: [], priceOverride: null };
const sameText = (a, b) => (a || '').trim().toLowerCase() === (b || '').trim().toLowerCase();
const chipClass = (on) => `inline-flex items-center justify-center gap-2 min-w-12 h-10 px-3.5 rounded-lg border text-sm ${on ? 'border-primary-600 bg-primary-50 text-primary-700 font-semibold' : 'border-gray-200 bg-white text-gray-700 hover:border-primary-300'}`;

/**
 * Colour picker as a combobox: the chosen colours stay as chips, the list (searchable, with checkboxes) opens on
 * demand, so a long colour catalogue never floods the form.
 */
const ColorCombobox = ({ colors, selected, onToggle, onClear }) => {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const box = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    const close = (event) => { if (box.current && !box.current.contains(event.target)) setOpen(false); };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [open]);
  const text = query.trim().toLowerCase();
  const shown = colors.filter((color) => !text || color.name.toLowerCase().includes(text));
  const hexOf = (name) => colors.find((color) => color.name === name)?.hexCode;
  return (
    <div ref={box} className="relative">
      <div role="button" tabIndex={0} aria-haspopup="listbox" aria-expanded={open} onClick={() => setOpen((value) => !value)}
        onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); setOpen((value) => !value); } }}
        className={`min-h-11 w-full flex flex-wrap items-center gap-1.5 rounded-xl border bg-white px-3 py-2 text-left cursor-pointer ${open ? 'border-primary-400 ring-2 ring-primary-100' : 'border-gray-200 hover:border-primary-300'}`}>
        {selected.length === 0 && <span className="text-gray-400">Chọn màu…</span>}
        {selected.map((name) => (
          <span key={name} className="inline-flex items-center gap-1.5 rounded-full bg-primary-50 border border-primary-200 pl-2 pr-1 py-0.5 text-xs font-semibold text-primary-700">
            <span className="w-3 h-3 rounded-full border border-gray-300" style={{ backgroundColor: hexOf(name) }} aria-hidden="true" />
            {name}
            <button type="button" aria-label={`Bỏ màu ${name}`} onClick={(event) => { event.stopPropagation(); onToggle(name); }}
              className="rounded-full p-0.5 hover:bg-primary-100"><X className="w-3 h-3" /></button>
          </span>
        ))}
        <span className="ml-auto flex items-center gap-1 text-gray-400">
          {selected.length > 0 && (
            <button type="button" onClick={(event) => { event.stopPropagation(); onClear(); }} className="text-xs hover:text-red-600">Bỏ hết</button>
          )}
          <ChevronDown className={`w-4 h-4 transition-transform ${open ? 'rotate-180' : ''}`} />
        </span>
      </div>
      {open && (
        <div className="absolute z-20 mt-1 w-full rounded-xl border border-gray-200 bg-white shadow-lg">
          <div className="flex items-center gap-2 border-b border-gray-100 px-3 py-2">
            <Search className="w-4 h-4 text-gray-400" />
            <input autoFocus value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Tìm màu…"
              className="w-full bg-transparent text-sm outline-none" />
          </div>
          <ul role="listbox" aria-multiselectable="true" className="max-h-60 overflow-y-auto py-1">
            {shown.length === 0 && <li className="px-3 py-2 text-xs text-gray-400">Không có màu phù hợp.</li>}
            {shown.map((color) => {
              const on = selected.includes(color.name);
              return (
                <li key={color.colorId} role="option" aria-selected={on}>
                  <label className={`flex items-center gap-2.5 px-3 py-2 cursor-pointer hover:bg-gray-50 ${on ? 'bg-primary-50/60' : ''}`}>
                    <input type="checkbox" checked={on} onChange={() => onToggle(color.name)} className="rounded text-primary-600" />
                    <span className="w-4 h-4 rounded-full border border-gray-300" style={{ backgroundColor: color.hexCode }} aria-hidden="true" />
                    <span className={on ? 'font-semibold text-primary-700' : 'text-gray-700'}>{color.name}</span>
                  </label>
                </li>
              );
            })}
          </ul>
          <p className="border-t border-gray-100 px-3 py-1.5 text-[11px] text-gray-500">Đã chọn {selected.length} màu</p>
        </div>
      )}
    </div>
  );
};

const AVAILABLE_HELP = 'Có thể bán = Số lượng − Đang giữ: số khách còn đặt online được.';
const LOW_STOCK = 3;
const availableOf = (variant) => variant.availableQuantity ?? variant.stockQuantity;
const priceInputId = (variant) => `variant-price-${variant.variantId}`;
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
  const location = useLocation();
  const navigate = useNavigate();
  // right after creating the product the QR tags open once; the flag is cleared so a reload does not reopen them
  const [qrOpen, setQrOpen] = useState(Boolean(location.state?.showQr));
  useEffect(() => {
    if (location.state?.showQr) navigate(location.pathname + location.search, { replace: true, state: null });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const [prices, setPrices] = useState({}); // variantId → price being typed
  const [colorWindow, setColorWindow] = useState(null); // colour whose images are open
  const colorImagesOf = (color) => (product.colorImages || []).find((item) => sameText(item.color, color))?.images || [];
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
  /** Sizes still missing for at least one of the chosen colours. */
  const sizesToOffer = (colors) => attributes.activeSizes.filter((size) => colors.some((color) => missingSizes(color).some((item) => item.sizeId === size.sizeId)));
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
    if (form.colors.length === 0 || form.sizes.length === 0) return invalid('Vui lòng chọn ít nhất một màu và một size.');
    if (form.priceOverride != null && form.priceOverride < 0) return invalid('Giá riêng không được âm.');
    setSaving(true);
    try {
      const saved = [];
      for (const color of form.colors) {
        const sizes = form.sizes.filter((size) => missingSizes(color).some((item) => sameText(item.name, size)));
        if (sizes.length) saved.push(...await adminProductApi.addVariants(productId, { color, sizes, priceOverride: form.priceOverride }));
      }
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

  const saveImport = async ({ declaredQuantity, supplierName, note, lines, unitCost }) => {
    const created = await inventoryApi.createDocument({
      type: 'import', declaredQuantity, supplierName, note,
      // one purchase price for the whole receipt
      lines: lines.map(({ key, quantity }) => ({ variantId: key, quantity, unitCost })),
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
        </div>
        <button type="button" onClick={() => setQrOpen(true)} disabled={variants.length === 0} title="Xem và in tem QR của các biến thể"
          className="px-3 py-2 rounded-xl border border-gray-200 text-gray-700 text-sm font-medium flex items-center gap-1 hover:bg-gray-50 disabled:opacity-40">
          <QrCode className="w-4 h-4" /> Mã QR
        </button>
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
        <>
        <div className="overflow-x-auto [contain:paint] rounded-xl border border-gray-100">
          <table className="w-full min-w-[960px] table-fixed text-sm text-left">
            <colgroup>
              <col className="w-12" /><col className="w-[24%]" /><col className="w-[19%]" /><col className="w-[11%]" /><col className="w-[9%]" /><col className="w-[8%]" /><col className="w-[10%]" /><col className="w-[8%]" /><col className="w-24" />
            </colgroup>
            <thead className="bg-gray-50 text-gray-500 whitespace-nowrap">
              <tr>
                <th className="px-3 py-3 font-medium">STT</th>
                <th className="px-3 py-3 font-medium">Biến thể</th>
                <th className="px-3 py-3 font-medium">Giá bán</th>
                <th className="px-3 py-3 font-medium text-right">Giá vốn</th>
                <th className="px-3 py-3 font-medium text-right">Lãi / cái</th>
                <th className="px-3 py-3 font-medium text-right">Tồn</th>
                <th className="px-3 py-3 font-medium text-right" title={AVAILABLE_HELP}>Có thể bán</th>
                <th className="px-3 py-3 font-medium">Đang bán</th>
                <th className="px-2 py-3"><span className="sr-only">Thao tác</span></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {variants.map((variant, index) => {
                const typing = prices[variant.variantId] !== undefined;
                const override = typing ? prices[variant.variantId] : overrideOf(variant);
                const available = availableOf(variant);
                const label = `${variant.color} · ${variant.size}`;
                const gender = variant.gender && variant.gender !== DEFAULT_GENDER ? (GENDER_LABELS[variant.gender] || variant.gender) : null;
                const availableNote = available <= 0
                  ? <span className="font-semibold text-red-600">Hết hàng</span>
                  : available <= LOW_STOCK ? <span className="font-semibold text-amber-600">Sắp hết</span> : null;
                // price = what the shop charges now (sale applied); originalPrice = price override or the base price
                const saleOff = percentOff(variant.originalPrice, variant.price);
                const margin = variant.costPrice == null ? null : marginOf(variant.price ?? override ?? priceBase, variant.costPrice); // margin at the price charged now
                return (
                  <tr key={variant.variantId} className={`transition-colors hover:bg-warm-50/70 ${variant.isActive ? '' : 'opacity-70'}`}>
                    <td className="px-3 py-3 text-warm-500 tabular-nums">{index + 1}</td>
                    <td className="px-3 py-3">
                      <div className="flex min-w-0 items-center gap-2.5">
                        <ColorThumb color={variant.color} swatch={colorSwatch(variant.color)} images={colorImagesOf(variant.color)}
                          onClick={() => setColorWindow(variant.color)} />
                        <CellStack
                          primary={(
                            <span className="font-medium">
                              {label}
                              {gender && <span className="ml-1.5 rounded-full bg-warm-100 px-2 py-0.5 text-[11px] font-semibold text-warm-700">{gender}</span>}
                            </span>
                          )}
                          secondary={<span className="font-mono">{variant.sku}</span>} />
                      </div>
                    </td>
                    <td className="px-3 py-2">
                      <MoneyInput id={priceInputId(variant)} value={override} min={0} disabled={!variant.isActive} label={`Giá bán ${variant.sku}`} aria-label={`Giá bán ${variant.sku}`}
                        placeholder={new Intl.NumberFormat('vi-VN').format(Number(priceBase))} arrows={false}
                        onValueChange={(value) => setPrices((current) => ({ ...current, [variant.variantId]: value }))}
                        onBlur={() => savePrice(variant)} onEnter={(event) => event.target.blur()}
                        className="w-full max-w-36 px-2 py-1.5 border border-gray-200 rounded-lg font-semibold tabular-nums" />
                      {override != null && <span className="mt-0.5 block text-xs text-warm-500">Giá riêng</span>}
                      {saleOff > 0 && (
                        <span className="mt-0.5 block text-xs font-medium text-primary-700">
                          Đang bán {formatCurrency(variant.price)} (−{saleOff}%)
                        </span>
                      )}
                    </td>
                    <td className="px-3 py-3 text-right tabular-nums whitespace-nowrap">{variant.costPrice == null ? <span className="text-xs text-warm-400">Chưa nhập</span> : formatCurrency(variant.costPrice)}</td>
                    <td className="px-3 py-3 text-right tabular-nums whitespace-nowrap">{margin == null ? '—' : <span title={margin.text} className={margin.loss ? 'text-red-600' : 'text-green-600'}>{margin.loss ? '−' : '+'}{margin.text.match(/\((\d+%)\)/)[1]}</span>}</td>
                    <td className="px-3 py-3 text-right tabular-nums">{variant.stockQuantity ?? 0}</td>
                    <td className="px-3 py-3">
                      <CellStack align="right"
                        primary={<span className={`font-semibold ${available <= 0 ? 'text-red-600' : ''}`}>{available}</span>}
                        secondary={<>{availableNote}{availableNote && variant.reservedQuantity > 0 && ' · '}{variant.reservedQuantity > 0 && `Giữ ${variant.reservedQuantity}`}</>} />
                    </td>
                    <td className="px-3 py-3">
                      <Switch checked={Boolean(variant.isActive)} size="sm" disabled={!variant.isActive && !productActive}
                        onChange={() => toggleStatus(variant)}
                        aria-label={variant.isActive ? `Ngừng kinh doanh ${variant.sku}` : `Mở bán lại ${variant.sku}`}
                        title={!variant.isActive && !productActive ? 'Sản phẩm đang ngừng kinh doanh' : undefined} />
                    </td>
                    <td className="px-2 py-3">
                      <div className="flex items-center justify-end gap-1">
                        <button type="button" disabled={!canImport || !variant.isActive} onClick={() => setImporting(true)} title="Nhập thêm hàng" aria-label={`Nhập thêm hàng ${variant.sku}`}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-warm-500 hover:bg-warm-100 hover:text-primary-600 disabled:opacity-30">
                          <PackagePlus className="h-4 w-4" aria-hidden="true" />
                        </button>
                        <button type="button" onClick={() => onShowHistory(variant.variantId)} title="Xem lịch sử kho" aria-label={`Lịch sử kho ${variant.sku}`}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-warm-500 hover:bg-warm-100 hover:text-primary-600">
                          <History className="h-4 w-4" aria-hidden="true" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        </>
      )}

      <ProductQrModal open={qrOpen} onClose={() => setQrOpen(false)} productName={productName} variants={variants} />
      {importing && (
        <ProductImportModal askCost defaultCost={variants.find((variant) => variant.costPrice != null)?.costPrice ?? null} productName={productName} onClose={() => setImporting(false)} onSave={saveImport}
          rows={variants.filter((variant) => variant.isActive).map((variant) => ({
            key: variant.variantId, sku: variant.sku, label: `${variant.size} / ${variant.color}${genderSuffix(variant.gender)}`, stock: variant.stockQuantity,
          }))} />
      )}

      <ColorImagesWindow productId={productId} color={colorWindow}
        colorId={attributes.colors.find((item) => sameText(item.name, colorWindow))?.colorId}
        images={colorWindow ? colorImagesOf(colorWindow) : []} onClose={() => setColorWindow(null)} onChanged={onChanged}
        onNotice={({ type, text }) => (type === 'error' ? toast.error(text) : toast.success(text))} />

      <Modal open={Boolean(adding)} size="xl" onClose={closeForm} closeDisabled={saving} title="Thêm biến thể"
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
              Danh sách màu chỉ gồm màu còn thiếu size. Size đã có ở mọi màu đã chọn sẽ bị mờ.{variants.length > 0 && <> Đã có: {variants.map((variant) => `${variant.size}/${variant.color}`).join(', ')}.</>}
            </p>
            <div>
              <p className="font-semibold text-gray-800 mb-2">1. Chọn màu (được chọn nhiều) <span className="text-primary-600">*</span></p>
              {selectableColors.length === 0 && !attributes.loading && <p className="text-amber-700">Sản phẩm đã có đủ mọi tổ hợp size và màu đang dùng.</p>}
              <ColorCombobox colors={selectableColors} selected={adding.form.colors}
                onToggle={(name) => {
                  const colors = adding.form.colors.includes(name) ? adding.form.colors.filter((item) => item !== name) : [...adding.form.colors, name];
                  const offered = sizesToOffer(colors).map((size) => size.name);
                  updateForm({ colors, sizes: colors.length ? adding.form.sizes.filter((size) => offered.includes(size)) : adding.form.sizes });
                }}
                onClear={() => updateForm({ colors: [] })} />
            </div>
            {(
              <div>
                <p className="font-semibold text-gray-800 mb-2">2. Chọn size (được chọn nhiều) <span className="text-primary-600">*</span></p>
                <div className="flex flex-wrap gap-2">
                  {attributes.activeSizes.map((size) => {
                    const offered = sizesToOffer(adding.form.colors.length ? adding.form.colors : selectableColors.map((color) => color.name))
                      .some((item) => item.sizeId === size.sizeId);
                    return (
                      <button key={size.sizeId} type="button" disabled={!offered} aria-pressed={adding.form.sizes.includes(size.name)}
                        onClick={() => toggleSize(size.name)} title={offered ? undefined : 'Màu đã chọn đã có size này'}
                        className={`${chipClass(adding.form.sizes.includes(size.name))} disabled:opacity-40 disabled:cursor-not-allowed disabled:line-through`}>{size.name}</button>
                    );
                  })}
                </div>
                <p className="mt-2 text-xs text-gray-500">Chọn được nhiều màu và nhiều size. Sẽ tạo: <strong className="text-gray-900">{adding.form.sizes.length && adding.form.colors.length ? `${adding.form.colors.length * adding.form.sizes.length} biến thể (${adding.form.colors.join(', ')} × ${adding.form.sizes.join(', ')})` : adding.form.colors.length ? 'chưa chọn size' : 'chưa chọn màu'}</strong></p>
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
            <p className="text-xs text-gray-500">SKU tự sinh: {productCode}-{'{MÀU}'}-{'{SIZE}'}. Biến thể mới có số lượng 0.</p>
          </div>
        )}
      </Modal>
    </div>
  );
};

export default ProductVariantsSection;
