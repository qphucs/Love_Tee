import { useCallback, useEffect, useState } from 'react';
import { Edit3, Heart, Loader2, PartyPopper, ShoppingBag, X } from 'lucide-react';
import { adminCoupleApi } from '../../../services/adminApi';
import Loading from '../../../components/shared/Loading';
import ErrorState from '../../../components/shared/ErrorState';
import { formatDate, formatDateTime } from '../../../utils/formatDate';
import { formatCurrency } from '../../../utils/formatCurrency';
import { CHANNEL_LABELS } from '../../../components/invoices/invoiceLabels';
import { COUPLE_STATUS, REWARD_STATUS } from './coupleStatus';
import LoveCounterText from './LoveCounterText';
import useToast from '../../../hooks/useToast';
import { todayIso } from '../../../utils/dateRange';
const VOUCHER_STATUS = { available: 'Còn dùng', used: 'Đã dùng', expired: 'Hết hạn', cancelled: 'Đã hủy' };

const Member = ({ title, member }) => (
  <div>
    <p className="text-gray-500">{title}</p>
    {member ? (
      <>
        <p className="font-medium text-gray-900">{member.fullName}</p>
        <p className="text-gray-600">{member.customerCode} · {member.phone}</p>
      </>
    ) : <p className="text-gray-400">Chưa có</p>}
  </div>
);

const sizesText = (sizes) => (sizes?.length ? sizes.map((item) => `${item.size} (${item.quantity})`).join(' · ') : 'Chưa mua');

/**
 * What the shop knows about the couple since they paired: the next moment to congratulate them on, what they spent
 * together, the sizes each one buys and a timeline (pairing, milestones reached, orders), newest first.
 */
const CoupleInsightSection = ({ couple, detail }) => {
  const { insight } = detail;
  const events = [
    couple.pairedAt && { at: couple.pairedAt, icon: Heart, text: 'Hai bạn ghép đôi trên LoveTee' },
    ...detail.rewards.map((reward) => ({ at: reward.achievedAt, icon: PartyPopper, text: `Đạt mốc ${reward.milestoneName}` })),
    ...insight.latestOrders.map((order) => ({
      at: order.createdAt,
      icon: ShoppingBag,
      text: `${order.buyerName || 'Khách'} mua ${order.invoiceCode} · ${formatCurrency(order.grandTotal)} (${CHANNEL_LABELS[order.channel] || order.channel})`,
    })),
  ].filter(Boolean).sort((a, b) => new Date(b.at) - new Date(a.at));

  return (
    <section className="space-y-3">
      <h3 className="font-semibold text-gray-900">Thấu hiểu cặp đôi</h3>
      <div className={`rounded-2xl px-4 py-3 ${insight.daysToNextMoment <= 7 ? 'bg-amber-50 text-amber-800' : 'bg-rose-50 text-rose-700'}`}>
        <p className="font-semibold inline-flex items-center gap-1.5"><PartyPopper className="w-4 h-4" /> {insight.nextMomentName}</p>
        <p className="text-xs mt-0.5">
          {insight.daysToNextMoment === 0 ? 'Hôm nay' : `Còn ${insight.daysToNextMoment} ngày`} (ngày yêu thứ {insight.nextMomentDays}).
          {' '}Gửi lời chúc ở tab Lịch kỷ niệm.
        </p>
      </div>
      <dl className="grid grid-cols-2 gap-3">
        <div className="rounded-xl border border-gray-100 p-3">
          <dt className="text-xs text-gray-500">Chi tiêu từ khi yêu</dt>
          <dd className="font-bold text-gray-900">{formatCurrency(insight.spentTogether)}</dd>
          <dd className="text-xs text-gray-500">{insight.ordersTogether} đơn của cả hai</dd>
        </div>
        <div className="rounded-xl border border-gray-100 p-3 text-xs space-y-1">
          <dt className="text-gray-500">Size hay mua</dt>
          <dd><span className="text-gray-500">{couple.owner?.fullName}:</span> <strong>{sizesText(insight.ownerSizes)}</strong></dd>
          <dd><span className="text-gray-500">{couple.partner?.fullName}:</span> <strong>{sizesText(insight.partnerSizes)}</strong></dd>
        </div>
      </dl>
      <div>
        <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2">Dòng thời gian</p>
        <ol className="relative border-l border-rose-100 ml-2 space-y-3">
          {events.map((event, index) => {
            const Icon = event.icon;
            return (
              <li key={`${event.at}-${index}`} className="ml-4">
                <span className="absolute -left-2.5 w-5 h-5 rounded-full bg-white border border-rose-200 flex items-center justify-center">
                  <Icon className="w-3 h-3 text-rose-500" />
                </span>
                <p className="text-gray-800">{event.text}</p>
                <p className="text-xs text-gray-400">{formatDateTime(event.at, { seconds: false })}</p>
              </li>
            );
          })}
        </ol>
      </div>
    </section>
  );
};

