import { useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import Modal from '../../../components/ui/Modal';
import { MoneyInput } from '../../../components/ui/NumberInput';
import useUnsavedChanges from '../../../hooks/useUnsavedChanges';
import { formatNumber } from '../../../utils/numberFormat';
import { REVISION_SUGGESTIONS } from '../../../utils/customRequestConstants';
import { formatDate } from '../../../utils/formatDate';

const MAX_FEE = 2000000;
const MIN_NOTE = 5;

const ModalButtons = ({ onCancel, onConfirm, saving, confirmText, danger }) => (
  <>
    <button type="button" onClick={onCancel} disabled={saving} className="px-4 py-2 rounded-xl border border-gray-200 text-sm">Hủy</button>
    <button type="button" onClick={onConfirm} disabled={saving}
      className={`px-4 py-2 rounded-xl text-white text-sm font-medium inline-flex items-center gap-2 disabled:opacity-60 ${danger ? 'bg-red-600 hover:bg-red-700' : 'bg-primary-600 hover:bg-primary-700'}`}>
      {saving && <Loader2 className="w-4 h-4 animate-spin" />} {confirmText}
    </button>
  </>
);

/** Approve: final fee (VN money format, 0 - 2.000.000, pre-filled with the estimate) and an optional note. */
export const ApproveModal = ({ open, request, quoteValidDays = 14, saving, error, onCancel, onConfirm }) => {
  const estimate = Math.round(Number(request?.estimatedFee || 0));
  const [fee, setFee] = useState(null);
  const [note, setNote] = useState('');
  const [localError, setLocalError] = useState('');
  const [expiresOn, setExpiresOn] = useState(null);
  const { guardClose } = useUnsavedChanges(open && !saving && (fee !== estimate || Boolean(note.trim())));
  const cancel = guardClose(onCancel);

  useEffect(() => {
    if (open) {
      setFee(Math.round(Number(request?.estimatedFee || 0)));
      setNote('');
      setLocalError('');
      setExpiresOn(new Date(Date.now() + quoteValidDays * 86400000));
    }
  }, [open, request, quoteValidDays]);

  const confirm = () => {
    if (fee === null || fee < 0 || fee > MAX_FEE) {
      setLocalError('Phí custom chốt phải từ 0 đến 2.000.000 ₫');
      return;
    }
    onConfirm({ status: 'approved', extraFee: fee, staffNote: note.trim() || null });
  };

  return (
    <Modal open={open} title={`Duyệt mẫu ${request?.requestCode || ''}`} size="sm" onClose={cancel} closeDisabled={saving}
      footer={<ModalButtons onCancel={cancel} onConfirm={confirm} saving={saving} confirmText="Duyệt mẫu" />}>
      <label htmlFor="approveFee" className="block text-sm font-medium text-gray-700 mb-1">Phí custom chốt (₫)</label>
      <MoneyInput id="approveFee" value={fee} onValueChange={(value) => { setFee(value); setLocalError(''); }}
        min={0} max={MAX_FEE} allowEmpty={false} label="Phí custom chốt" messages={{ range: 'Phí custom chốt phải từ 0 đến 2.000.000 ₫' }}
        className="input-field py-2 text-lg font-semibold" />
      <p className="text-xs text-gray-500 mt-1">Phí dự kiến của hệ thống: {formatNumber(request?.estimatedFee || 0)} ₫</p>
      <label htmlFor="approveNote" className="block text-sm font-medium text-gray-700 mt-4 mb-1">Ghi chú cho khách (không bắt buộc)</label>
      <textarea id="approveNote" rows={2} maxLength={1000} value={note} onChange={(event) => setNote(event.target.value)} className="input-field resize-y" />
      <p className="text-sm text-emerald-700 bg-emerald-50 rounded-xl px-3 py-2 mt-4">Báo giá hiệu lực tới {expiresOn ? formatDate(expiresOn) : '—'}</p>
      {(localError || error) && <p className="text-sm text-red-600 mt-3">{localError || error}</p>}
    </Modal>
  );
};

/** Request revision or reject: reason required (min 5 chars); rejecting also needs an explicit confirmation. */
export const ReasonModal = ({ open, request, kind, saving, error, onCancel, onConfirm }) => {
  const [reason, setReason] = useState('');
  const [confirmed, setConfirmed] = useState(false);
  const [localError, setLocalError] = useState('');
  const reject = kind === 'reject';
  const { guardClose } = useUnsavedChanges(open && !saving && Boolean(reason.trim()));
  const cancel = guardClose(onCancel);

  useEffect(() => {
    if (open) {
      setReason('');
      setConfirmed(false);
      setLocalError('');
    }
  }, [open]);

  const confirm = () => {
    if (reason.trim().length < MIN_NOTE) {
      setLocalError(`Vui lòng nhập lý do (tối thiểu ${MIN_NOTE} ký tự)`);
      return;
    }
    if (reject && !confirmed) {
      setLocalError('Vui lòng xác nhận từ chối yêu cầu');
      return;
    }
    onConfirm({ status: reject ? 'rejected' : 'revision_required', staffNote: reason.trim() });
  };

  return (
    <Modal open={open} title={`${reject ? 'Từ chối' : 'Yêu cầu chỉnh sửa'} ${request?.requestCode || ''}`} size="sm"
      onClose={cancel} closeDisabled={saving}
      footer={<ModalButtons onCancel={cancel} onConfirm={confirm} saving={saving} danger={reject}
        confirmText={reject ? 'Từ chối' : 'Gửi yêu cầu chỉnh sửa'} />}>
      {!reject && (
        <div className="flex flex-wrap gap-2 mb-3">
          {REVISION_SUGGESTIONS.map((suggestion) => (
            <button key={suggestion} type="button" onClick={() => { setReason(suggestion); setLocalError(''); }}
              className="px-3 py-1.5 rounded-full bg-orange-50 text-orange-700 text-xs hover:bg-orange-100">
              {suggestion}
            </button>
          ))}
        </div>
      )}
      <label htmlFor="staffReason" className="block text-sm font-medium text-gray-700 mb-1">Lý do (khách sẽ nhìn thấy) *</label>
      <textarea id="staffReason" rows={3} maxLength={1000} value={reason}
        onChange={(event) => { setReason(event.target.value); setLocalError(''); }} className="input-field resize-y" />
      {reject && (
        <label className="flex items-center gap-2 mt-3 text-sm text-gray-700">
          <input type="checkbox" checked={confirmed} onChange={(event) => setConfirmed(event.target.checked)} className="rounded text-red-600" />
          Tôi xác nhận từ chối yêu cầu này (không thể hoàn tác)
        </label>
      )}
      {(localError || error) && <p className="text-sm text-red-600 mt-3">{localError || error}</p>}
    </Modal>
  );
};
