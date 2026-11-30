import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion, useReducedMotion } from 'framer-motion';
import {
  ArrowRight,
  Award,
  CalendarCheck2,
  CheckCircle2,
  History,
  QrCode,
  ShoppingBag,
  Sparkles,
} from 'lucide-react';
import { Button, Card, EmptyState, Skeleton } from '../../components/ui';
import ErrorState from '../../components/shared/ErrorState';
import useAuth from '../../hooks/useAuth';
import useToast from '../../hooks/useToast';
import { myLoyaltyApi } from '../../services/myAccountApi';
import formatCurrency from '../../utils/formatCurrency';
import { formatDateTime } from '../../utils/formatDate';
import CustomerQrScannerModal from '../../components/account/CustomerQrScannerModal';

const MISSION_GROUPS = [
  { key: 'all', label: 'Tất cả' },
  { key: 'daily', label: 'Hằng ngày' },
  { key: 'shopping', label: 'Mua sắm' },
  { key: 'engagement', label: 'Gắn kết' },
];

const formatMissionProgress = (mission) => {
  if (mission.id === 'spend_1m') {
    return `${formatCurrency(mission.progress)} / ${formatCurrency(mission.target)}`;
  }
  return `${mission.progress} / ${mission.target}`;
};

/** /me/points — "Tích điểm & Nhiệm vụ": points balance, membership tier, daily check-in, missions and ledger. */
const PointsMissionsPage = () => {
  const { refreshUser } = useAuth();
  const toast = useToast();
  const reduceMotion = useReducedMotion();

  const [loyalty, setLoyalty] = useState(null);
  const [error, setError] = useState(null);
  const [groupFilter, setGroupFilter] = useState('all');
  const [busyKey, setBusyKey] = useState(null);
  const [isScannerOpen, setIsScannerOpen] = useState(false);

  const handleScanSuccess = useCallback((code, earned) => {
    toast.success(`Quét mã quầy ${code} thành công! +${earned} điểm đã cộng vào tài khoản.`);
    load();
    refreshUser().catch(() => {});
  }, [load, refreshUser, toast]);

  const load = useCallback(() => {
    setError(null);
    myLoyaltyApi.get()
      .then(setLoyalty)
      .catch(setError);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleCheckIn = async () => {
    setBusyKey('checkin');
    try {
      const updated = await myLoyaltyApi.checkin();
      setLoyalty(updated);
      if (!updated.alreadyCheckedIn) {
        toast.success(`Điểm danh thành công! Bạn nhận được +${updated.awardedPoints} điểm.`);
        refreshUser().catch(() => {});
      } else {
        toast.info('Hôm nay bạn đã điểm danh rồi.');
      }
    } catch (err) {
      toast.error(err.message || 'Không điểm danh được lúc này');
    } finally {
      setBusyKey(null);
    }
  };

  const handleClaimMission = async (mission) => {
    if (mission.id === 'daily_checkin') {
      await handleCheckIn();
      return;
    }
    setBusyKey(mission.id);
    try {
      const updated = await myLoyaltyApi.claimMission(mission.id);
      setLoyalty(updated);
      toast.success(`Đã nhận +${updated.awardedPoints} điểm từ nhiệm vụ "${mission.title}"`);
      refreshUser().catch(() => {});
    } catch (err) {
      toast.error(err.message || 'Không nhận được điểm thưởng nhiệm vụ');
    } finally {
      setBusyKey(null);
    }
  };

  const visibleMissions = useMemo(() => {
    const list = loyalty?.missions || [];
    if (groupFilter === 'all') return list;
    return list.filter((m) => m.group === groupFilter);
  }, [loyalty, groupFilter]);

  if (error) {
    return <ErrorState title="Không tải được tích điểm & nhiệm vụ" message={error.message} onRetry={load} />;
  }

  const tier = loyalty?.tier;

  return (
    <div className="space-y-5">
      <header>
        <h2 className="text-2xl font-bold text-warm-900">Tích điểm &amp; Nhiệm vụ</h2>
        <p className="text-sm text-warm-600 mt-1">
          Tự động tích {loyalty ? `1 điểm cho mỗi ${formatCurrency(loyalty.earnRateVnd)}` : '1 điểm cho mỗi 10.000 ₫'} khi đơn hàng thanh toán hoàn tất, cộng thêm điểm thưởng từ nhiệm vụ hằng ngày.
        </p>
      </header>

      <motion.section
        initial={reduceMotion ? false : { opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-primary-600 via-primary-500 to-rose-400 text-white p-6 sm:p-8 shadow-lg shadow-primary-200/60"
      >
        <Award className="absolute -right-6 -bottom-6 w-40 h-40 text-white/10" aria-hidden="true" />
        <div className="relative flex flex-col sm:flex-row sm:items-end justify-between gap-6">
          <div className="min-w-0 flex-1">
            <p className="text-sm font-medium text-white/85">
              {tier ? `${tier.name}` : 'Điểm thành viên LoveTee'}
            </p>
            {loyalty ? (
              <p className="mt-1 text-4xl sm:text-5xl font-bold tabular-nums tracking-tight" aria-live="polite">
                {loyalty.totalPoints.toLocaleString('vi-VN')} <span className="text-xl sm:text-2xl font-semibold text-white/90">điểm</span>
              </p>
            ) : (
              <Skeleton height="48px" width="220px" className="mt-2 bg-white/30" />
            )}

            {tier && (
              <div className="mt-4 max-w-md space-y-1.5">
                <div className="flex items-center justify-between text-xs text-white/90 tabular-nums">
                  <span>{tier.nextTierName ? `Tiến tới ${tier.nextTierName}` : 'Đã đạt hạng cao nhất'}</span>
                  <span>
                    {tier.nextTierName
                      ? `Còn ${tier.pointsToNext.toLocaleString('vi-VN')} điểm (${tier.nextThreshold.toLocaleString('vi-VN')})`
                      : 'Tối đa'}
                  </span>
                </div>
                <div className="h-2 w-full rounded-full bg-white/25 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-white transition-all duration-300"
                    style={{ width: `${tier.progressPercent}%` }}
                  />
                </div>
                <p className="text-xs text-white/85 pt-0.5">{tier.benefitText}</p>
              </div>
            )}
          </div>

          <div className="shrink-0 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setIsScannerOpen(true)}
              className="inline-flex items-center gap-2 h-12 px-5 rounded-xl bg-white/20 text-white font-semibold ring-1 ring-white/40 hover:bg-white/30 transition cursor-pointer"
            >
              <QrCode className="w-5 h-5" /> Quét QR tại quầy
            </button>
            {loyalty ? (
              <button
                type="button"
                onClick={handleCheckIn}
                disabled={loyalty.checkedInToday || busyKey === 'checkin'}
                className={`inline-flex items-center gap-2 h-12 px-5 rounded-xl font-semibold transition focus:outline-none focus-visible:ring-2 focus-visible:ring-white ${
                  loyalty.checkedInToday
                    ? 'bg-white/20 text-white cursor-default'
                    : 'bg-white text-primary-700 shadow-sm hover:bg-primary-50 cursor-pointer'
                } disabled:opacity-80`}
              >
                {loyalty.checkedInToday ? (
                  <>
                    <CheckCircle2 className="w-5 h-5" /> Đã điểm danh hôm nay
                  </>
                ) : (
                  <>
                    <CalendarCheck2 className="w-5 h-5" />
                    {busyKey === 'checkin' ? 'Đang điểm danh...' : 'Điểm danh nhận +10 điểm'}
                  </>
                )}
              </button>
            ) : (
              <Skeleton height="48px" width="210px" className="bg-white/30 rounded-xl" />
            )}
          </div>
        </div>
      </motion.section>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <Card padding="sm">
          <p className="text-xs font-medium text-warm-500">Tổng điểm đã tích lũy</p>
          {loyalty ? (
            <p className="mt-1 text-lg font-bold text-warm-900 tabular-nums">
              {loyalty.lifetimeEarned.toLocaleString('vi-VN')} điểm
            </p>
          ) : (
            <Skeleton height="24px" width="60%" className="mt-1" />
          )}
        </Card>
        <Card padding="sm">
          <p className="text-xs font-medium text-warm-500">Nhiệm vụ chờ nhận</p>
          {loyalty ? (
            <p className="mt-1 text-lg font-bold text-primary-700 tabular-nums">
              {loyalty.claimableCount} nhiệm vụ
            </p>
          ) : (
            <Skeleton height="24px" width="60%" className="mt-1" />
          )}
        </Card>
        <Card padding="sm">
          <p className="text-xs font-medium text-warm-500">Đơn đã thanh toán</p>
          {loyalty ? (
            <p className="mt-1 text-lg font-bold text-warm-900 tabular-nums">
              {loyalty.stats?.paidOrdersCount ?? 0} đơn · {formatCurrency(loyalty.stats?.totalPaidSpend ?? 0)}
            </p>
          ) : (
            <Skeleton height="24px" width="75%" className="mt-1" />
          )}
        </Card>
      </div>

      <Card padding="md">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-warm-100">
          <div>
            <h3 className="text-lg font-bold text-warm-900 inline-flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-primary-500" /> Nhiệm vụ tích điểm
            </h3>
            <p className="text-xs text-warm-500 mt-0.5">
              Hoàn thành các mốc mua sắm và hoạt động hằng ngày để nhận thêm điểm thưởng.
            </p>
          </div>

          <div role="tablist" aria-label="Lọc nhiệm vụ" className="inline-flex rounded-lg bg-warm-100 p-1 self-start sm:self-auto">
            {MISSION_GROUPS.map((group) => {
              const active = groupFilter === group.key;
              return (
                <button
                  key={group.key}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setGroupFilter(group.key)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-500 ${
                    active ? 'bg-white text-warm-900 shadow-xs' : 'text-warm-600 hover:text-warm-900'
                  }`}
                >
                  {group.label}
                </button>
              );
            })}
          </div>
        </div>

        {!loyalty ? (
          <div className="mt-4 space-y-3">
            {[0, 1, 2].map((key) => <Skeleton key={key} height="72px" />)}
          </div>
        ) : visibleMissions.length === 0 ? (
          <EmptyState
            icon={Award}
            title="Không có nhiệm vụ nào"
            description="Hãy chọn nhóm nhiệm vụ khác để xem."
          />
        ) : (
          <ul className="divide-y divide-warm-100">
            {visibleMissions.map((mission) => {
              const isBusy = busyKey === mission.id || (mission.id === 'daily_checkin' && busyKey === 'checkin');
              const isCheckInAction = mission.id === 'daily_checkin' && !mission.claimed;
              return (
                <li key={mission.id} className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
                      <p className="font-semibold text-warm-900">{mission.title}</p>
                      <span className="text-xs font-semibold text-primary-700 tabular-nums">
                        +{mission.rewardPoints} điểm
                      </span>
                      <span className="text-xs text-warm-400">
                        · {mission.frequency === 'daily' ? 'Làm mới mỗi ngày' : 'Nhận 1 lần'}
                      </span>
                    </div>
                    <p className="text-sm text-warm-600">{mission.description}</p>
                    <div className="flex items-center gap-3 pt-0.5 max-w-md">
                      <div className="flex-1 h-1.5 rounded-full bg-warm-100 overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all duration-300 ${
                            mission.completed ? 'bg-emerald-500' : 'bg-primary-500'
                          }`}
                          style={{ width: `${mission.progressPercent}%` }}
                        />
                      </div>
                      <span className="text-xs font-medium text-warm-500 tabular-nums shrink-0">
                        {formatMissionProgress(mission)}
                      </span>
                    </div>
                  </div>

                  <div className="shrink-0 flex items-center">
                    {mission.claimed ? (
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
                        <CheckCircle2 className="w-4 h-4" />
                        {mission.frequency === 'daily' ? 'Đã nhận hôm nay' : 'Đã nhận thưởng'}
                      </span>
                    ) : mission.claimable || isCheckInAction ? (
                      <Button
                        size="sm"
                        onClick={() => handleClaimMission(mission)}
                        disabled={isBusy}
                      >
                        {isBusy
                          ? 'Đang xử lý...'
                          : isCheckInAction
                            ? `Điểm danh (+${mission.rewardPoints} điểm)`
                            : `Nhận +${mission.rewardPoints} điểm`}
                      </Button>
                    ) : mission.actionTo ? (
                      <Link
                        to={mission.actionTo}
                        className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-xl border border-warm-200 bg-white text-xs font-semibold text-warm-800 hover:border-primary-300 hover:text-primary-700 transition"
                      >
                        {mission.actionLabel} <ArrowRight className="w-3.5 h-3.5" />
                      </Link>
                    ) : null}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </Card>

      <Card padding="md">
        <div className="flex items-center justify-between gap-3 pb-3 border-b border-warm-100">
          <h3 className="text-lg font-bold text-warm-900 inline-flex items-center gap-2">
            <History className="w-5 h-5 text-primary-500" /> Lịch sử điểm thưởng
          </h3>
          <Link to="/products" className="text-sm font-semibold text-primary-600 hover:text-primary-700 inline-flex items-center gap-1">
            <ShoppingBag className="w-4 h-4" /> Mua sắm tích điểm
          </Link>
        </div>

        {!loyalty ? (
          <div className="mt-3 space-y-3">
            {[0, 1, 2].map((key) => <Skeleton key={key} height="48px" />)}
          </div>
        ) : loyalty.transactions.length === 0 ? (
          <EmptyState
            icon={History}
            title="Chưa có lịch sử điểm"
            description="Điểm từ đơn hàng đã thanh toán và nhiệm vụ hoàn thành sẽ xuất hiện tại đây."
          />
        ) : (
          <ul className="divide-y divide-warm-100">
            {loyalty.transactions.map((tx) => {
              const positive = Number(tx.points) >= 0;
              return (
                <li key={tx.transactionId} className="py-3 flex items-center justify-between gap-4">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-warm-900 truncate">{tx.typeLabel}</p>
                    <p className="text-xs text-warm-600 truncate">{tx.note}</p>
                    <p className="text-[11px] text-warm-400 mt-0.5">
                      {formatDateTime(tx.createdAt, { seconds: false })}
                      {tx.balanceAfter != null ? ` · Số dư sau GD: ${Number(tx.balanceAfter).toLocaleString('vi-VN')} điểm` : ''}
                    </p>
                  </div>
                  <span className={`text-sm font-bold tabular-nums shrink-0 ${positive ? 'text-emerald-700' : 'text-warm-700'}`}>
                    {positive ? `+${tx.points}` : tx.points} điểm
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </Card>

      <CustomerQrScannerModal
        isOpen={isScannerOpen}
        onClose={() => setIsScannerOpen(false)}
        onScanSuccess={handleScanSuccess}
      />
    </div>
  );
};

export default PointsMissionsPage;
