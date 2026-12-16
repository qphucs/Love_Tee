import { useState } from 'react';
import { RotateCcw, Search } from 'lucide-react';
import Modal from '../ui/Modal';
import { QuantityStepper } from '../ui/NumberInput';
import { posApi } from '../../services/storeApi';
import { formatCurrency } from '../../utils/formatCurrency';
import { formatDateTime } from '../../utils/formatDate';

const MODES = { refund: 'Trả hàng, hoàn tiền', exchange: 'Đổi size / màu' };

/**
 * Đổi / trả at the counter: the seller types (or scans) the receipt code, picks how many of each line come back and
 * why. "Trả hàng": the value is given back in cash (from the drawer) or by transfer. "Đổi size / màu": each line
 * returned is replaced by another variant of the same product; a new invoice is paid first by the goods given back,
 * the customer pays the difference (cash) or gets it back. Rules and amounts are checked again by the backend.
 */
const ReturnModal = ({ onClose, onDone }) => {
  const [code, setCode] = useState('');
  const [invoice, setInvoice] = useState(null);
  const [quantities, setQuantities] = useState({});
  const [replacements, setReplacements] = useState({}); // invoiceDetailId -> variant chosen instead
  const [defective, setDefective] = useState({}); // invoiceDetailId -> true: torn / dirty, not put back on sale
  const [variantsOf, setVariantsOf] = useState({}); // invoiceDetailId -> variants of the same product
  const [mode, setMode] = useState('refund');
  const [refundMethod, setRefundMethod] = useState('cash');
  const [bank, setBank] = useState({ name: '', number: '', holder: '' });
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const find = async (event) => {
    event?.preventDefault();
    if (!code.trim()) return;
    setError('');
    setBusy(true);
    try {
      const found = await posApi.getReturnable(code.trim());
      setInvoice(found);
      setQuantities({});
      setReplacements({});
      setDefective({});
      // variants of each product sold, to exchange for another size / colour
      const lists = {};
      await Promise.all(found.lines.filter((line) => line.variantId).map(async (line) => {
        const products = await posApi.getProducts(line.productName);
        const product = products.find((item) => item.variants.some((variant) => variant.variantId === line.variantId));
        lists[line.invoiceDetailId] = (product?.variants || []).filter((variant) => variant.variantId !== line.variantId);
      }));
      setVariantsOf(lists);
    } catch (err) {
      setInvoice(null);
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const lines = invoice?.lines || [];
  const chosen = lines.filter((line) => (quantities[line.invoiceDetailId] || 0) > 0);
  const returnedValue = chosen.reduce((sum, line) => sum + Number(line.unitValue) * quantities[line.invoiceDetailId], 0);
  const newGoods = mode === 'exchange' ? chosen.reduce((sum, line) => {
    const variant = replacements[line.invoiceDetailId];
    return sum + (variant ? Number(variant.price) * quantities[line.invoiceDetailId] : 0);
  }, 0) : 0;
  const balance = newGoods - returnedValue; // > 0: the customer pays more; < 0: the shop gives back
  const missingReplacement = mode === 'exchange' && chosen.some((line) => !replacements[line.invoiceDetailId]);

  const submit = async () => {
    if (!chosen.length) { setError('Chọn số lượng ít nhất một món khách trả.'); return; }
    if (!reason.trim()) { setError('Ghi lý do đổi / trả (VD: chật, lỗi đường may, khách đổi ý).'); return; }
    if (missingReplacement) { setError('Chọn size / màu đổi sang cho từng món.'); return; }
    const byTransfer = refundMethod === 'bank_transfer' && (mode === 'refund' ? returnedValue : -balance) > 0;
    if (byTransfer && (!bank.name.trim() || !/^\d{6,20}$/.test(bank.number.replace(/ /g, '')) || !bank.holder.trim())) {
      setError('Nhập ngân hàng, số tài khoản (6–20 chữ số) và tên chủ tài khoản của khách.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const payload = {
        invoiceId: invoice.invoiceId,
        lines: chosen.map((line) => ({ invoiceDetailId: line.invoiceDetailId, quantity: quantities[line.invoiceDetailId],
          defective: Boolean(defective[line.invoiceDetailId]) })),
        reason: reason.trim(),
        refundMethod,
        ...(byTransfer && { refundBankName: bank.name.trim(), refundAccountNumber: bank.number.trim(), refundAccountHolder: bank.holder.trim() }),
      };
      if (mode === 'exchange') {
        payload.exchangeItems = chosen.map((line) => ({ variantId: replacements[line.invoiceDetailId].variantId, quantity: quantities[line.invoiceDetailId] }));
        // the customer pays the difference in cash at the counter
        payload.payments = balance > 0 ? [{ method: 'cash', amount: Math.round(balance), cashGiven: Math.round(balance) }] : [];
        payload.confirmReserved = true;
      }
      onDone(await posApi.createReturn(payload));
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal open size="lg" title="Đổi / trả hàng" onClose={onClose}
      footer={invoice?.returnable ? (
        <>
          <button type="button" onClick={onClose} className="px-4 py-2 rounded-xl border border-gray-200 text-sm">Huỷ</button>
          <button type="button" onClick={submit} disabled={busy || !chosen.length}
            className="px-4 py-2 rounded-xl bg-primary-600 text-white text-sm font-semibold inline-flex items-center gap-2 disabled:opacity-50">
            <RotateCcw className="w-4 h-4" /> {mode === 'exchange' ? 'Xác nhận đổi hàng' : 'Xác nhận trả hàng'}
          </button>
        </>
      ) : null}>
      <div className="space-y-4 text-sm">
        <form onSubmit={find} className="flex gap-2">
          <input value={code} onChange={(event) => setCode(event.target.value)} autoFocus placeholder="Mã hoá đơn trên phiếu, VD INV202610310014"
            aria-label="Mã hoá đơn" className="flex-1 input-field font-mono" />
          <button type="submit" disabled={busy} className="px-4 rounded-xl bg-gray-900 text-white inline-flex items-center gap-1.5 disabled:opacity-50">
            <Search className="w-4 h-4" /> Tìm
          </button>
        </form>
        {invoice && (
          <>
            <div className="rounded-xl bg-gray-50 p-3 flex flex-wrap justify-between gap-2">
              <span><strong>{invoice.invoiceCode}</strong> · {invoice.buyerName || 'Khách lẻ'}</span>
              <span className="text-gray-500">Mua {formatDateTime(invoice.completedAt, { seconds: false })} · hạn đổi / trả {formatDateTime(invoice.deadline, { seconds: false })}</span>
            </div>
            {!invoice.returnable && <p className="rounded-xl bg-red-50 text-red-700 px-3 py-2">{invoice.reason}</p>}
            {invoice.returns?.length > 0 && (
              <p className="text-xs text-gray-500">Đã đổi / trả trước đó: {invoice.returns.map((item) => `${item.returnCode} (${formatCurrency(item.returnedValue)})`).join(', ')}</p>
            )}
            {invoice.returnable && (
              <>
                <div className="flex gap-2">
                  {Object.entries(MODES).map(([key, label]) => (
                    <button key={key} type="button" onClick={() => setMode(key)}
                      className={`px-3 py-1.5 rounded-lg border text-xs font-semibold ${mode === key ? 'border-primary-600 bg-primary-50 text-primary-700' : 'border-gray-200 text-gray-600'}`}>
                      {label}
                    </button>
                  ))}
                </div>
                <ul className="divide-y divide-gray-100 border border-gray-100 rounded-xl">
                  {lines.map((line) => (
                    <li key={line.invoiceDetailId} className="p-3 space-y-2">
                      <div className="flex items-center gap-3">
                        <div className="flex-1 min-w-0">
                          <p className="font-medium text-gray-900 truncate">{line.productName}</p>
                          <p className="text-xs text-gray-500">{line.option} · <span className="font-mono">{line.sku}</span> · đã mua {line.sold}{line.returned ? `, đã trả ${line.returned}` : ''}</p>
                          <p className="text-xs text-gray-500">Giá trị hoàn 1 cái: <strong>{formatCurrency(line.unitValue)}</strong>{Number(line.unitValue) < Number(line.unitPrice) ? ' (đã trừ phần giảm giá)' : ''}</p>
                        </div>
                        {line.returnable > 0 ? (
                          <QuantityStepper value={quantities[line.invoiceDetailId] || 0} min={0} max={line.returnable} size="sm" label={`Số lượng trả ${line.sku}`}
                            onCommit={(quantity) => setQuantities((current) => ({ ...current, [line.invoiceDetailId]: quantity }))} />
                        ) : <span className="text-xs text-gray-400">Đã trả hết</span>}
                      </div>
                      {(quantities[line.invoiceDetailId] || 0) > 0 && (
                        <label className={`flex items-start gap-2 text-xs rounded-lg px-2 py-1.5 cursor-pointer ${defective[line.invoiceDetailId] ? 'bg-red-50 text-red-700' : 'text-gray-600'}`}>
                          <input type="checkbox" checked={Boolean(defective[line.invoiceDetailId])} className="mt-0.5"
                            onChange={(event) => setDefective((current) => ({ ...current, [line.invoiceDetailId]: event.target.checked }))} />
                          <span>
                            <strong>Hàng lỗi</strong> (rách, bẩn, hỏng): không cộng lại tồn để bán, ghi "Xuất huỷ" trong sổ kho.
                            Khách vẫn được hoàn / đổi như thường.
                          </span>
                        </label>
                      )}
                      {mode === 'exchange' && (quantities[line.invoiceDetailId] || 0) > 0 && (
                        <select value={replacements[line.invoiceDetailId]?.variantId || ''} aria-label={`Đổi ${line.sku} sang`}
                          onChange={(event) => setReplacements((current) => ({ ...current,
                            [line.invoiceDetailId]: (variantsOf[line.invoiceDetailId] || []).find((variant) => variant.variantId === Number(event.target.value)) }))}
                          className="w-full input-field py-1.5">
                          <option value="">Đổi sang size / màu…</option>
                          {(variantsOf[line.invoiceDetailId] || []).map((variant) => (
                            <option key={variant.variantId} value={variant.variantId} disabled={variant.stock < quantities[line.invoiceDetailId]}>
                              {variant.size} / {variant.color} · {formatCurrency(variant.price)} · còn {variant.stock}
                            </option>
                          ))}
                        </select>
                      )}
                    </li>
                  ))}
                </ul>
                <label className="block">
                  <span className="text-gray-700 font-medium">Lý do</span>
                  <input value={reason} onChange={(event) => setReason(event.target.value)} maxLength={255} className="mt-1 w-full input-field"
                    placeholder="VD: áo chật, đổi sang size L" />
                </label>
                <div className="rounded-xl border border-gray-100 p-3 space-y-1">
                  <p className="flex justify-between"><span className="text-gray-500">Giá trị hàng khách trả</span><strong>{formatCurrency(returnedValue)}</strong></p>
                  {mode === 'exchange' && <p className="flex justify-between"><span className="text-gray-500">Hàng đổi sang</span><strong>{formatCurrency(newGoods)}</strong></p>}
                  {mode === 'exchange' && balance > 0 ? (
                    <p className="flex justify-between text-primary-700 font-semibold"><span>Khách trả thêm (tiền mặt)</span><span>{formatCurrency(balance)}</span></p>
                  ) : (
                    <>
                      <p className="flex justify-between text-emerald-700 font-semibold"><span>Hoàn cho khách</span><span>{formatCurrency(-Math.min(0, balance) || (mode === 'refund' ? returnedValue : 0))}</span></p>
                      {(mode === 'refund' ? returnedValue : -balance) > 0 && (
                        <div className="flex gap-2 pt-1">
                          {[['cash', 'Tiền mặt (lấy từ két)'], ['bank_transfer', 'Chuyển khoản']].map(([key, label]) => (
                            <button key={key} type="button" onClick={() => setRefundMethod(key)}
                              className={`px-3 py-1.5 rounded-lg border text-xs font-semibold ${refundMethod === key ? 'border-primary-600 bg-primary-50 text-primary-700' : 'border-gray-200 text-gray-600'}`}>
                              {label}
                            </button>
                          ))}
                        </div>
                      )}
                      {refundMethod === 'bank_transfer' && (mode === 'refund' ? returnedValue : -balance) > 0 && (
                        <div className="grid sm:grid-cols-3 gap-2 pt-2">
                          {[['name', 'Ngân hàng', 100], ['number', 'Số tài khoản', 30], ['holder', 'Tên chủ tài khoản', 100]].map(([key, label, max]) => (
                            <input key={key} value={bank[key]} maxLength={max} aria-label={label} placeholder={label} className="input-field"
                              onChange={(event) => { setBank({ ...bank, [key]: event.target.value }); setError(''); }} />
                          ))}
                          <p className="sm:col-span-3 text-xs text-amber-700">Admin sẽ chuyển khoản sau và nhập mã giao dịch. Nhân viên không đưa tiền mặt.</p>
                        </div>
                      )}
                    </>
                  )}
                  <p className="text-xs text-gray-400 pt-1">Hàng trả được cộng lại vào số tồn. Tiền mặt hoàn bị trừ vào két của ca đang mở.</p>
                </div>
              </>
            )}
          </>
        )}
        {error && <p className="text-red-600">{error}</p>}
      </div>
    </Modal>
  );
};

export default ReturnModal;
