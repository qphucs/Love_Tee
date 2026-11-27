import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, Copy, PartyPopper } from 'lucide-react';
import Modal from '../../components/ui/Modal';
import { formatDateTime } from '../../utils/formatDate';
import toast from '../../components/feedback/toastStore';

/** Congratulation after claiming: the voucher (code, value, expiry, copy, use now), the points or the gift. */
const ClaimResultModal = ({ result, onClose }) => {
  const [copied, setCopied] = useState(false);
  if (!result) return null;
  const { voucher, reward } = result;

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(voucher.code);
      toast.success(`Đã sao chép mã ${voucher.code}`);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // the code stays visible
    }
  };

  return (
    <Modal open title="Chúc mừng hai bạn!" size="sm" onClose={onClose}
      footer={<button type="button" onClick={onClose} className="px-4 py-2 rounded-xl border border-gray-200 text-sm">Đóng</button>}>
      <div className="text-center">
        <span className="mx-auto w-14 h-14 rounded-full bg-pinky-100 text-primary-600 flex items-center justify-center mb-3">
          <PartyPopper className="w-7 h-7" />
        </span>
        <p className="text-sm text-gray-500">Quà cột mốc {reward.milestoneName}</p>
        {voucher ? (
          <>
            <div className="mt-4 rounded-2xl border-2 border-dashed border-primary-300 bg-pinky-50 p-4">
              <p className="font-mono text-2xl font-extrabold tracking-wider text-primary-600">{voucher.code}</p>
              {voucher.label && <p className="mt-1 text-sm font-semibold text-primary-700">{voucher.label}</p>}
              <p className="text-sm text-gray-700 mt-1">{voucher.summary}</p>
              {voucher.expiresAt && <p className="text-xs text-gray-500 mt-1">Hạn dùng đến {formatDateTime(voucher.expiresAt)} · dùng chung cho cả hai, dùng một lần</p>}
            </div>
            <div className="mt-4 flex justify-center gap-2">
              <button type="button" onClick={copy} className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-primary-200 text-sm font-semibold text-primary-600 hover:bg-primary-50">
                {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />} {copied ? 'Đã sao chép' : 'Sao chép mã'}
              </button>
              <Link to="/cart" className="btn-primary px-4 py-2 text-sm">Dùng ngay</Link>
            </div>
          </>
        ) : (
          <p className="mt-4 text-lg font-semibold text-gray-900">
            {result.rewardPoints ? `+${result.rewardPoints} điểm chung (tổng ${result.sharedPoints} điểm)` : result.message}
          </p>
        )}
      </div>
    </Modal>
  );
};

export default ClaimResultModal;