/**
 * Admin moves the start of an active couple's love-day counter (any past day, also years back). Love days and the
 * milestones reached are counted again by the server.
 */
const LoveStartEditor = ({ couple, onSaved, onCancel }) => {
  const toast = useToast();
  const [value, setValue] = useState(couple.anniversaryDate || couple.pairedAt?.slice(0, 10) || '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const today = todayIso();

  const save = async () => {
    if (!value) { setError('Vui lòng chọn ngày bắt đầu yêu'); return; }
    if (value > today) { setError('Ngày bắt đầu yêu không được ở tương lai'); return; }
    setSaving(true);
    setError('');
    try {
      const detail = await adminCoupleApi.changeLoveStart(couple.coupleId, value);
      toast.success('Đã cập nhật ngày bắt đầu yêu');
      onSaved(detail);
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="mt-1 space-y-1.5">
      <input type="date" value={value} max={today} onChange={(event) => setValue(event.target.value)} aria-label="Ngày bắt đầu yêu"
        className="w-full rounded-lg border border-gray-200 px-2.5 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-primary-200" />
      {error && <p className="text-xs text-red-600">{error}</p>}
      <div className="flex gap-2">
        <button type="button" onClick={save} disabled={saving}
          className="inline-flex items-center gap-1 rounded-lg bg-primary-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-primary-700 disabled:opacity-60">
          {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />} Lưu
        </button>
        <button type="button" onClick={onCancel} disabled={saving}
          className="rounded-lg border border-gray-200 px-3 py-1.5 text-xs font-semibold text-gray-600 hover:bg-gray-50">Hủy</button>
      </div>
      <p className="text-xs text-gray-500">Số ngày yêu đếm lại từ 00:00 ngày này; mốc đủ ngày được trao ngay.</p>
    </div>
  );
};

/** Couple detail: members, love-day counter (real time, start editable while active), insight, rewards, vouchers and points. */
const CoupleDrawer = ({ coupleId, onClose, onChanged }) => {
  const [detail, setDetail] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [editingStart, setEditingStart] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setDetail(await adminCoupleApi.get(coupleId));
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, [coupleId]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    const handleKey = (event) => { if (event.key === 'Escape') onClose(); };
    document.addEventListener('keydown', handleKey);
    return () => document.removeEventListener('keydown', handleKey);
  }, [onClose]);

  const couple = detail?.couple;
  const status = couple ? COUPLE_STATUS[couple.status] || { label: couple.status, className: 'bg-gray-100 text-gray-600' } : null;

  return (
    <div className="fixed inset-0 z-40 flex justify-end">
      <div className="absolute inset-0 bg-gray-900/40" onClick={onClose} />
      <aside role="dialog" aria-modal="true" aria-label="Chi tiết cặp đôi" className="relative w-full max-w-2xl h-full bg-white shadow-xl overflow-y-auto">
        <div className="sticky top-0 bg-white border-b border-gray-100 px-6 py-4 flex items-center justify-between z-10">
          <div className="flex items-center gap-3 min-w-0">
            <Heart className="w-5 h-5 text-primary-500 shrink-0" />
            <h2 className="text-lg font-bold text-gray-900 truncate">{couple?.coupleName || 'Cặp đôi'}</h2>
            {couple && <span className="shrink-0 font-mono text-xs text-warm-500">#{couple.coupleId}</span>}
            {status && <span className={`px-2.5 py-1 rounded-full text-xs font-semibold ${status.className}`}>{status.label}</span>}
          </div>
          <button type="button" onClick={onClose} className="p-1.5 rounded-lg text-gray-400 hover:text-gray-600 hover:bg-gray-100" aria-label="Đóng">
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="p-6 space-y-6 text-sm">
          {loading && !detail ? <Loading text="Đang tải cặp đôi..." /> : error ? (
            <ErrorState title="Không tải được cặp đôi" message={error.message} onRetry={load} />
          ) : couple && (
            <>
              <section className="grid grid-cols-1 sm:grid-cols-2 gap-4 bg-gray-50 rounded-2xl p-4">
                <Member title="Người tạo" member={couple.owner} />
                <Member title="Người ấy" member={couple.partner} />
                <div>
                  <p className="text-gray-500 flex items-center gap-1.5">
                    Bên nhau từ
                    {couple.status === 'active' && couple.pairedAt && !editingStart && (
                      <button type="button" onClick={() => setEditingStart(true)} title="Sửa ngày bắt đầu yêu" aria-label="Sửa ngày bắt đầu yêu"
                        className="p-1 rounded-md text-primary-600 hover:bg-primary-50">
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </p>
                  {editingStart ? (
                    <LoveStartEditor couple={couple} onCancel={() => setEditingStart(false)}
                      onSaved={(next) => { setDetail(next); setEditingStart(false); onChanged?.(); }} />
                  ) : (
                    <>
                      <p className="font-medium text-gray-900">{couple.pairedAt ? formatDateTime(couple.pairedAt) : 'Chưa bắt đầu'}</p>
                      {couple.anniversaryDate && <p className="text-xs text-gray-500 mt-0.5">Ngày bắt đầu yêu: {formatDate(couple.anniversaryDate)}</p>}
                    </>
                  )}
                </div>
                <div>
                  <p className="text-gray-500">Đã yêu{couple.endedAt ? ' (đã dừng)' : ''}</p>
                  <p className="font-semibold text-primary-600">
                    <LoveCounterText pairedAt={couple.pairedAt} serverNow={detail.serverNow} endedAt={couple.endedAt} />
                  </p>
                </div>
                <div className="sm:col-span-2">
                  <p className="text-gray-500">Điểm chung / cột mốc</p>
                  <p className="font-medium text-gray-900">{couple.sharedPoints} điểm · đạt {couple.achievedCount}, đã nhận {couple.claimedCount}</p>
                </div>
                <div className="sm:col-span-2 text-xs text-gray-500 space-y-0.5">
                  <p>Tạo lúc {formatDateTime(couple.createdAt)}</p>
                  {couple.pairedAt && <p>Bắt đầu đếm ngày yêu lúc {formatDateTime(couple.pairedAt)}</p>}
                  {couple.inviteExpiresAt && <p>Lời mời hết hạn lúc {formatDateTime(couple.inviteExpiresAt)}</p>}
                  {couple.endedAt && <p>Kết thúc lúc {formatDateTime(couple.endedAt)}</p>}
                </div>
              </section>

              {detail.insight && <CoupleInsightSection couple={couple} detail={detail} />}

              <section>
                <h3 className="font-semibold text-gray-900 mb-2">Cột mốc</h3>
                {detail.rewards.length === 0 ? <p className="text-gray-500">Chưa đạt cột mốc nào.</p> : (
                  <ul className="divide-y divide-gray-100 border border-gray-100 rounded-2xl">
                    {detail.rewards.map((reward) => (
                      <li key={reward.rewardId} className="p-3 flex justify-between gap-3">
                        <div className="min-w-0">
                          <p className="font-medium text-gray-900">{reward.milestoneName} <span className="text-xs text-gray-400">({reward.requiredDays} ngày)</span></p>
                          <p className="text-xs text-gray-500">{reward.rewardSummary}</p>
                          {reward.customerVoucher && <p className="text-xs text-pink-700">Voucher {reward.customerVoucher.code}</p>}
                          {reward.rewardType === 'gift' && reward.status === 'claimed' && (
                            <p className="text-xs text-gray-500">{reward.fulfilledAt ? `Đã trao lúc ${formatDateTime(reward.fulfilledAt)}` : 'Chưa trao quà'}</p>
                          )}
                        </div>
                        <div className="text-right text-xs shrink-0">
                          <p className="font-semibold text-gray-700">{REWARD_STATUS[reward.status] || reward.status}</p>
                          <p className="text-gray-400">Đạt {formatDateTime(reward.achievedAt)}</p>
                          {reward.claimedAt && <p className="text-gray-400">Nhận {formatDateTime(reward.claimedAt)}</p>}
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </section>

              <section>
                <h3 className="font-semibold text-gray-900 mb-2">Voucher đã cấp</h3>
                {detail.vouchers.length === 0 ? <p className="text-gray-500">Chưa có voucher.</p> : (
                  <ul className="divide-y divide-gray-100 border border-gray-100 rounded-2xl">
                    {detail.vouchers.map((voucher) => (
                      <li key={voucher.customerVoucherId} className="p-3 flex justify-between gap-3">
                        <div className="min-w-0">
                          <p className="font-mono font-semibold text-gray-900">{voucher.code}</p>
                          <p className="text-xs text-gray-500">{voucher.title}</p>
                        </div>
                        <div className="text-right text-xs shrink-0">
                          <p className="font-semibold text-gray-700">{VOUCHER_STATUS[voucher.status] || voucher.status}</p>
                          <p className="text-gray-400">HSD {formatDateTime(voucher.expiresAt)}</p>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </section>

              <section>
                <h3 className="font-semibold text-gray-900 mb-2">Nhật ký điểm</h3>
                {detail.pointLogs.length === 0 ? <p className="text-gray-500">Chưa có thay đổi điểm.</p> : (
                  <ul className="space-y-2">
                    {detail.pointLogs.map((log) => (
                      <li key={log.logId} className="flex justify-between gap-3">
                        <span className="text-gray-700">{log.reason}</span>
                        <span className={`font-semibold ${log.pointsChange >= 0 ? 'text-emerald-600' : 'text-red-600'}`}>
                          {log.pointsChange > 0 ? '+' : ''}{log.pointsChange}
                          <span className="ml-2 text-xs font-normal text-gray-400">{formatDateTime(log.createdAt)}</span>
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            </>
          )}
        </div>
      </aside>
    </div>
  );
};

export default CoupleDrawer;
