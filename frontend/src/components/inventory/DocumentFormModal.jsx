import { useEffect, useRef, useState } from 'react';
import { Loader2, Search, Trash2 } from 'lucide-react';
import Modal from '../ui/Modal';
import { inventoryApi } from '../../services/storeApi';

export const DOCUMENT_TYPES = {
  import: { label: 'Phiếu nhập kho', short: 'Nhập kho', quantity: 'Số lượng nhập', reason: 'Ghi chú', reasonRequired: false },
  adjust: { label: 'Phiếu kiểm kê (điều chỉnh)', short: 'Kiểm kê', quantity: 'Số lượng thực tế', reason: 'Lý do điều chỉnh', reasonRequired: true },
  dispose: { label: 'Phiếu xuất huỷ', short: 'Xuất huỷ', quantity: 'Số lượng huỷ', reason: 'Lý do xuất huỷ', reasonRequired: true },
};

/** Search box that adds SKUs of the store to the document (product name, code, SKU or barcode). */
const SkuPicker = ({ storeId, onPick, excluded }) => {
  const [keyword, setKeyword] = useState('');
  const [rows, setRows] = useState([]);
  const [open, setOpen] = useState(false);
  const counter = useRef(0);

  useEffect(() => {
    const text = keyword.trim();
    if (text.length < 2) {
      setRows([]);
      return undefined;
    }
    const requestId = ++counter.current;
    const timer = setTimeout(() => {
      inventoryApi.getStock({ storeId, keyword: text, size: 10 })
        .then((data) => { if (requestId === counter.current) setRows(data.items); })
        .catch(() => { if (requestId === counter.current) setRows([]); });
    }, 300);
    return () => clearTimeout(timer);
  }, [keyword, storeId]);

  return (
    <div className="relative">
      <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
      <input value={keyword} onChange={(event) => { setKeyword(event.target.value); setOpen(true); }} onFocus={() => setOpen(true)}
        placeholder="Thêm sản phẩm: gõ tên, mã SP, SKU hoặc mã vạch..." aria-label="Tìm sản phẩm để thêm vào phiếu"
        className="w-full pl-9 pr-3 py-2 bg-gray-50 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary-200" />
      {open && rows.length > 0 && (
        <ul className="absolute z-10 mt-1 w-full max-h-64 overflow-y-auto bg-white border border-gray-200 rounded-xl shadow-lg text-sm">
          {rows.map((row) => {
            const taken = excluded.includes(row.variantId);
            return (
              <li key={row.variantId}>
                <button type="button" disabled={taken} onClick={() => { onPick(row); setKeyword(''); setRows([]); setOpen(false); }}
                  className="w-full text-left px-3 py-2 hover:bg-gray-50 disabled:opacity-40 flex justify-between gap-3">
                  <span className="min-w-0">
                    <span className="font-mono text-xs">{row.sku}</span>
                    <span className="block text-gray-600 truncate">{row.productName} · {row.size}/{row.color}{row.active ? '' : ' · ngừng KD'}</span>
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
 * New stock document of one store: lines of SKUs with a quantity (import / dispose: quantity moved; adjust: quantity
 * counted, the difference is shown). The whole document is written in one transaction by the backend.
 * initial: { type, storeId, rows: [StockRow] } (from a row action or from ?new=import&variantId=).
 */
const DocumentFormModal = ({ initial, stores, isAdmin, onClose, onSaved }) => {
  const [type, setType] = useState(initial.type);
  const [storeId, setStoreId] = useState(initial.storeId ? String(initial.storeId) : '');
  const [supplierName, setSupplierName] = useState('');
  const [note, setNote] = useState('');
  const [lines, setLines] = useState(() => (initial.rows || []).map((row) => ({ row, quantity: initial.type === 'adjust' ? String(row.stock) : '' })));
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const config = DOCUMENT_TYPES[type];
  const activeStores = (stores || []).filter((store) => store.isActive);

  const changeStore = async (value) => {
    setStoreId(value);
    // the stock of each line depends on the store
    const refreshed = await Promise.all(lines.map(async (line) => {
      try {
        const row = await inventoryApi.getSku(line.row.variantId, value || undefined);
        return { ...line, row };
      } catch {
        return line;
      }
    }));
    setLines(refreshed);
  };

  const addLine = (row) => {
    setLines((current) => [...current, { row, quantity: type === 'adjust' ? String(row.stock) : '' }]);
    setErrors((current) => ({ ...current, lines: undefined }));
  };

  const updateQuantity = (variantId, value) => {
    setLines((current) => current.map((line) => (line.row.variantId === variantId ? { ...line, quantity: value.replace(/\D/g, '').slice(0, 6) } : line)));
    setErrors((current) => ({ ...current, [variantId]: undefined }));
  };

  const validate = () => {
    const next = {};
    if (isAdmin && !storeId) next.store = 'Vui lòng chọn cửa hàng/kho';
    if (!lines.length) next.lines = 'Phiếu cần ít nhất một sản phẩm';
    lines.forEach(({ row, quantity }) => {
      const value = Number(quantity);
      if (quantity === '' || !Number.isInteger(value)) next[row.variantId] = 'Nhập số lượng';
      else if (type !== 'adjust' && value < 1) next[row.variantId] = 'Phải lớn hơn 0';
      else if (type === 'dispose' && value > row.stock) next[row.variantId] = `Vượt tồn (${row.stock})`;
      else if (type !== 'dispose' && !row.active) next[row.variantId] = 'Sản phẩm đang ngừng kinh doanh';
    });
    if (type === 'adjust' && lines.length && lines.every(({ row, quantity }) => Number(quantity) === row.stock)) {
      next.lines = 'Số lượng thực tế bằng tồn hiện tại ở mọi dòng, không có gì để điều chỉnh';
    }
    if (config.reasonRequired && !note.trim()) next.note = `Vui lòng nhập ${config.reason.toLowerCase()}`;
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const submit = async () => {
    if (!validate()) return;
    setSaving(true);
    try {
      const created = await inventoryApi.createDocument({
        type,
        storeId: storeId ? Number(storeId) : undefined,
        supplierName: type === 'import' ? supplierName.trim() || null : null,
        note: note.trim() || null,
        lines: lines.map(({ row, quantity }) => ({ variantId: row.variantId, quantity: Number(quantity) })),
      });
      onSaved(`Đã lập ${created.document.typeLabel.toLowerCase()} ${created.document.documentCode}`, created);
    } catch (err) {
      setErrors({ form: err.message });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal open size="lg" onClose={onClose} closeDisabled={saving} title={`Lập ${config.label.toLowerCase()}`}
      footer={(
        <>
          <button type="button" onClick={onClose} disabled={saving} className="px-4 py-2 rounded-xl border border-gray-200 text-sm">Hủy</button>
          <button type="button" onClick={submit} disabled={saving}
            className={`px-4 py-2 rounded-xl text-white text-sm font-medium inline-flex items-center gap-2 disabled:opacity-60 ${type === 'dispose' ? 'bg-red-600 hover:bg-red-700' : 'bg-primary-600 hover:bg-primary-700'}`}>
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
              {Object.entries(DOCUMENT_TYPES).filter(([key]) => isAdmin || key !== 'dispose').map(([key, value]) => (
                <option key={key} value={key}>{value.label}</option>
              ))}
            </select>
          </label>
          {isAdmin ? (
            <label className="block">
              <span className="text-gray-700 font-medium">Cửa hàng / kho *</span>
              <select value={storeId} onChange={(event) => changeStore(event.target.value)} className="input-field py-2 mt-1">
                <option value="">-- Chọn --</option>
                {activeStores.map((store) => <option key={store.storeId} value={store.storeId}>{store.storeName}{store.isWarehouse ? ' (kho tổng)' : ''}</option>)}
              </select>
              {errors.store && <span className="text-xs text-red-600">{errors.store}</span>}
            </label>
          ) : (
            <div>
              <span className="text-gray-700 font-medium">Cửa hàng</span>
              <p className="mt-2 text-gray-900">{initial.storeName || 'Cửa hàng của bạn'}</p>
            </div>
          )}
        </div>

        <SkuPicker storeId={storeId || undefined} onPick={addLine} excluded={lines.map((line) => line.row.variantId)} />
        {errors.lines && <p className="text-xs text-red-600">{errors.lines}</p>}

        {lines.length > 0 && (
          <div className="overflow-x-auto border border-gray-100 rounded-xl">
            <table className="w-full text-sm min-w-[560px]">
              <thead className="bg-gray-50 text-gray-500 text-left">
                <tr>
                  <th className="px-3 py-2 font-medium">Sản phẩm</th>
                  <th className="px-3 py-2 font-medium text-right">Tồn hiện tại</th>
                  <th className="px-3 py-2 font-medium">{config.quantity}</th>
                  <th className="px-3 py-2 font-medium text-right">Sau phiếu</th>
                  <th className="px-3 py-2" />
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {lines.map(({ row, quantity }) => {
                  const value = quantity === '' ? null : Number(quantity);
                  const after = value === null ? null : type === 'import' ? row.stock + value : type === 'dispose' ? row.stock - value : value;
                  return (
                    <tr key={row.variantId}>
                      <td className="px-3 py-2">
                        <p className="font-mono text-xs">{row.sku}</p>
                        <p className="text-xs text-gray-500">{row.productName} · {row.size}/{row.color}</p>
                      </td>
                      <td className="px-3 py-2 text-right">{row.stock}</td>
                      <td className="px-3 py-2">
                        <input inputMode="numeric" value={quantity} onChange={(event) => updateQuantity(row.variantId, event.target.value)}
                          aria-label={`${config.quantity} ${row.sku}`} className="w-24 px-2 py-1.5 border border-gray-200 rounded-lg" />
                        {errors[row.variantId] && <p className="text-xs text-red-600">{errors[row.variantId]}</p>}
                      </td>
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
              className="input-field py-2 mt-1" placeholder={type === 'adjust' ? 'VD: Kiểm kê cuối tháng' : type === 'dispose' ? 'VD: Áo lỗi in, rách' : 'VD: Hàng về đợt 2'} />
            {errors.note && <span className="text-xs text-red-600">{errors.note}</span>}
          </label>
        </div>
        <p className="text-xs text-gray-500">Mã phiếu tự sinh khi lưu (PN / PK / PH + số). Phiếu đã lưu không sửa được: sai sót thì lập phiếu kiểm kê.</p>
      </div>
    </Modal>
  );
};

export default DocumentFormModal;
