import { useEffect, useState } from 'react';
import { CheckCircle2, RotateCcw, Search, Send, XCircle } from 'lucide-react';
import Modal from '../ui/Modal';
import { QuantityStepper } from '../ui/NumberInput';
import { posApi, staffCustomerApi } from '../../services/storeApi';
import { formatCurrency } from '../../utils/formatCurrency';
import { formatDateTime } from '../../utils/formatDate';

const MODES = { refund: 'Trả hàng, hoàn tiền', exchange: 'Đổi size / màu' };
const STATUS_STYLE = {
  pending: 'bg-amber-50 text-amber-700',
  approved: 'bg-emerald-50 text-emerald-700',
  rejected: 'bg-red-50 text-red-700',
  completed: 'bg-gray-100 text-gray-700',
  cancelled: 'bg-gray-100 text-gray-500',
};

/**
 * Đổi / trả tại quầy, always approved by the admin:
 * 1. the seller looks the invoice up (counter receipt or delivered online order, within 7 days), picks the units,
 *    ticks the defective ones, writes the reason, how money is given back (cash / transfer) and the exchange goods;
 * 2. "Gửi admin duyệt": nothing moves yet (no stock, no money);
 * 3. once approved, "Hoàn tất" (with a shift open): goods back to stock, cash out of this shift's drawer or a
 *    refund slip for the admin's transfer, exchange invoice at today's prices (difference paid in cash).
 */
const ReturnModal = ({ onClose, onDone }) => {
  const [tab, setTab] = useState('new');

  return (
    <Modal open size="lg" title="Đổi / trả hàng (cần admin duyệt)" onClose={onClose}>
      <div className="space-y-4 text-sm">
        <div className="flex gap-2 border-b border-gray-100" role="tablist">
          {[['new', 'Gửi yêu cầu mới'], ['mine', 'Yêu cầu của tôi']].map(([key, label]) => (
            <button key={key} type="button" role="tab" aria-selected={tab === key} onClick={() => setTab(key)}
              className={`px-3 py-2 -mb-px border-b-2 text-sm font-semibold ${tab === key ? 'border-primary-600 text-primary-700' : 'border-transparent text-gray-500'}`}>
              {label}
            </button>
          ))}
        </div>
        {tab === 'new' ? <NewRequest onSent={() => setTab('mine')} /> : <MyRequests onDone={onDone} />}
      </div>
    </Modal>
  );
};

