import { useCallback, useEffect, useState } from 'react';
import { Banknote, CheckCircle2, Landmark, Loader2, RefreshCw, RotateCcw, Search } from 'lucide-react';
import Modal from '../ui/Modal';
import { MoneyInput, QuantityStepper } from '../ui/NumberInput';
import { posApi, storeInvoiceApi } from '../../services/storeApi';
import { formatCurrency } from '../../utils/formatCurrency';
import { formatDateTime } from '../../utils/formatDate';
import { evaluateTransferStatus } from '../../utils/posPayment';
import { POS_RETURN_REASONS, computeReturnSummary, validatePosReturnState } from '../../utils/returns';

const MODES = { refund: 'Trả hàng, hoàn tiền', exchange: 'Đổi size / màu' };

/**
 * Đổi / trả at the counter: the seller types (or picks a recent receipt), picks how many of each line come back and
 * why. "Trả hàng": the value is given back in cash (from the drawer) or by transfer. "Đổi size / màu": each line
 * returned is replaced by another variant of the same product; if the new items cost more, customer can pay cash OR scan VietQR.
 */
const ReturnModal = ({ onClose, onDone }) => {
  const [code, setCode] = useState('');
  const [recentInvoices, setRecentInvoices] = useState([]);
  const [invoice, setInvoice] = useState(null);
  const [quantities, setQuantities] = useState({});
  const [replacements, setReplacements] = useState({});
  const [variantsOf, setVariantsOf] = useState({});
  const [mode, setMode] = useState('refund');
  const [refundMethod, setRefundMethod] = useState('cash');
  const [refundReference, setRefundReference] = useState('');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  // Exchange positive difference payment state
  const [exchangePayMethod, setExchangePayMethod] = useState('cash');
  const [exchangeCashGiven, setExchangeCashGiven] = useState(null);
  const [exchangeTransfer, setExchangeTransfer] = useState(null);
  const [exchangeTransferErr, setExchangeTransferErr] = useState('');
  const [exchangeManualConfirmed, setExchangeManualConfirmed] = useState(false);
  const [exchangeRef, setExchangeRef] = useState('');
  const [simulatingQr, setSimulatingQr] = useState(false);
  const [qrAttempt, setQrAttempt] = useState(0);

  useEffect(() => {
    storeInvoiceApi.getInvoices({ channel: 'pos', status: 'completed', page: 0, size: 5 })
      .then((res) => setRecentInvoices(res?.items || []))
      .catch(() => setRecentInvoices([]));
  }, []);

  const lookupCode = useCallback(async (invoiceCodeText) => {
    const clean = String(invoiceCodeText || '').trim();
    if (!clean) return;
    setError('');
    setBusy(true);
    try {
      const found = await posApi.getReturnable(clean);
      setInvoice(found);
      setQuantities({});
      setReplacements({});
      setExchangeTransfer(null);
      setExchangeManualConfirmed(false);
      setExchangeRef('');
      const lists = {};
      await Promise.all((found.lines || []).filter((line) => line.variantId).map(async (line) => {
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
  }, []);

  const find = async (event) => {
    event?.preventDefault();
    await lookupCode(code);
  };

  const lines = invoice?.lines || [];
  const chosen = lines.filter((line) => (quantities[line.invoiceDetailId] || 0) > 0);
  const exchangeItems = mode === 'exchange'
    ? chosen
      .map((line) => {
        const v = replacements[line.invoiceDetailId];
        return v ? { variantId: v.variantId, price: v.price, quantity: quantities[line.invoiceDetailId] } : null;
      })
      .filter(Boolean)
    : [];

  const summary = computeReturnSummary({
    lines,
    quantities,
    exchangeItems,
    mode,
  });
  const { returnedValue, exchangeTotal, customerPayMore, refundAmount } = summary;
  const missingReplacement = mode === 'exchange' && chosen.some((line) => !replacements[line.invoiceDetailId]);

  useEffect(() => {
    if (mode === 'exchange' && customerPayMore > 0 && exchangePayMethod === 'cash') {
      setExchangeCashGiven(Math.round(customerPayMore));
    } else if (customerPayMore === 0) {
      setExchangeCashGiven(null);
    }
  }, [mode, customerPayMore, exchangePayMethod]);

  const showExchangeQr = Boolean(invoice?.returnable) && mode === 'exchange' && customerPayMore > 0 && exchangePayMethod === 'bank_transfer' && !missingReplacement;
  const expectedQrAmount = Math.round(customerPayMore);
  const { qrPaid, actualReceived } = evaluateTransferStatus(exchangeTransfer, expectedQrAmount);

  useEffect(() => {
    if (!showExchangeQr) {
      setExchangeTransfer(null);
      setExchangeTransferErr('');
      return undefined;
    }
    let cancelled = false;
    setExchangeTransfer(null);
    setExchangeTransferErr('');
    setExchangeManualConfirmed(false);
    const timer = setTimeout(() => {
      posApi.createTransfer(expectedQrAmount)
        .then((created) => {
          if (cancelled) return;
          setExchangeTransfer(created);
          if (evaluateTransferStatus(created, expectedQrAmount).qrPaid) {
            setExchangeManualConfirmed(true);
          }
        })
        .catch((err) => {
          if (!cancelled) setExchangeTransferErr(err?.message || 'Không tạo được mã QR chuyển khoản.');
        });
    }, 150);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [showExchangeQr, expectedQrAmount, qrAttempt]);

  const exTransferId = exchangeTransfer?.transferId;
  const exTransferPending = exchangeTransfer?.status === 'pending';
  useEffect(() => {
    if (!showExchangeQr || !exTransferId || !exTransferPending) return undefined;
    const timer = setInterval(() => {
      posApi.getTransfer(exTransferId)
        .then((latest) => {
          setExchangeTransfer(latest);
          if (evaluateTransferStatus(latest, expectedQrAmount).qrPaid) {
            setExchangeManualConfirmed(true);
          }
        })
        .catch(() => {});
    }, 2000);
    return () => clearInterval(timer);
  }, [showExchangeQr, exTransferId, exTransferPending, expectedQrAmount]);

  const simulateExchangeQr = async () => {
    if (!exTransferId) return;
    setSimulatingQr(true);
    try {
      const latest = await posApi.simulateTransfer(exTransferId);
      setExchangeTransfer(latest);
      if (evaluateTransferStatus(latest, expectedQrAmount).qrPaid) {
        setExchangeManualConfirmed(true);
      }
    } finally {
      setSimulatingQr(false);
    }
  };

  const submit = async () => {
    const check = validatePosReturnState({
      chosenCount: chosen.length,
      reason,
      mode,
      missingReplacement,
      refundAmount,
      refundMethod,
      customerPayMore,
      exchangePayMethod,
      exchangeCashGiven: exchangeCashGiven ?? customerPayMore,
      exchangeQrPaid: qrPaid,
      exchangeManualConfirmed,
    });
    if (!check.valid) {
      setError(check.error);
      return;
    }

    setBusy(true);
    setError('');
    try {
      const payload = {
        invoiceId: invoice.invoiceId,
        lines: chosen.map((line) => ({ invoiceDetailId: line.invoiceDetailId, quantity: quantities[line.invoiceDetailId] })),
        reason: reason.trim(),
        refundMethod,
        refundReference: refundMethod === 'bank_transfer' && refundReference.trim() ? refundReference.trim() : null,
      };
      if (mode === 'exchange') {
        payload.exchangeItems = chosen.map((line) => ({ variantId: replacements[line.invoiceDetailId].variantId, quantity: quantities[line.invoiceDetailId] }));
        if (customerPayMore > 0) {
          if (exchangePayMethod === 'bank_transfer') {
            payload.payments = [{
              method: 'bank_transfer',
              amount: expectedQrAmount,
              transferId: exchangeTransfer?.transferId ?? null,
              note: exchangeRef.trim() || (!qrPaid && exchangeManualConfirmed ? 'Thu ngân xác nhận đã nhận chuyển khoản' : exchangeTransfer?.transferCode || null),
            }];
          } else {
            payload.payments = [{
              method: 'cash',
              amount: expectedQrAmount,
              cashGiven: Math.max(expectedQrAmount, Number(exchangeCashGiven) || expectedQrAmount),
            }];
          }
        } else {
          payload.payments = [];
        }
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
          <input value={code} onChange={(event) => setCode(event.target.value)} autoFocus placeholder="Mã hoá đơn trên phiếu, VD POS00001"
            aria-label="Mã hoá đơn" className="flex-1 input-field font-mono" />
          <button type="submit" disabled={busy} className="px-4 rounded-xl bg-gray-900 text-white inline-flex items-center gap-1.5 disabled:opacity-50">
            <Search className="w-4 h-4" /> Tìm
          </button>
        </form>

        {recentInvoices.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-xs text-gray-500 mr-1">Đơn gần đây:</span>
            {recentInvoices.map((item) => (
              <button
                key={item.invoiceId}
                type="button"
                onClick={() => {
                  setCode(item.invoiceCode);
                  lookupCode(item.invoiceCode);
                }}
                className={`px-2.5 py-1 rounded-lg border text-xs font-mono transition ${invoice?.invoiceId === item.invoiceId ? 'border-primary-600 bg-primary-50 text-primary-700 font-semibold' : 'border-gray-200 bg-gray-50 text-gray-700 hover:border-primary-300'}`}
              >
                {item.invoiceCode} · {formatCurrency(item.grandTotal)}
              </button>
            ))}
          </div>
        )}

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
                    <button key={key} type="button" onClick={() => { setMode(key); setError(''); }}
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
                          <QuantityStepper value={quantities[line.invoiceDetailId] || 0} min={0} max={line.returnable} size="sm" delay={100} label={`Số lượng trả ${line.sku}`}
                            onCommit={(quantity) => { setQuantities((current) => ({ ...current, [line.invoiceDetailId]: quantity })); setError(''); }} />
                        ) : <span className="text-xs text-gray-400">Đã trả hết</span>}
                      </div>
                      {mode === 'exchange' && (quantities[line.invoiceDetailId] || 0) > 0 && (
                        <select value={replacements[line.invoiceDetailId]?.variantId || ''} aria-label={`Đổi ${line.sku} sang`}
                          onChange={(event) => {
                            setReplacements((current) => ({
                              ...current,
                              [line.invoiceDetailId]: (variantsOf[line.invoiceDetailId] || []).find((variant) => variant.variantId === Number(event.target.value)),
                            }));
                            setError('');
                          }}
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

                <div>
                  <span className="text-gray-700 font-medium block mb-1.5">Lý do</span>
                  <div className="flex flex-wrap gap-1.5 mb-2">
                    {POS_RETURN_REASONS.map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => { setReason(preset); setError(''); }}
                        className={`px-2.5 py-1 rounded-lg border text-xs font-medium ${reason === preset ? 'border-primary-600 bg-primary-50 text-primary-700' : 'border-gray-200 text-gray-600 hover:bg-gray-50'}`}
                      >
                        {preset}
                      </button>
                    ))}
                  </div>
                  <input value={reason} onChange={(event) => { setReason(event.target.value); setError(''); }} maxLength={255} className="w-full input-field"
                    placeholder="VD: áo chật, đổi sang size L" aria-label="Lý do đổi trả" />
                </div>

                <div className="rounded-xl border border-gray-100 p-3 space-y-2">
                  <p className="flex justify-between"><span className="text-gray-500">Giá trị hàng khách trả</span><strong>{formatCurrency(returnedValue)}</strong></p>
                  {mode === 'exchange' && <p className="flex justify-between"><span className="text-gray-500">Hàng đổi sang</span><strong>{formatCurrency(exchangeTotal)}</strong></p>}

                  {mode === 'exchange' && customerPayMore > 0 ? (
                    <div className="pt-2 border-t border-gray-100 space-y-3">
                      <p className="flex justify-between text-primary-700 font-semibold">
                        <span>Khách trả thêm chênh lệch</span>
                        <span>{formatCurrency(customerPayMore)}</span>
                      </p>
                      <div className="flex gap-2">
                        <button type="button" onClick={() => { setExchangePayMethod('cash'); setError(''); }}
                          className={`flex-1 py-2 px-3 rounded-lg border text-xs font-semibold inline-flex items-center justify-center gap-1.5 ${exchangePayMethod === 'cash' ? 'border-primary-600 bg-primary-50 text-primary-700' : 'border-gray-200 text-gray-600'}`}>
                          <Banknote className="w-4 h-4" /> Tiền mặt
                        </button>
                        <button type="button" onClick={() => { setExchangePayMethod('bank_transfer'); setError(''); }}
                          className={`flex-1 py-2 px-3 rounded-lg border text-xs font-semibold inline-flex items-center justify-center gap-1.5 ${exchangePayMethod === 'bank_transfer' ? 'border-primary-600 bg-primary-50 text-primary-700' : 'border-gray-200 text-gray-600'}`}>
                          <Landmark className="w-4 h-4" /> Chuyển khoản QR
                        </button>
                      </div>

                      {exchangePayMethod === 'cash' ? (
                        <div className="flex items-center gap-3">
                          <span className="text-xs text-gray-600 shrink-0">Khách đưa</span>
                          <MoneyInput
                            value={exchangeCashGiven}
                            min={0}
                            aria-label="Tiền khách đưa chênh lệch"
                            onValueChange={(val) => { setExchangeCashGiven(val); setError(''); }}
                            wrapperClassName="flex-1"
                            className="input-field py-1.5 text-right font-semibold"
                          />
                          {(Number(exchangeCashGiven) || 0) > customerPayMore && (
                            <span className="text-xs text-emerald-700 font-semibold shrink-0">
                              Thừa: {formatCurrency(Number(exchangeCashGiven) - customerPayMore)}
                            </span>
                          )}
                        </div>
                      ) : (
                        <div className="rounded-xl border border-gray-200 bg-gray-50/70 p-3 space-y-2.5">
                          {exchangeTransfer?.qrImageUrl ? (
                            <div className="grid grid-cols-[auto,1fr] gap-3 items-start">
                              <div className="relative">
                                <img
                                  src={exchangeTransfer.qrImageUrl}
                                  alt={`Mã QR thu chênh lệch ${formatCurrency(expectedQrAmount)}`}
                                  className={`w-32 h-32 rounded-lg border border-gray-200 bg-white object-contain ${qrPaid ? 'opacity-30' : ''}`}
                                />
                                {qrPaid && (
                                  <span className="absolute inset-0 flex flex-col items-center justify-center text-emerald-700 font-bold text-xs">
                                    <CheckCircle2 className="w-8 h-8" /> Đã nhận tiền
                                  </span>
                                )}
                              </div>
                              <div className="text-xs space-y-1">
                                <p><span className="text-gray-500">Ngân hàng:</span> <b>{exchangeTransfer.bankName}</b></p>
                                <p><span className="text-gray-500">STK:</span> <b className="font-mono">{exchangeTransfer.accountNumber}</b></p>
                                <p><span className="text-gray-500">Số tiền:</span> <b className="text-primary-600">{formatCurrency(exchangeTransfer.amount)}</b></p>
                                <p><span className="text-gray-500">Nội dung:</span> <b className="font-mono">{exchangeTransfer.transferCode}</b></p>
                                {exchangeTransfer.status === 'pending' && (
                                  <p className="inline-flex items-center gap-1 text-amber-700 font-medium">
                                    <Loader2 className="w-3.5 h-3.5 animate-spin" /> Đang chờ tiền về…
                                  </p>
                                )}
                                {qrPaid && (
                                  <p className="text-emerald-700 font-semibold">Đã nhận {formatCurrency(actualReceived)}</p>
                                )}
                                {exchangeTransfer.canSimulate && exchangeTransfer.status === 'pending' && (
                                  <button type="button" onClick={simulateExchangeQr} disabled={simulatingQr}
                                    className="mt-1 block px-2.5 py-1 rounded-lg border border-dashed border-gray-400 bg-white text-gray-700 hover:bg-gray-100 disabled:opacity-50">
                                    {simulatingQr ? 'Đang giả lập…' : 'Giả lập khách đã chuyển khoản (demo)'}
                                  </button>
                                )}
                              </div>
                            </div>
                          ) : (
                            <div className="flex items-center justify-between text-xs text-gray-600">
                              <span className="inline-flex items-center gap-1.5">
                                {!exchangeTransferErr && <Loader2 className="w-3.5 h-3.5 animate-spin text-primary-600" />}
                                {exchangeTransferErr || `Đang tạo mã QR thu ${formatCurrency(expectedQrAmount)}…`}
                              </span>
                              {exchangeTransferErr && (
                                <button type="button" onClick={() => setQrAttempt((n) => n + 1)} className="text-primary-600 underline inline-flex items-center gap-1">
                                  <RefreshCw className="w-3 h-3" /> Thử lại
                                </button>
                              )}
                            </div>
                          )}

                          {!qrPaid && (
                            <>
                              <label className={`flex items-center gap-2 rounded-lg border p-2 text-xs cursor-pointer ${exchangeManualConfirmed ? 'border-emerald-300 bg-emerald-50 text-emerald-800' : 'border-amber-200 bg-amber-50 text-amber-900'}`}>
                                <input type="checkbox" checked={exchangeManualConfirmed}
                                  onChange={(e) => { setExchangeManualConfirmed(e.target.checked); setError(''); }}
                                  className="w-3.5 h-3.5 accent-emerald-600" />
                                <span>Đã thấy {formatCurrency(expectedQrAmount)} chuyển khoản về tài khoản shop</span>
                              </label>
                              <input value={exchangeRef} onChange={(e) => setExchangeRef(e.target.value)} maxLength={60}
                                placeholder="Mã giao dịch (không bắt buộc)" className="input-field py-1.5 text-xs font-mono" />
                            </>
                          )}
                        </div>
                      )}
                    </div>
                  ) : (
                    <>
                      <p className="flex justify-between text-emerald-700 font-semibold">
                        <span>Hoàn cho khách</span>
                        <span>{formatCurrency(refundAmount)}</span>
                      </p>
                      {refundAmount > 0 && (
                        <div className="space-y-2 pt-1">
                          <div className="flex gap-2">
                            {[['cash', 'Tiền mặt (lấy từ két)'], ['bank_transfer', 'Chuyển khoản']].map(([key, label]) => (
                              <button key={key} type="button" onClick={() => setRefundMethod(key)}
                                className={`px-3 py-1.5 rounded-lg border text-xs font-semibold ${refundMethod === key ? 'border-primary-600 bg-primary-50 text-primary-700' : 'border-gray-200 text-gray-600'}`}>
                                {label}
                              </button>
                            ))}
                          </div>
                          {refundMethod === 'bank_transfer' && (
                            <input
                              value={refundReference}
                              onChange={(e) => setRefundReference(e.target.value)}
                              maxLength={80}
                              placeholder="Mã giao dịch chuyển khoản hoàn (không bắt buộc)"
                              className="input-field w-full py-1.5 text-xs font-mono"
                            />
                          )}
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

