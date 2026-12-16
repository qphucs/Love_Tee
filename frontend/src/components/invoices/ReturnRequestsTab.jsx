import { useEffect, useState } from 'react';
import useConfirm from '../../hooks/useConfirm';
import useToast from '../../hooks/useToast';
import returnRequestApi from '../../services/returnRequestApi';
import { formatDateTime } from '../../utils/formatDate';
import OnlineReturnModal from './OnlineReturnModal';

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

/** Customers' return requests: approve / reject, then receive the goods (the same window as "Trả hàng" of an order). */
const ReturnRequestsTab = () => {
  const confirm = useConfirm();
  const toast = useToast();
  const [status, setStatus] = useState('pending');
  const [rows, setRows] = useState(null);
  const [version, setVersion] = useState(0);
  const [receiving, setReceiving] = useState(null);

  useEffect(() => {
    let alive = true;
    returnRequestApi.list({ status, size: 50 })
      .then((page) => { if (alive) setRows(page.items); })
      .catch(() => { if (alive) setRows([]); });
    return () => { alive = false; };
  }, [status, version]);
  const reload = () => setVersion((value) => value + 1);

  const approve = (request) => confirm({
    title: `Duyệt yêu cầu ${request.requestCode}?`,
    message: 'Khách được báo gửi hàng về. Tiền chỉ hoàn khi bạn bấm "Nhận hàng".',
    confirmText: 'Duyệt',
    onConfirm: async () => { await returnRequestApi.approve(request.requestId); toast.success('Đã duyệt'); reload(); },
  });
  const reject = (request) => confirm({
    title: `Từ chối yêu cầu ${request.requestCode}?`,
    input: { label: 'Lý do từ chối (khách sẽ đọc)', required: true, requiredMessage: 'Vui lòng ghi lý do' },
    confirmText: 'Từ chối',
    tone: 'danger',
    onConfirm: async (reason) => { await returnRequestApi.reject(request.requestId, reason.trim()); toast.success('Đã từ chối'); reload(); },
  });

  const button = 'px-3 py-1.5 rounded-lg text-xs font-semibold';
  return (
    <div className="list-body space-y-4">
      <div className="bg-white rounded-2xl border border-gray-100 p-4">
        <select value={status} onChange={(event) => setStatus(event.target.value)} aria-label="Trạng thái"
          className="px-3 py-2 border border-gray-200 rounded-xl bg-white text-sm">
          <option value="pending">Chờ duyệt</option>
          <option value="approved">Đã duyệt, chờ nhận hàng</option>
          <option value="completed">Đã nhận và hoàn tiền</option>
          <option value="rejected">Đã từ chối</option>
          <option value="">Tất cả</option>
        </select>
      </div>
      {rows && rows.length === 0 && <p className="text-sm text-gray-500 bg-white rounded-2xl border border-gray-100 p-6">Không có yêu cầu trả hàng nào.</p>}
      {(rows || []).map((request) => (
        <article key={request.requestId} className="bg-white rounded-2xl border border-gray-100 p-4 space-y-2 text-sm">
          <p className="flex flex-wrap justify-between gap-2">
            <span><strong className="font-mono">{request.requestCode}</strong> · đơn {request.invoiceCode} · {request.customerName} {request.customerPhone}</span>
            <span className="text-gray-500">{formatDateTime(request.createdAt)} · <strong>{request.statusLabel}</strong></span>
          </p>
          <p>{request.reasonTypeLabel}: {request.reason}</p>
          <p className="text-gray-500">
            {request.lines.map((line) => `${line.productName} × ${line.quantity}`).join(', ')}
            {' · '}hoàn về {request.refundMethod === 'wallet' ? 'Ví LoveTee' : 'ngân hàng'}
          </p>
          {request.imageCount > 0 && <Photos requestId={request.requestId} count={request.imageCount} />}
          {request.rejectReason && <p className="text-red-600">Lý do từ chối: {request.rejectReason}</p>}
          <div className="flex gap-2">
            {request.status === 'pending' && (
              <>
                <button type="button" onClick={() => approve(request)} className={`${button} bg-primary-600 text-white`}>Duyệt</button>
                <button type="button" onClick={() => reject(request)} className={`${button} border border-red-200 text-red-600`}>Từ chối</button>
              </>
            )}
            {request.status === 'approved' && (
              <button type="button" onClick={() => setReceiving(request)} className={`${button} bg-primary-600 text-white`}>Nhận hàng & hoàn tiền</button>
            )}
          </div>
        </article>
      ))}
      {receiving && (
        <OnlineReturnModal invoiceId={receiving.invoiceId} request={receiving} onClose={() => setReceiving(null)}
          onDone={() => { setReceiving(null); toast.success('Đã nhận hàng trả và hoàn tiền'); reload(); }} />
      )}
    </div>
  );
};

export default ReturnRequestsTab;
