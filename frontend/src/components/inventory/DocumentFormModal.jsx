import { useEffect, useState } from 'react';
import { Loader2, Trash2 } from 'lucide-react';
import Modal from '../ui/Modal';
import { MoneyInput, QuantityInput } from '../ui/NumberInput';
import { formatCurrency } from '../../utils/formatCurrency';
import SearchBox from '../shared/SearchBox';
import Highlight from '../shared/Highlight';
import { inventoryApi } from '../../services/storeApi';
import useConfirm from '../../hooks/useConfirm';
import useToast from '../../hooks/useToast';
import useUnsavedChanges from '../../hooks/useUnsavedChanges';
import { CHECK_FIELDS_MESSAGE } from '../../services/apiClient';
import { formatNumber } from '../../utils/numberFormat';

export const DOCUMENT_TYPES = {
<<<<<<< HEAD
  import: { label: 'Phiếu nhập hàng', short: 'Nhập hàng', quantity: 'Số lượng nhập', reason: 'Ghi chú', reasonRequired: false },
=======
  import: { label: 'Phiếu nhập kho', short: 'Nhập kho', quantity: 'Số lượng nhập', reason: 'Ghi chú', reasonRequired: false },
  export: { label: 'Phiếu xuất kho', short: 'Xuất kho', quantity: 'Số lượng xuất', reason: 'Lý do xuất kho', reasonRequired: true },
>>>>>>> origin/feature/cart-checkout-invoice
  adjust: { label: 'Phiếu kiểm kê (điều chỉnh)', short: 'Kiểm kê', quantity: 'Số lượng thực tế', reason: 'Lý do điều chỉnh', reasonRequired: true },
  dispose: { label: 'Phiếu xuất huỷ', short: 'Xuất huỷ', quantity: 'Số lượng huỷ', reason: 'Lý do xuất huỷ', reasonRequired: true },
};

/** Issues and disposals take goods out (never more than the stock) and are written by the admin only. */
export const takesOut = (type) => type === 'export' || type === 'dispose';

/** Usual reasons of an issue: one click fills the reason. */
const EXPORT_REASONS = ['Trả hàng nhà cung cấp', 'Xuất dùng nội bộ / làm mẫu', 'Tặng khách / khuyến mãi', 'Chuyển đi nơi khác'];

/** A document has at most this many lines (backend rule). */
const MAX_LINES = 200;

/**
 * Search box that adds SKUs to the document (product code, name, SKU or barcode): 300 ms after the last
 * key, the previous request cancelled, nothing sent during an IME composition.
 */
