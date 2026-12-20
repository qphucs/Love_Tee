import { useEffect, useState } from 'react';
import useConfirm from '../../hooks/useConfirm';
import useToast from '../../hooks/useToast';
import returnRequestApi from '../../services/returnRequestApi';
import adminWalletApi from '../../services/adminWalletApi';
import { formatCurrency } from '../../utils/formatCurrency';
import { formatDateTime } from '../../utils/formatDate';
import { DetailWindow } from '../ui';
import RefundTransferPanel from '../wallet/RefundTransferPanel';
import OnlineReturnModal from './OnlineReturnModal';
import InvoiceDrawer from './InvoiceDrawer';
import { adminInvoiceApi } from '../../services/adminApi';

/** Photos are private: they are fetched with the token and shown through object URLs. */
const Photos = ({ requestId, count }) => {
  const [urls, setUrls] = useState([]);
  useEffect(() => {
    let alive = true;
    let made = [];
    Promise.all(Array.from({ length: count }, (_, index) => returnRequestApi.image(requestId, index)))
      .then((blobs) => {
        made = blobs.map((blob) => URL.createObjectURL(blob));
        if (alive) setUrls(made);
      })
      .catch(() => {});
    return () => { alive = false; made.forEach((url) => URL.revokeObjectURL(url)); };
  }, [requestId, count]);
  return (
    <div className="flex flex-wrap gap-2">
      {urls.map((url, index) => (
        <a key={url} href={url} target="_blank" rel="noreferrer">
          <img src={url} alt={`Ảnh ${index + 1}`} className="w-20 h-20 object-cover rounded-lg border border-gray-100" />
        </a>
      ))}
    </div>
  );
};

/** Loads one refund slip (full account + QR) and lets the admin confirm the transfer. */
const RefundTransferWindow = ({ refundId, onClose, onDone }) => {
  const [slip, setSlip] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => {
    let alive = true;
    adminWalletApi.refund(refundId, { silent: true })
      .then((loaded) => { if (alive) setSlip(loaded); })
      .catch((err) => { if (alive) setError(err.message || 'Không tải được phiếu hoàn'); });
    return () => { alive = false; };
  }, [refundId]);
  return (
    <DetailWindow open onClose={onClose} title={slip ? `Chuyển khoản hoàn ${formatCurrency(slip.amount)}` : 'Chuyển khoản hoàn tiền'}
      description={slip ? `${slip.refundCode} · đơn ${slip.invoiceCode} · ${slip.customerName || ''}` : ''}>
      {error && <p className="text-sm text-red-600">{error}</p>}
      {!slip && !error && <p className="text-sm text-gray-500">Đang tải…</p>}
      {slip && <RefundTransferPanel refund={slip} onCompleted={onDone} />}
    </DetailWindow>
  );
};

/**
 * One request with its whole invoice (buyer, receiver, items with photos, payment, earlier returns, history) and the
 * actions of the request on top: no need to go to "Quản lý hóa đơn" to finish it.
 */
