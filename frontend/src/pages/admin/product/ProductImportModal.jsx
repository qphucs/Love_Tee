import { useState } from 'react';
import { AlertCircle, CheckCircle2, Loader2 } from 'lucide-react';
import Modal from '../../../components/ui/Modal';
import { MoneyInput, QuantityInput } from '../../../components/ui/NumberInput';
import formatCurrency from '../../../utils/formatCurrency';
import useUnsavedChanges from '../../../hooks/useUnsavedChanges';
import { inputClass, marginOf } from './productFormOptions';

/**
 * "Lập phiếu nhập hàng" at the product page. A total is declared, then shared out to the variants: it is saved only when they
 * add up to exactly the total. Every line costs the price of the receipt unless it has its own.
 * rows: [{ key, sku, label, stock }]; initial: what a former onSave gave (the form of a new product keeps it until it is saved).
 * onSave receives the answers and the lines [{ key, quantity, unitCost }]; it closes the modal itself, a thrown error keeps it open.
 */
const ProductImportModal = ({ productName, productCode, priceBase, rows, initial, initialCost = null, onClose, onSave }) => {
  const [declaredQuantity, setDeclaredQuantity] = useState(initial?.declaredQuantity ?? null);
  const [commonCost, setCommonCost] = useState(initial?.commonCost ?? initialCost);
  const [quantities, setQuantities] = useState(initial?.quantities ?? {});
  const [costs, setCosts] = useState(initial?.costs ?? {});
  const [supplierName, setSupplierName] = useState(initial?.supplierName ?? '');
  const [note, setNote] = useState(initial?.note ?? '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const costOf = (key) => costs[key] ?? commonCost;
  const shared = rows.filter((row) => quantities[row.key] > 0);
  const allocated = shared.reduce((sum, row) => sum + quantities[row.key], 0);
  const amount = shared.reduce((sum, row) => sum + quantities[row.key] * (costOf(row.key) || 0), 0);
  const total = declaredQuantity || 0;
  const over = allocated > total;
  const under = allocated < total;
  const blocked = total === 0 || allocated !== total;
  const dirty = Boolean(declaredQuantity || allocated || supplierName.trim() || note.trim());
  const { guardClose, release } = useUnsavedChanges(dirty && !initial);
  const close = guardClose(onClose);

  const tone = over ? ['bg-red-50 text-red-700', 'bg-red-600', 'text-red-700'] : under
    ? ['bg-amber-50 text-amber-800', 'bg-amber-500', 'text-amber-700'] : ['bg-emerald-50 text-emerald-700', 'bg-emerald-600', 'text-emerald-700'];
  const status = total === 0 ? 'Nhập tổng số lượng rồi chia cho các biến thể.'
    : over ? `Số lượng các biến thể (${allocated}) vượt tổng số lượng nhập (${total}) ${allocated - total} cái. Giảm số lượng biến thể hoặc tăng tổng số lượng.`
      : under ? `Số lượng các biến thể (${allocated}) chưa đủ tổng số lượng nhập (${total}), còn thiếu ${total - allocated} cái. Phải chia đủ mới lưu được phiếu.`
        : `Đã chia đủ ${total} cái cho các biến thể.`;
  const shortStatus = total === 0 ? 'Chưa nhập tổng số lượng' : over ? `Vượt ${allocated - total} cái` : under ? `Còn thiếu ${total - allocated} cái` : 'Đã chia đủ';

  const submit = async () => {
    const missing = shared.find((row) => !(costOf(row.key) > 0));
    if (missing) {
      setError(`Vui lòng nhập giá gốc cho ${missing.label}.`);
      return;
    }
    setError('');
    setSaving(true);
    try {
      await onSave({
        declaredQuantity, commonCost, quantities, costs, supplierName: supplierName.trim() || null, note: note.trim() || null,
        lines: shared.map((row) => ({ key: row.key, quantity: quantities[row.key], unitCost: costOf(row.key) })),
      });
      release();
    } catch {
      // apiClient showed the reason; the form keeps what was typed
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal open size="xl" onClose={close} closeDisabled={saving} title="Lập phiếu nhập hàng"
      footer={(
        <>
          <div className="mr-auto text-sm text-gray-600">
            <p>Tổng tiền phiếu: <strong className="text-gray-900">{formatCurrency(amount)}</strong></p>
            <p className={`font-medium ${total === 0 ? 'text-gray-500' : tone[2]}`}>Đã chia {allocated} / {total}: {shortStatus}</p>
          </div>
          <button type="button" onClick={close} disabled={saving} className="px-4 py-2 rounded-xl border border-gray-200 text-sm text-gray-600">Hủy</button>
          <button type="button" onClick={submit} disabled={saving || blocked} title={blocked ? status : undefined}
            className="px-4 py-2 rounded-xl bg-primary-600 text-white text-sm font-medium inline-flex items-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed">
            {saving && <Loader2 className="w-4 h-4 animate-spin" />} Lưu phiếu
          </button>
        </>
      )}>
      <div className="space-y-4 text-sm">
        <p className="text-gray-500">{productName || 'Sản phẩm mới'} · ID {productCode || 'tự sinh sau khi lưu'}</p>
        {error && <p role="alert" className="text-red-600 bg-red-50 rounded-lg p-2">{error}</p>}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <label className="block">
            <span className="font-semibold text-gray-800">Tổng số lượng nhập <span className="text-primary-600">*</span></span>
            <QuantityInput value={declaredQuantity} onValueChange={setDeclaredQuantity} min={1} max={1000000} label="Tổng số lượng nhập"
              className={`${inputClass} mt-1 font-bold`} />
          </label>
          <label className="block">
            <span className="font-semibold text-gray-800">Giá gốc / cái (₫) <span className="text-primary-600">*</span></span>
            <MoneyInput value={commonCost} onValueChange={setCommonCost} min={0} label="Giá gốc" className={`${inputClass} mt-1 font-semibold`} />
          </label>
          <div>
            <span className="font-semibold text-gray-800">Giá bán chung</span>
            <p className="mt-1 min-h-[44px] flex flex-wrap items-center justify-between gap-x-2 px-3 py-2 rounded-xl bg-gray-50">
              <span>{formatCurrency(priceBase || 0)}</span>
              {commonCost > 0 && priceBase != null && (
                <span className={`font-semibold ${marginOf(priceBase, commonCost).loss ? 'text-red-600' : 'text-emerald-700'}`}>{marginOf(priceBase, commonCost).text}</span>
              )}
            </p>
          </div>
        </div>

        <div className="space-y-2">
          <p className="flex justify-between font-semibold text-gray-800">
            <span>Đã chia cho biến thể</span><span className={tone[2]}>{allocated} / {total}</span>
          </p>
          <div className="h-2 rounded bg-gray-100 overflow-hidden">
            <div className={`h-2 ${tone[1]}`} style={{ width: `${Math.min(100, total ? (allocated / total) * 100 : 0)}%` }} />
          </div>
          {total > 0 ? (
            <p role="status" className={`flex gap-2 rounded-lg p-3 ${tone[0]}`}>
              {over || under ? <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" /> : <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />}
              <span>{status}</span>
            </p>
          ) : <p className="text-gray-500">{status}</p>}
        </div>

        <div className="overflow-x-auto border border-gray-100 rounded-xl">
          <table className="w-full min-w-[640px]">
            <thead className="bg-gray-50 text-gray-600 text-left">
              <tr>
                <th className="px-3 py-2.5 font-semibold">ID (SKU)</th>
                <th className="px-3 py-2.5 font-semibold">Biến thể</th>
                <th className="px-3 py-2.5 font-semibold text-right">Số lượng hiện có</th>
                <th className="px-3 py-2.5 font-semibold">SL nhập</th>
                <th className="px-3 py-2.5 font-semibold">Giá nhập / cái</th>
                <th className="px-3 py-2.5 font-semibold text-right">Sau phiếu</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {rows.map((row) => (
                <tr key={row.key}>
                  <td className="px-3 py-2 font-mono text-xs text-gray-600">{row.sku || 'Tự sinh'}</td>
                  <td className="px-3 py-2 whitespace-nowrap">{row.label}</td>
                  <td className="px-3 py-2 text-right">{row.stock}</td>
                  <td className="px-3 py-2">
                    <QuantityInput value={quantities[row.key] ?? null} min={0} max={100000} label={`Số lượng nhập ${row.label}`} aria-label={`Số lượng nhập ${row.label}`}
                      onValueChange={(value) => setQuantities((current) => ({ ...current, [row.key]: value }))}
                      className={`w-24 px-2 py-1.5 border rounded-lg font-semibold ${over && quantities[row.key] > 0 ? 'border-red-300' : 'border-gray-200'}`} />
                  </td>
                  <td className="px-3 py-2">
                    <MoneyInput value={costs[row.key] ?? null} min={0} label={`Giá nhập ${row.label}`} aria-label={`Giá nhập ${row.label}`}
                      placeholder={commonCost ? new Intl.NumberFormat('vi-VN').format(commonCost) : ''}
                      onValueChange={(value) => setCosts((current) => ({ ...current, [row.key]: value }))}
                      className="w-32 px-2 py-1.5 border border-gray-200 rounded-lg" />
                  </td>
                  <td className="px-3 py-2 text-right font-bold">{row.stock + (quantities[row.key] || 0)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <label className="block">
            <span className="font-medium text-gray-700">Nhà cung cấp</span>
            <input value={supplierName} maxLength={150} onChange={(event) => setSupplierName(event.target.value)} className={`${inputClass} mt-1`} placeholder="VD: Xưởng may Tân Phú" />
          </label>
          <label className="block">
            <span className="font-medium text-gray-700">Ghi chú</span>
            <input value={note} maxLength={255} onChange={(event) => setNote(event.target.value)} className={`${inputClass} mt-1`} placeholder="VD: Hàng về đợt 2" />
          </label>
        </div>
        <p className="text-xs text-gray-500">Mã phiếu tự sinh khi lưu (PN + 6 số). Phiếu đã lưu không sửa được; sai sót thì lập phiếu kiểm kê.</p>
      </div>
    </Modal>
  );
};

export default ProductImportModal;