const SkuPicker = ({ onPick, excluded }) => {
  const [keyword, setKeyword] = useState('');
  const [composing, setComposing] = useState(false);
  const [rows, setRows] = useState([]);
  const [open, setOpen] = useState(false);
  const [searching, setSearching] = useState(false);
  const [searched, setSearched] = useState('');

  useEffect(() => {
    const text = keyword.trim();
    if (composing) return undefined;
    if (text.length < 2) {
      setRows([]);
      setSearched('');
      return undefined;
    }
    const controller = new AbortController();
    const timer = setTimeout(() => {
      setSearching(true);
      inventoryApi.getStock({ keyword: text, size: 10 }, { signal: controller.signal })
        .then((data) => { setRows(data.items); setSearched(text); })
        .catch((err) => { if (!err?.aborted) setRows([]); })
        .finally(() => { if (!controller.signal.aborted) setSearching(false); });
    }, 300);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [keyword, composing]);

  const clear = () => {
    setKeyword('');
    setRows([]);
  };

  return (
    <div className="relative" onFocus={() => setOpen(true)}>
      <SearchBox value={keyword} onChange={(value) => { setKeyword(value); setOpen(true); }} onClear={clear} onSubmit={() => {}}
        pending={searching || (keyword.trim().length >= 2 && keyword.trim() !== searched)}
        onCompositionStart={() => setComposing(true)} onCompositionEnd={(event) => { setComposing(false); setKeyword(event.currentTarget.value); }}
        placeholder="Thêm sản phẩm: gõ mã SP, tên, SKU hoặc mã vạch…" ariaLabel="Tìm sản phẩm để thêm vào phiếu" />
      {open && searched && rows.length === 0 && !searching && (
        <p className="absolute z-10 mt-1 w-full bg-white border border-gray-200 rounded-xl shadow-lg text-sm text-gray-500 px-3 py-2">
          Không tìm thấy kết quả cho "{searched}"
        </p>
      )}
      {open && rows.length > 0 && (
        <ul className="absolute z-10 mt-1 w-full max-h-64 overflow-y-auto bg-white border border-gray-200 rounded-xl shadow-lg text-sm">
          {rows.map((row) => {
            const taken = excluded.includes(row.variantId);
            return (
              <li key={row.variantId}>
                <button type="button" disabled={taken} onClick={() => { onPick(row); setKeyword(''); setRows([]); setOpen(false); }}
                  className="w-full text-left px-3 py-2 hover:bg-gray-50 disabled:opacity-40 flex justify-between gap-3">
                  <span className="min-w-0">
                    <span className="font-mono text-xs"><Highlight text={row.sku} keyword={searched} /></span>
                    <span className="block text-gray-600 truncate"><Highlight text={row.productName} keyword={searched} /> · {row.size}/{row.color}{row.active ? '' : ' · ngừng KD'}</span>
                  </span>
                  <span className="shrink-0 text-gray-500">Tồn {row.stock}</span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
};

/**
 * New stock document of the shop's one stock: lines of SKUs with a quantity (import / dispose: quantity moved; adjust:
 * quantity counted, the difference is shown). The whole document is written in one transaction by the backend.
 * initial: { type, rows: [StockRow] } (from a row action or from ?new=import&variantId=).
 */
const DocumentFormModal = ({ initial, isAdmin, onClose, onSaved }) => {
  const [type, setType] = useState(initial.type);
  const [supplierName, setSupplierName] = useState('');
  const [note, setNote] = useState('');
  // quantity: number, null while the field is empty
  const [lines, setLines] = useState(() => (initial.rows || []).map((row) => ({ row, quantity: initial.type === 'adjust' ? row.stock : null })));
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const config = DOCUMENT_TYPES[type];
  const out = takesOut(type);
  const [loadingAll, setLoadingAll] = useState(false);
  const confirm = useConfirm();
  const toast = useToast();
  const initialIds = (initial.rows || []).map((row) => row.variantId).join(',');
  const dirty = Boolean(supplierName.trim() || note.trim()) || lines.map((line) => line.row.variantId).join(',') !== initialIds
    || lines.some((line) => line.quantity !== (initial.type === 'adjust' ? line.row.stock : null));
  const { guardClose, release } = useUnsavedChanges(dirty);
  const close = guardClose(onClose);

  const addLine = (row) => {
    setLines((current) => [...current, { row, quantity: type === 'adjust' ? row.stock : null }]);
    setErrors((current) => ({ ...current, lines: undefined }));
  };

<<<<<<< HEAD
  // import only: purchase price of one unit (giá nhập), the variant cost (giá vốn) becomes the average
  const updateCost = (variantId, value) => {
    setLines((current) => current.map((line) => (line.row.variantId === variantId ? { ...line, unitCost: value } : line)));
    setErrors((current) => ({ ...current, [`cost-${variantId}`]: undefined }));
=======
  /** Stocktake of the whole shelf: every sellable SKU that is not in the document yet, with the stock as the starting count. */
  const addAll = async () => {
    setLoadingAll(true);
    try {
      const have = new Set(lines.map((line) => line.row.variantId));
      const added = [];
      let page = 0;
      let totalPages = 1;
      let full = false;
      while (page < totalPages && !full) {
        const data = await inventoryApi.getStock({ page, size: 100, sort: 'sku,asc' });
        totalPages = data.totalPages;
        data.items.filter((row) => row.active && !have.has(row.variantId)).forEach((row) => {
          if (have.size + added.length >= MAX_LINES) full = true;
          else added.push({ row, quantity: row.stock });
        });
        page += 1;
      }
      setLines((current) => [...current, ...added]);
      setErrors((current) => ({ ...current, lines: undefined }));
      if (!added.length) toast.info('Không còn sản phẩm đang bán nào để thêm vào phiếu');
      else if (full) toast.info(`Một phiếu tối đa ${MAX_LINES} dòng: đã thêm ${added.length} sản phẩm đầu tiên, các sản phẩm còn lại kiểm kê ở phiếu khác`);
      else toast.success(`Đã thêm ${added.length} sản phẩm. Nhập số đếm thực tế rồi lưu phiếu`);
    } catch {
      // apiClient showed the reason
    } finally {
      setLoadingAll(false);
    }
>>>>>>> origin/feature/cart-checkout-invoice
  };

  const updateQuantity = (variantId, value) => {
    setLines((current) => current.map((line) => (line.row.variantId === variantId ? { ...line, quantity: value } : line)));
    setErrors((current) => ({ ...current, [variantId]: undefined }));
  };

  const validate = () => {
    const next = {};
    if (!lines.length) next.lines = 'Phiếu cần ít nhất một sản phẩm';
    lines.forEach(({ row, quantity }) => {
      const value = quantity;
      if (value === null || !Number.isInteger(value)) next[row.variantId] = 'Nhập số lượng';
      else if (type !== 'adjust' && value < 1) next[row.variantId] = 'Số lượng phải lớn hơn 0';
<<<<<<< HEAD
      else if (type === 'dispose' && value > row.stock) next[row.variantId] = `Không vượt quá số tồn ${row.stock}`;
      else if (type !== 'dispose' && !row.active) next[row.variantId] = 'Sản phẩm đang ngừng kinh doanh';
=======
      else if (out && value > row.stock) next[row.variantId] = `Không vượt quá tồn kho ${row.stock}`;
      else if (!out && !row.active) next[row.variantId] = 'Sản phẩm đang ngừng kinh doanh';
>>>>>>> origin/feature/cart-checkout-invoice
    });
    if (type === 'import') {
      lines.forEach(({ row, unitCost }) => { if (!unitCost || unitCost <= 0) next[`cost-${row.variantId}`] = 'Nhập giá nhập'; });
    }
    if (type === 'adjust' && lines.length && lines.every(({ row, quantity }) => quantity === row.stock)) {
      next.lines = 'Số lượng thực tế bằng tồn hiện tại ở tất cả các dòng, không có gì để điều chỉnh';
    }
    if (config.reasonRequired && !note.trim()) next.note = `Vui lòng nhập ${config.reason.toLowerCase()}`;
    setErrors(next);
    if (Object.keys(next).length) toast.error(CHECK_FIELDS_MESSAGE);
    return Object.keys(next).length === 0;
  };

  /** Summary of the document in the confirmation box (lines and total quantity). */
  const summary = () => {
    const where = 'Hàng tại cửa hàng';
    if (type === 'adjust') {
      const changed = lines.filter(({ row, quantity }) => quantity !== row.stock);
      const delta = changed.reduce((sum, { row, quantity }) => sum + (quantity - row.stock), 0);
      return [
        `${where}: ${lines.length} dòng, ${changed.length} dòng thay đổi tồn.`,
        `Chênh lệch tổng: ${delta > 0 ? '+' : ''}${formatNumber(delta)} sản phẩm.`,
      ];
    }
    const total = lines.reduce((sum, { quantity }) => sum + (quantity || 0), 0);
    return [
      `${where}: ${lines.length} dòng, tổng ${formatNumber(total)} sản phẩm ${type === 'import' ? 'nhập vào' : type === 'export' ? 'xuất kho' : 'xuất huỷ'}.`,
      type === 'import' && supplierName.trim() && `Nhà cung cấp: ${supplierName.trim()}`,
      type === 'import' && `Tổng tiền nhập: ${formatCurrency(lines.reduce((sum, { quantity, unitCost }) => sum + (quantity || 0) * (unitCost || 0), 0))}`,
    ];
  };

  const submit = async () => {
    if (!validate()) return;
    let created = null;
    setSaving(true);
    const ok = await confirm({
      title: `Lưu ${config.label.toLowerCase()}?`,
      message: 'Phiếu đã lưu không sửa được; sai sót thì lập phiếu kiểm kê.',
      details: summary().filter(Boolean),
      confirmText: 'Lưu phiếu',
      tone: out ? 'danger' : 'default',
      onConfirm: async () => {
        created = await inventoryApi.createDocument({
          type,
          supplierName: type === 'import' ? supplierName.trim() || null : null,
          note: note.trim() || null,
          lines: lines.map(({ row, quantity, unitCost }) => ({ variantId: row.variantId, quantity, unitCost: type === 'import' ? unitCost : null })),
        });
      },
    });
    setSaving(false);
    if (!ok) return;
    release();
    onSaved(`Đã lưu ${created.document.typeLabel.toLowerCase()} ${created.document.documentCode}`, created);
  };

  return (
    <Modal open size="lg" onClose={close} closeDisabled={saving} title={`Lập ${config.label.toLowerCase()}`}
      footer={(
        <>
          <button type="button" onClick={close} disabled={saving} className="px-4 py-2 rounded-xl border border-gray-200 text-sm">Hủy</button>
          <button type="button" onClick={submit} disabled={saving}
            className={`px-4 py-2 rounded-xl text-white text-sm font-medium inline-flex items-center gap-2 disabled:opacity-60 ${out ? 'bg-red-600 hover:bg-red-700' : 'bg-primary-600 hover:bg-primary-700'}`}>
            {saving && <Loader2 className="w-4 h-4 animate-spin" />} Lưu phiếu
          </button>
        </>
      )}>
      <div className="space-y-4 text-sm">
        {errors.form && <p className="text-red-600 bg-red-50 rounded-lg p-2">{errors.form}</p>}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <label className="block">
            <span className="text-gray-700 font-medium">Loại phiếu</span>
            <select value={type} onChange={(event) => { setType(event.target.value); setErrors({}); }} className="input-field py-2 mt-1">
              {Object.entries(DOCUMENT_TYPES).filter(([key]) => isAdmin || !takesOut(key)).map(([key, value]) => (
                <option key={key} value={key}>{value.label}</option>
              ))}
            </select>
          </label>
        </div>

        <div className="flex flex-col sm:flex-row gap-2">
          <div className="flex-1"><SkuPicker onPick={addLine} excluded={lines.map((line) => line.row.variantId)} /></div>
          {type === 'adjust' && (
            <button type="button" onClick={addAll} disabled={loadingAll}
              className="px-3 py-2 rounded-xl border border-amber-300 text-amber-700 text-sm font-medium inline-flex items-center justify-center gap-2 hover:bg-amber-50 disabled:opacity-60 whitespace-nowrap">
              {loadingAll && <Loader2 className="w-4 h-4 animate-spin" />} Thêm tất cả SKU đang bán
            </button>
          )}
        </div>
        {errors.lines && <p className="text-xs text-red-600">{errors.lines}</p>}

        {lines.length > 0 && (
          <div className="overflow-x-auto border border-gray-100 rounded-xl">
            <table className="w-full text-sm min-w-[560px]">
              <thead className="bg-gray-50 text-gray-500 text-left">
                <tr>
                  <th className="px-3 py-2 font-medium">Sản phẩm</th>
                  <th className="px-3 py-2 font-medium text-right">{type === 'adjust' ? 'Tồn hệ thống' : 'Tồn hiện tại'}</th>
                  <th className="px-3 py-2 font-medium">{config.quantity}</th>
                  {type === 'import' && <th className="px-3 py-2 font-medium">Giá nhập / cái</th>}
                  <th className="px-3 py-2 font-medium text-right">Sau phiếu</th>
                  <th className="px-3 py-2" />
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {lines.map(({ row, quantity, unitCost }) => {
                  const value = quantity;
                  const after = value === null ? null : type === 'import' ? row.stock + value : out ? row.stock - value : value;
                  return (
                    <tr key={row.variantId}>
                      <td className="px-3 py-2">
                        <p className="font-mono text-xs">{row.sku}</p>
                        <p className="text-xs text-gray-500">{row.productName} · {row.size}/{row.color}</p>
                      </td>
                      <td className="px-3 py-2 text-right">{row.stock}</td>
                      <td className="px-3 py-2">
                        <QuantityInput value={quantity} onValueChange={(next) => updateQuantity(row.variantId, next)}
<<<<<<< HEAD
                          min={type === 'adjust' ? 0 : 1} max={type === 'dispose' ? row.stock : 999999}
                          messages={type === 'dispose' ? { max: `Không vượt quá số tồn ${row.stock}` } : undefined}
=======
                          min={type === 'adjust' ? 0 : 1} max={out ? row.stock : 999999}
                          messages={out ? { max: `Không vượt quá tồn kho ${row.stock}` } : undefined}
>>>>>>> origin/feature/cart-checkout-invoice
                          aria-label={`${config.quantity} ${row.sku}`} error={errors[row.variantId]}
                          className="w-28 px-2 py-1.5 border border-gray-200 rounded-lg" />
                      </td>
                      {type === 'import' && (
                        <td className="px-3 py-2">
                          <MoneyInput value={unitCost ?? null} onValueChange={(next) => updateCost(row.variantId, next)} min={0}
                            aria-label={`Giá nhập ${row.sku}`} label={`Giá nhập ${row.sku}`} error={errors[`cost-${row.variantId}`]}
                            className="w-36 px-2 py-1.5 border border-gray-200 rounded-lg text-right" />
                          {row.costPrice != null && <p className="text-[11px] text-gray-400 mt-0.5">Giá vốn hiện tại {formatCurrency(row.costPrice)}</p>}
                        </td>
                      )}
                      <td className="px-3 py-2 text-right">
                        {after === null ? '—' : (
                          <span className={after < 0 ? 'text-red-600 font-semibold' : 'font-semibold'}>
                            {after}{type === 'adjust' && after !== row.stock && <span className="text-xs text-gray-500 font-normal"> ({after - row.stock > 0 ? '+' : ''}{after - row.stock})</span>}
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-2 text-right">
                        <button type="button" onClick={() => setLines((current) => current.filter((line) => line.row.variantId !== row.variantId))}
                          className="p-1 text-gray-400 hover:text-red-600" aria-label={`Bỏ ${row.sku}`}><Trash2 className="w-4 h-4" /></button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {type === 'import' && (
            <label className="block">
              <span className="text-gray-700 font-medium">Nhà cung cấp</span>
              <input value={supplierName} maxLength={150} onChange={(event) => setSupplierName(event.target.value)} className="input-field py-2 mt-1" placeholder="VD: Xưởng may Tân Phú" />
            </label>
          )}
          <label className={`block ${type === 'import' ? '' : 'sm:col-span-2'}`}>
            <span className="text-gray-700 font-medium">{config.reason}{config.reasonRequired && ' *'}</span>
            <input value={note} maxLength={255} onChange={(event) => { setNote(event.target.value); setErrors((current) => ({ ...current, note: undefined })); }}
              className="input-field py-2 mt-1" placeholder={type === 'adjust' ? 'VD: Kiểm kê cuối tháng' : type === 'dispose' ? 'VD: Áo lỗi in, rách' : type === 'export' ? 'VD: Trả hàng nhà cung cấp' : 'VD: Hàng về đợt 2'} />
            {errors.note && <span className="text-xs text-red-600">{errors.note}</span>}
          </label>
        </div>
        {type === 'export' && (
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-xs text-gray-500">Lý do thường gặp:</span>
            {EXPORT_REASONS.map((reason) => (
              <button key={reason} type="button" onClick={() => { setNote(reason); setErrors((current) => ({ ...current, note: undefined })); }}
                className={`px-2.5 py-1 rounded-full text-xs border ${note === reason ? 'bg-orange-50 border-orange-300 text-orange-700' : 'border-gray-200 text-gray-600 hover:border-orange-300'}`}>
                {reason}
              </button>
            ))}
          </div>
        )}
        <p className="text-xs text-gray-500">Mã phiếu tự sinh khi lưu (PN / PX / PK / PH + số). Phiếu đã lưu không sửa được: sai sót thì lập phiếu kiểm kê.</p>
      </div>
    </Modal>
  );
};

export default DocumentFormModal;