const RequestWithInvoice = ({ request, onClose, onApprove, onReject, onReceive, onChanged }) => {
  const button = 'px-3 py-2 rounded-xl text-sm font-semibold';
  const [version, setVersion] = useState(0); // reloads the invoice after an action
  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-gray-900/40" onClick={onClose} />
      <div role="dialog" aria-modal="true" aria-label={`Yêu cầu ${request.requestCode}`}
        className="relative w-full max-w-3xl max-h-[92vh] flex flex-col gap-3 overflow-y-auto">
        <section className="bg-white rounded-2xl shadow-xl p-5 space-y-2 text-sm">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <p className="text-xs uppercase tracking-wide text-gray-500">{request.channel === 'counter' ? 'Đổi hàng tại quầy' : 'Yêu cầu trả hàng online'}</p>
              <h2 className="text-lg font-bold font-mono text-gray-900">{request.requestCode} <span className="text-sm font-semibold font-sans text-primary-700">· {request.statusLabel}</span></h2>
            </div>
            <button type="button" onClick={onClose} className="text-sm text-gray-500 hover:text-gray-800">Đóng</button>
          </div>
          <p>{request.channel === 'counter' ? `Lý do: ${request.reason}` : `${request.reasonTypeLabel}: ${request.reason}`}</p>
          <p className="text-gray-600">
            Trả: {request.lines.map((line) => `${line.productName} ${line.option || ''} × ${line.quantity}${line.defective ? ' (hàng lỗi)' : ''}`).join(', ')}
            {request.exchangeItems?.length > 0 && <> → đổi sang {request.exchangeItems.map((item) => `${item.productName} ${item.option || ''} × ${item.quantity}`).join(', ')}</>}
          </p>
          {request.channel !== 'counter' && <p className="text-gray-600">Tiền hoàn: về <strong>Ví LoveTee</strong> của khách khi bạn nhận hàng.</p>}
          {request.imageCount > 0 && <Photos requestId={request.requestId} count={request.imageCount} />}
          {request.rejectReason && <p className="text-red-600">Lý do từ chối: {request.rejectReason}</p>}
          {request.refund && (
            <p className="text-emerald-700 font-medium">Phiếu {request.refund.refundCode}: {formatCurrency(request.refund.amount)} · {request.refund.statusLabel}</p>
          )}
          <div className="flex flex-wrap gap-2 pt-1">
            {request.status === 'pending' && (
              <>
                <button type="button" onClick={async () => { if (await onApprove(request)) { setVersion((v) => v + 1); onChanged(); } }}
                  className={`${button} bg-primary-600 text-white`}>Duyệt</button>
                <button type="button" onClick={async () => { if (await onReject(request)) { setVersion((v) => v + 1); onChanged(); } }}
                  className={`${button} border border-red-200 text-red-600`}>Từ chối</button>
              </>
            )}
            {request.status === 'approved' && request.channel !== 'counter' && (
              <button type="button" onClick={() => onReceive(request)} className={`${button} bg-primary-600 text-white`}>Nhận hàng & hoàn tiền về ví</button>
            )}
            {request.status === 'approved' && request.channel === 'counter' && (
              <span className="text-xs text-emerald-700 self-center">Chờ nhân viên quầy đưa hàng và xác nhận đổi</span>
            )}
          </div>
        </section>
        <div className="bg-white rounded-2xl shadow-xl">
          <InvoiceDrawer key={`${request.invoiceId}-${version}-${request.status}`} api={adminInvoiceApi} invoiceId={request.invoiceId}
            inline onClose={onClose} onChanged={onChanged} showCustomLinks />
        </div>
      </div>
    </div>
  );
};

/**
 * Return requests: online ones sent by customers (approve, then receive the goods) and counter ones sent by sellers
 * (approve, then the seller completes them at the counter).
 */
