import { useCallback, useEffect, useState } from 'react';
import { Gift, PackageCheck } from 'lucide-react';
import { adminMilestoneApi } from '../../../services/adminApi';
import ConfirmDialog from '../../../components/admin/ConfirmDialog';
import Loading from '../../../components/shared/Loading';
import ErrorState from '../../../components/shared/ErrorState';
import { formatDateTime } from '../../../utils/formatDate';

const Member = ({ member }) => member && (
  <p className="text-xs text-gray-600">{member.fullName} · <span className="font-mono">{member.phone}</span></p>
);

/** "Quà cần trao": gifts claimed by couples and not handed over yet; manager / admin mark them "Đã trao". */
const GiftsTab = ({ canEdit, onNotice }) => {
  const [gifts, setGifts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [handing, setHanding] = useState(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setGifts(await adminMilestoneApi.gifts());
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const fulfill = async () => {
    setBusy(true);
    try {
      await adminMilestoneApi.fulfill(handing.rewardId);
      onNotice({ type: 'success', text: `Đã trao quà ${handing.milestoneName} cho ${handing.coupleName}` });
      await load();
    } catch (err) {
      onNotice({ type: 'error', text: err.message });
    } finally {
      setBusy(false);
      setHanding(null);
    }
  };

  if (loading) return <Loading text="Đang tải quà cần trao..." />;
  if (error) return <ErrorState title="Không tải được quà cần trao" message={error.message} onRetry={load} />;

  return (
    <>
      {gifts.length === 0 ? (
        <p className="text-center text-sm text-gray-500 py-16 bg-white rounded-2xl border border-gray-100">Không có quà nào đang chờ trao.</p>
      ) : (
        <ul className="space-y-3">
          {gifts.map((gift) => (
            <li key={gift.rewardId} className="bg-white rounded-2xl border border-gray-100 p-4 flex flex-col sm:flex-row sm:items-center gap-3">
              <span className="w-11 h-11 shrink-0 rounded-xl bg-pinky-50 text-primary-600 flex items-center justify-center"><Gift className="w-5 h-5" /></span>
              <div className="flex-1 min-w-0">
                <p className="font-semibold text-gray-900">{gift.coupleName || `Cặp đôi #${gift.coupleId}`} · {gift.milestoneName} ({gift.requiredDays} ngày)</p>
                {gift.description && <p className="text-sm text-gray-600">{gift.description}</p>}
                <Member member={gift.owner} />
                <Member member={gift.partner} />
                <p className="text-xs text-gray-400 mt-1">Nhận quà lúc {formatDateTime(gift.claimedAt)}</p>
              </div>
              {canEdit && (
                <button type="button" onClick={() => setHanding(gift)}
                  className="px-4 py-2 rounded-xl bg-emerald-600 text-white text-sm font-semibold inline-flex items-center gap-2 hover:bg-emerald-700">
                  <PackageCheck className="w-4 h-4" /> Đã trao
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      <ConfirmDialog
        open={Boolean(handing)}
        title="Xác nhận đã trao quà?"
        message={handing ? `Quà ${handing.milestoneName} của ${handing.coupleName} sẽ được ghi nhận đã trao lúc này và hai bạn nhận được thông báo.` : ''}
        confirmText="Đã trao"
        loading={busy}
        onCancel={() => setHanding(null)}
        onConfirm={fulfill}
      />
    </>
  );
};

export default GiftsTab;