const NewRequest = ({ onSent }) => {
  const [code, setCode] = useState('');
  const [invoice, setInvoice] = useState(null);
  const [quantities, setQuantities] = useState({});
  const [replacements, setReplacements] = useState({});
  const [defective, setDefective] = useState({});
  const [variantsOf, setVariantsOf] = useState({});
  const [mode, setMode] = useState('refund');
  const [refundMethod, setRefundMethod] = useState('cash');
  const [bankAccountId, setBankAccountId] = useState(null);
  const [bank, setBank] = useState({ name: '', number: '', holder: '' });
  const [reason, setReason] = useState('');
  const [customer, setCustomer] = useState(null); // old walk-in invoice: the customer chosen now
  const [customerKeyword, setCustomerKeyword] = useState('');
  const [customerOptions, setCustomerOptions] = useState([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [sent, setSent] = useState(null);

  const find = async (event) => {
    event?.preventDefault();
    if (!code.trim()) return;
    setError('');
    setSent(null);
    setBusy(true);
    try {
      const found = await posApi.lookupReturn(code.trim());
      setInvoice(found);
      setQuantities({});
      setReplacements({});
      setDefective({});
      setMode('refund');
      setCustomer(null);
      const preferred = (found.bankAccounts || []).find((account) => account.isDefault) || found.bankAccounts?.[0];
      setBankAccountId(preferred?.bankAccountId ?? null);
      const lists = {};
      if (found.posInvoice) {
        await Promise.all(found.lines.filter((line) => line.variantId).map(async (line) => {
          const products = await posApi.getProducts(line.productName);
          const product = products.find((item) => item.variants.some((variant) => variant.variantId === line.variantId));
          lists[line.invoiceDetailId] = (product?.variants || []).filter((variant) => variant.variantId !== line.variantId);
        }));
      }
      setVariantsOf(lists);
    } catch (err) {
      setInvoice(null);
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const searchCustomers = async () => {
    if (!customerKeyword.trim()) return;
    try {
      const page = await staffCustomerApi.getCustomers({ keyword: customerKeyword.trim(), size: 5 });
      setCustomerOptions(page?.items || []);
      if (!page?.items?.length) setError('Không tìm thấy khách. Thêm khách ở màn bán hàng (tên + SĐT) rồi chọn lại.');
    } catch (err) {
      setError(err.message);
    }
  };

  const lines = invoice?.lines || [];
  const chosen = lines.filter((line) => (quantities[line.invoiceDetailId] || 0) > 0);
  const returnedValue = chosen.reduce((sum, line) => sum + Number(line.unitValue) * quantities[line.invoiceDetailId], 0);
  const newGoods = mode === 'exchange' ? chosen.reduce((sum, line) => {
    const variant = replacements[line.invoiceDetailId];
    return sum + (variant ? Number(variant.price) * quantities[line.invoiceDetailId] : 0);
  }, 0) : 0;
  const balance = newGoods - returnedValue;
  const missingReplacement = mode === 'exchange' && chosen.some((line) => !replacements[line.invoiceDetailId]);
  const needsCustomer = invoice && !invoice.customerId;
  const manualBank = refundMethod === 'bank_transfer' && !bankAccountId;

  const submit = async () => {
    if (!chosen.length) { setError('Chọn số lượng ít nhất một món khách trả.'); return; }
    if (!reason.trim()) { setError('Ghi lý do đổi / trả.'); return; }
    if (missingReplacement) { setError('Chọn size / màu đổi sang cho từng món.'); return; }
    if (needsCustomer && !customer) { setError('Hoá đơn cũ không có khách: tìm và chọn khách hàng (tên + SĐT).'); return; }
    const customBad = chosen.find((line) => line.custom && !defective[line.invoiceDetailId]);
    if (customBad) { setError(`${customBad.productName}: áo in riêng chỉ nhận trả khi lỗi (tick "Hàng lỗi").`); return; }
    if (manualBank && (!bank.name.trim() || !/^\d{6,20}$/.test(bank.number.replace(/ /g, '')) || !bank.holder.trim())) {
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
        ...(refundMethod === 'bank_transfer' && bankAccountId && { bankAccountId }),
        ...(manualBank && { refundBankName: bank.name.trim(), refundAccountNumber: bank.number.trim(), refundAccountHolder: bank.holder.trim() }),
        ...(needsCustomer && { customerId: customer.customerId }),
        ...(mode === 'exchange' && {
          exchangeItems: chosen.map((line) => ({ variantId: replacements[line.invoiceDetailId].variantId, quantity: quantities[line.invoiceDetailId] })),
        }),
      };
      const request = await posApi.sendReturnRequest(payload);
      setSent(request);
      setInvoice(null);
      setCode('');
      setReason('');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      {sent && (
        <div className="rounded-xl bg-emerald-50 text-emerald-800 px-3 py-2 flex items-center justify-between gap-2">
          <span>Đã gửi <strong>{sent.requestCode}</strong> ({sent.invoiceCode}) cho admin duyệt. Chưa nhập kho, chưa hoàn tiền.</span>
          <button type="button" onClick={onSent} className="text-xs font-semibold underline whitespace-nowrap">Xem yêu cầu</button>
        </div>
      )}
      <form onSubmit={find} className="flex gap-2">
        <input value={code} onChange={(event) => setCode(event.target.value)} autoFocus placeholder="Mã hoá đơn quầy hoặc đơn online, VD INV202610310014"
          aria-label="Mã hoá đơn" className="flex-1 input-field font-mono" />
        <button type="submit" disabled={busy} className="px-4 rounded-xl bg-gray-900 text-white inline-flex items-center gap-1.5 disabled:opacity-50">
          <Search className="w-4 h-4" /> Tìm
        </button>
      </form>
      {invoice && (
        <>
          <div className="rounded-xl bg-gray-50 p-3 flex flex-wrap justify-between gap-2">
            <span>
              <strong>{invoice.invoiceCode}</strong>
              <span className={`ml-2 px-1.5 py-0.5 rounded text-[11px] font-semibold ${invoice.posInvoice ? 'bg-gray-200 text-gray-700' : 'bg-sky-100 text-sky-700'}`}>
                {invoice.posInvoice ? 'Tại quầy' : 'Đơn online'}
              </span>
              {' · '}{invoice.customerName || 'Chưa có khách'}{invoice.customerPhone ? ` · ${invoice.customerPhone}` : ''}
            </span>
            <span className="text-gray-500">Mua / giao {formatDateTime(invoice.completedAt, { seconds: false })} · hạn {formatDateTime(invoice.deadline, { seconds: false })}</span>
          </div>
          {!invoice.returnable && <p className="rounded-xl bg-red-50 text-red-700 px-3 py-2">{invoice.reason}</p>}
          {invoice.returns?.length > 0 && (
            <p className="text-xs text-gray-500">Đã đổi / trả trước đó: {invoice.returns.map((item) => `${item.returnCode} (${formatCurrency(item.returnedValue)})`).join(', ')}</p>
          )}
          {invoice.returnable && (
            <>
              {needsCustomer && (
                <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 space-y-2">
                  <p className="text-amber-800 text-xs font-semibold">Hoá đơn cũ bán cho "Khách lẻ": chọn khách hàng (bắt buộc tên + SĐT).</p>
                  {customer ? (
                    <p className="flex justify-between"><span><strong>{customer.fullName}</strong> · {customer.phone}</span>
                      <button type="button" className="text-xs underline" onClick={() => setCustomer(null)}>Đổi</button></p>
                  ) : (
                    <>
                      <div className="flex gap-2">
                        <input value={customerKeyword} onChange={(event) => setCustomerKeyword(event.target.value)} placeholder="SĐT hoặc tên khách"
                          aria-label="Tìm khách hàng" className="flex-1 input-field py-1.5" />
                        <button type="button" onClick={searchCustomers} className="px-3 rounded-lg bg-gray-900 text-white text-xs">Tìm</button>
                      </div>
                      {customerOptions.map((item) => (
                        <button key={item.customerId} type="button" onClick={() => { setCustomer(item); setCustomerOptions([]); setError(''); }}
                          className="block w-full text-left px-2 py-1 rounded hover:bg-white text-xs">
                          {item.fullName} · {item.phone} · {item.customerCode}
                        </button>
                      ))}
                    </>
                  )}
                </div>
              )}
              {invoice.posInvoice && (
                <div className="flex gap-2">
                  {Object.entries(MODES).map(([key, label]) => (
                    <button key={key} type="button" onClick={() => setMode(key)}
                      className={`px-3 py-1.5 rounded-lg border text-xs font-semibold ${mode === key ? 'border-primary-600 bg-primary-50 text-primary-700' : 'border-gray-200 text-gray-600'}`}>
                      {label}
                    </button>
                  ))}
                </div>
              )}
              {!invoice.posInvoice && <p className="text-xs text-sky-700">Đơn online trả tại quầy: chỉ hoàn tiền (không đổi hàng), không hoàn phí ship.</p>}
              <ul className="divide-y divide-gray-100 border border-gray-100 rounded-xl">
                {lines.map((line) => (
                  <li key={line.invoiceDetailId} className="p-3 space-y-2">
                    <div className="flex items-center gap-3">
                      <div className="flex-1 min-w-0">
                        <p className="font-medium text-gray-900 truncate">{line.productName}{line.custom ? ' · in riêng' : ''}{line.gift ? ' · quà tặng' : ''}</p>
                        <p className="text-xs text-gray-500">{line.option} · <span className="font-mono">{line.sku}</span> · đã mua {line.sold}{line.returned ? `, đã trả ${line.returned}` : ''}</p>
                        <p className="text-xs text-gray-500">Giá trị hoàn 1 cái: <strong>{formatCurrency(line.unitValue)}</strong></p>
                      </div>
                      {line.returnable > 0 && line.variantId ? (
                        <QuantityStepper value={quantities[line.invoiceDetailId] || 0} min={0} max={line.returnable} size="sm" label={`Số lượng trả ${line.sku}`}
                          onCommit={(quantity) => setQuantities((current) => ({ ...current, [line.invoiceDetailId]: quantity }))} />
                      ) : <span className="text-xs text-gray-400">{line.variantId ? 'Đã trả hết' : 'Không trả theo món'}</span>}
                    </div>
                    {(quantities[line.invoiceDetailId] || 0) > 0 && (
                      <label className={`flex items-start gap-2 text-xs rounded-lg px-2 py-1.5 cursor-pointer ${defective[line.invoiceDetailId] ? 'bg-red-50 text-red-700' : 'text-gray-600'}`}>
                        <input type="checkbox" checked={Boolean(defective[line.invoiceDetailId])} className="mt-0.5"
                          onChange={(event) => setDefective((current) => ({ ...current, [line.invoiceDetailId]: event.target.checked }))} />
                        <span><strong>Hàng lỗi</strong> (rách, bẩn, hỏng): khi hoàn tất sẽ ghi "Xuất huỷ", không cộng lại tồn để bán.</span>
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
                <span className="text-gray-700 font-medium">Lý do (ghi tự do)</span>
                <textarea value={reason} onChange={(event) => setReason(event.target.value)} maxLength={500} rows={2} className="mt-1 w-full input-field"
                  placeholder="VD: áo chật, khách muốn đổi size L; áo bị bung chỉ ở vai" />
              </label>
              <div className="rounded-xl border border-gray-100 p-3 space-y-2">
                <p className="flex justify-between"><span className="text-gray-500">Giá trị hàng khách trả (ước tính)</span><strong>{formatCurrency(returnedValue)}</strong></p>
                {mode === 'exchange' && (
                  <>
                    <p className="flex justify-between"><span className="text-gray-500">Hàng đổi sang (giá hiện tại)</span><strong>{formatCurrency(newGoods)}</strong></p>
                    <p className="flex justify-between font-semibold"><span>{balance > 0 ? 'Khách trả thêm (tiền mặt khi hoàn tất)' : 'Hoàn lại cho khách'}</span>
                      <span>{formatCurrency(Math.abs(balance))}</span></p>
                  </>
                )}
                <div>
                  <p className="text-gray-700 font-medium mb-1">Tiền hoàn cho khách (nếu có) bằng</p>
                  <div className="flex gap-2">
                    {[['cash', 'Tiền mặt (từ két ca hoàn tất)'], ['bank_transfer', 'Chuyển khoản']].map(([key, label]) => (
                      <button key={key} type="button" onClick={() => setRefundMethod(key)}
                        className={`px-3 py-1.5 rounded-lg border text-xs font-semibold ${refundMethod === key ? 'border-primary-600 bg-primary-50 text-primary-700' : 'border-gray-200 text-gray-600'}`}>
                        {label}
                      </button>
                    ))}
                  </div>
                </div>
                {refundMethod === 'bank_transfer' && (
                  <div className="space-y-2">
                    {(invoice.bankAccounts || []).map((account) => (
                      <label key={account.bankAccountId} className="flex items-center gap-2 text-xs">
                        <input type="radio" name="bank" checked={bankAccountId === account.bankAccountId} onChange={() => setBankAccountId(account.bankAccountId)} />
                        {account.bankName} · {account.accountNumberMasked} · {account.accountHolder} <span className="text-emerald-700">(đã xác minh)</span>
                      </label>
                    ))}
                    {(invoice.bankAccounts || []).length > 0 && (
                      <label className="flex items-center gap-2 text-xs">
                        <input type="radio" name="bank" checked={!bankAccountId} onChange={() => setBankAccountId(null)} /> Nhập tài khoản khác
                      </label>
                    )}
                    {manualBank && (
                      <div className="grid sm:grid-cols-3 gap-2">
                        {[['name', 'Ngân hàng', 100], ['number', 'Số tài khoản', 30], ['holder', 'Tên chủ tài khoản', 100]].map(([key, label, max]) => (
                          <input key={key} value={bank[key]} maxLength={max} aria-label={label} placeholder={label} className="input-field"
                            onChange={(event) => { setBank({ ...bank, [key]: event.target.value }); setError(''); }} />
                        ))}
                      </div>
                    )}
                    <p className="text-xs text-amber-700">Admin chuyển khoản sau khi hoàn tất và nhập mã giao dịch. Quầy không đưa tiền mặt.</p>
                  </div>
                )}
                <p className="text-xs text-gray-400">Gửi xong chưa có gì thay đổi. Admin duyệt rồi bạn bấm "Hoàn tất" (cần đang mở ca) mới nhập kho và hoàn tiền / lập hoá đơn đổi.</p>
              </div>
              <div className="flex justify-end">
                <button type="button" onClick={submit} disabled={busy || !chosen.length}
                  className="px-4 py-2 rounded-xl bg-primary-600 text-white text-sm font-semibold inline-flex items-center gap-2 disabled:opacity-50">
                  <Send className="w-4 h-4" /> Gửi admin duyệt
                </button>
              </div>
            </>
          )}
        </>
      )}
      {error && <p className="text-red-600">{error}</p>}
    </div>
  );
};

const MyRequests = ({ onDone }) => {
  const [rows, setRows] = useState(null);
  const [busyId, setBusyId] = useState(null);
  const [error, setError] = useState('');

  const [version, setVersion] = useState(0);
  const load = () => setVersion((value) => value + 1);

  useEffect(() => {
    let alive = true;
    posApi.getReturnRequests({ size: 20 })
      .then((page) => { if (alive) setRows(page?.items || []); })
      .catch((err) => { if (alive) { setError(err.message); setRows([]); } });
    return () => { alive = false; };
  }, [version]);

  const complete = async (request) => {
    setBusyId(request.requestId);
    setError('');
    try {
      onDone(await posApi.completeReturnRequest(request.requestId, { confirmReserved: true }));
    } catch (err) {
      setError(err.message);
      load();
    } finally {
      setBusyId(null);
    }
  };

  const cancel = async (request) => {
    setBusyId(request.requestId);
    try {
      await posApi.cancelReturnRequest(request.requestId);
      load();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusyId(null);
    }
  };

  if (rows === null) return <p className="text-gray-400">Đang tải…</p>;
  return (
    <div className="space-y-2">
      <div className="flex justify-end"><button type="button" onClick={load} className="text-xs text-primary-700 inline-flex items-center gap-1"><RotateCcw className="w-3 h-3" /> Tải lại</button></div>
      {rows.length === 0 && <p className="text-gray-400">Chưa có yêu cầu đổi / trả nào.</p>}
      {rows.map((request) => (
        <div key={request.requestId} className="rounded-xl border border-gray-100 p-3 space-y-1.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span><strong>{request.requestCode}</strong> · {request.invoiceCode} · {request.customerName}</span>
            <span className={`px-2 py-0.5 rounded-full text-xs font-semibold ${STATUS_STYLE[request.status] || ''}`}>{request.statusLabel}</span>
          </div>
          <p className="text-xs text-gray-600">
            {request.lines.map((line) => `${line.quantity} × ${line.productName}${line.defective ? ' (lỗi)' : ''}`).join(', ')}
            {request.exchangeItems?.length > 0 && <> → đổi {request.exchangeItems.map((item) => `${item.quantity} × ${item.productName} ${item.option || ''}`).join(', ')}</>}
          </p>
          <p className="text-xs text-gray-500">Lý do: {request.reason} · Hoàn bằng {request.refundMethod === 'cash' ? 'tiền mặt' : `chuyển khoản ${request.refundBankName || ''}`}
            {' · '}gửi {formatDateTime(request.createdAt, { seconds: false })}{request.createdBy ? ` bởi ${request.createdBy}` : ''}</p>
          {request.rejectReason && <p className="text-xs text-red-600">Admin từ chối: {request.rejectReason}</p>}
          {(request.status === 'pending' || request.status === 'approved') && (
            <div className="flex justify-end gap-2 pt-1">
              <button type="button" onClick={() => cancel(request)} disabled={busyId === request.requestId}
                className="px-3 py-1.5 rounded-lg border border-gray-200 text-xs inline-flex items-center gap-1 disabled:opacity-50">
                <XCircle className="w-3.5 h-3.5" /> Huỷ yêu cầu
              </button>
              {request.status === 'approved' && (
                <button type="button" onClick={() => complete(request)} disabled={busyId === request.requestId}
                  className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold inline-flex items-center gap-1 disabled:opacity-50">
                  <CheckCircle2 className="w-3.5 h-3.5" /> Hoàn tất
                </button>
              )}
            </div>
          )}
        </div>
      ))}
      {error && <p className="text-red-600">{error}</p>}
    </div>
  );
};

export default ReturnModal;