const ReturnRequestsTab = ({ onChanged }) => {
  const confirm = useConfirm();
  const toast = useToast();
  const [status, setStatus] = useState('open'); // to handle: waiting for approval, or approved and waiting for the goods
  const [channel, setChannel] = useState('');
  const [rows, setRows] = useState(null);
  const [version, setVersion] = useState(0);
  const [receiving, setReceiving] = useState(null);
  const [transferring, setTransferring] = useState(null);
  const [viewing, setViewing] = useState(null); // request opened with its whole invoice

  useEffect(() => {
    let alive = true;
    returnRequestApi.list({ status, channel, size: 50 })
      .then((page) => { if (alive) setRows(page.items); })
      .catch(() => { if (alive) setRows([]); });
    return () => { alive = false; };
  }, [status, channel, version]);
  const reload = () => setVersion((value) => value + 1);

  const approve = (request) => confirm({
    title: `Duyệt yêu cầu ${request.requestCode}?`,
    message: request.channel === 'counter'
      ? `${request.createdBy || 'Nhân viên quầy'} được báo đưa hàng đổi cho khách rồi bấm "Đã đưa hàng – xác nhận đổi".`
      : 'Khách được báo gửi hàng về. Khi hàng về tới shop, bấm "Nhận hàng & hoàn tiền về ví" ngay tại yêu cầu này.',
    confirmText: 'Duyệt',
    onConfirm: async () => { await returnRequestApi.approve(request.requestId); toast.success('Đã duyệt'); reload(); },
  });
  const reject = (request) => confirm({
    title: `Từ chối yêu cầu ${request.requestCode}?`,
    input: { label: request.channel === 'counter' ? 'Lý do từ chối (nhân viên quầy và khách sẽ đọc)' : 'Lý do từ chối (khách sẽ đọc)',
      required: true, requiredMessage: 'Vui lòng ghi lý do' },
    confirmText: 'Từ chối',
    tone: 'danger',
    onConfirm: async (reason) => { await returnRequestApi.reject(request.requestId, reason.trim()); toast.success('Đã từ chối'); reload(); },
  });

  const button = 'px-3 py-1.5 rounded-lg text-xs font-semibold';
  return (
    <div className="list-body space-y-4">
      <div className="bg-white rounded-2xl border border-gray-100 p-4 flex flex-wrap gap-2">
        <select value={channel} onChange={(event) => setChannel(event.target.value)} aria-label="Kênh"
          className="px-3 py-2 border border-gray-200 rounded-xl bg-white text-sm">
          <option value="">Online + tại quầy</option>
          <option value="online">Online (khách gửi)</option>
          <option value="counter">Tại quầy (nhân viên lập)</option>
        </select>
        <select value={status} onChange={(event) => setStatus(event.target.value)} aria-label="Trạng thái"
          className="px-3 py-2 border border-gray-200 rounded-xl bg-white text-sm">
          <option value="open">Cần xử lý</option>
          <option value="pending">Chờ duyệt</option>
          <option value="approved">Đã duyệt, chờ nhận hàng / chờ quầy đưa hàng</option>
          <option value="completed">Đã hoàn tất</option>
          <option value="rejected">Đã từ chối</option>
          <option value="">Tất cả</option>
        </select>
      </div>
      {rows && rows.length === 0 && <p className="text-sm text-gray-500 bg-white rounded-2xl border border-gray-100 p-6">Không có yêu cầu trả hàng nào.</p>}
      {(rows || []).map((request) => (
        <article key={request.requestId} className="bg-white rounded-2xl border border-gray-100 p-4 space-y-2 text-sm">
          <p className="flex flex-wrap justify-between gap-2">
            <span>
              <strong className="font-mono">{request.requestCode}</strong>
              <span className={`ml-2 px-1.5 py-0.5 rounded text-[11px] font-semibold ${request.channel === 'counter' ? 'bg-violet-100 text-violet-700' : 'bg-sky-100 text-sky-700'}`}>
                {request.channel === 'counter' ? 'Tại quầy' : 'Online'}
              </span>
              {' · '}{request.posInvoice ? 'hoá đơn' : 'đơn'} {request.invoiceCode} · {request.customerName} {request.customerPhone}
            </span>
            <span className="text-gray-500">{formatDateTime(request.createdAt)} · <strong>{request.statusLabel}</strong></span>
          </p>
          {request.channel === 'counter' ? <p>Lý do: {request.reason}</p> : <p>{request.reasonTypeLabel}: {request.reason}</p>}
          <p className="text-gray-500">
            {request.lines.map((line) => `${line.productName} × ${line.quantity}${line.defective ? ' (hàng lỗi, huỷ)' : ''}`).join(', ')}
            {request.exchangeItems?.length > 0 && (
              <> → đổi sang {request.exchangeItems.map((item) => `${item.productName} ${item.option || ''} × ${item.quantity}`).join(', ')}</>
            )}
            {request.channel !== 'counter' && <>{' · '}hoàn {request.refundMethod === 'wallet' ? 'về Ví LoveTee'
              : `chuyển khoản${request.refundBankName ? ` ${request.refundBankName} ${request.refundAccountNumber} (${request.refundAccountHolder})` : ''}`}</>}
          </p>
          {request.channel === 'counter' && (
            <p className="text-xs text-gray-500">
              Lập bởi {request.createdBy || '—'}{request.processedBy ? ` · xử lý: ${request.processedBy}` : ''}
              {request.completedAt ? ` · hoàn tất ${formatDateTime(request.completedAt)}${request.completedBy ? ` bởi ${request.completedBy}` : ''}` : ''}
            </p>
          )}
          {request.imageCount > 0 && <Photos requestId={request.requestId} count={request.imageCount} />}
          {request.rejectReason && <p className="text-red-600">Lý do từ chối: {request.rejectReason}</p>}
          {request.refund && (
            <p className={request.refund.status === 'pending' ? 'text-amber-700 font-medium' : 'text-emerald-700'}>
              Phiếu {request.refund.refundCode}: {formatCurrency(request.refund.amount)}
              {request.refund.method === 'wallet' ? ' · đã cộng vào Ví LoveTee' : ` · ${request.refund.statusLabel}`}
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => setViewing(request)} className={`${button} border border-gray-200 text-gray-700`}>Xem chi tiết đơn</button>
            {request.status === 'pending' && (
              <>
                <button type="button" onClick={() => approve(request)} className={`${button} bg-primary-600 text-white`}>Duyệt</button>
                <button type="button" onClick={() => reject(request)} className={`${button} border border-red-200 text-red-600`}>Từ chối</button>
              </>
            )}
            {request.status === 'approved' && request.channel === 'counter' && (
              <span className="text-xs text-emerald-700 self-center">Chờ nhân viên quầy đưa hàng và xác nhận đổi</span>
            )}
            {request.status === 'approved' && request.channel !== 'counter' && (
              <button type="button" onClick={() => setReceiving(request)} className={`${button} bg-primary-600 text-white`}>Nhận hàng & hoàn tiền về ví</button>
            )}
            {request.refund?.method === 'bank_transfer' && (
              <button type="button" onClick={() => setTransferring(request.refund.refundId)}
                className={`${button} ${request.refund.status === 'pending' ? 'bg-amber-500 text-white' : 'border border-gray-200 text-gray-700'}`}>
                {request.refund.status === 'pending' ? 'Chuyển khoản hoàn tiền' : 'Xem chuyển khoản'}
              </button>
            )}
          </div>
        </article>
      ))}
      {transferring && (
        <RefundTransferWindow refundId={transferring} onClose={() => setTransferring(null)}
          onDone={() => { setTransferring(null); toast.success('Đã xác nhận chuyển khoản, khách đã được báo'); reload(); onChanged?.(); }} />
      )}
      {viewing && (
        <RequestWithInvoice request={rows?.find((row) => row.requestId === viewing.requestId) || viewing}
          onClose={() => setViewing(null)}
          onApprove={async (request) => {
            const ok = await approve(request);
            if (ok) setViewing({ ...request, status: 'approved', statusLabel: 'Đã duyệt, chờ nhận hàng' });
            return ok;
          }}
          onReject={async (request) => {
            const ok = await reject(request);
            if (ok) setViewing({ ...request, status: 'rejected', statusLabel: 'Đã từ chối', rejectReason: ok === true ? request.rejectReason : ok });
            return ok;
          }}
          onReceive={(request) => setReceiving(request)} onChanged={() => { reload(); onChanged?.(); }} />
      )}
      {receiving && (
        <OnlineReturnModal invoiceId={receiving.invoiceId} request={receiving} onClose={() => setReceiving(null)}
          onDone={() => { setReceiving(null); setViewing(null); toast.success('Đã nhận hàng trả, tiền đã vào Ví LoveTee của khách'); reload(); onChanged?.(); }} />
      )}
    </div>
  );
};

export default ReturnRequestsTab;
