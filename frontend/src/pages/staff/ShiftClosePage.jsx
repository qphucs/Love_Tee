import { useEffect, useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { ChevronLeft } from 'lucide-react';
import { useStaffPos } from '../../layouts/staffPosContext';
import useAuth from '../../hooks/useAuth';
import useToast from '../../hooks/useToast';
import Loading from '../../components/shared/Loading';
import ErrorState from '../../components/shared/ErrorState';
import { CashCountForm, ShiftReportBody, ShiftReportModal, useShiftReport } from '../../components/pos/ShiftDialogs';
import { formatDateTime } from '../../utils/formatDate';
import { unpaidTabsOf } from '../../utils/posTabs';

/**
 * /staff/shifts/close — "Chốt ca": the full report of the open shift on the left, the drawer count on the right. The
 * figures are read again on entry (sales of other devices, refunds). After closing, the report opens to print and the
 * seller goes back to "Ca bán hàng" (the form to open the next shift).
 */
const ShiftClosePage = () => {
  const { shift, shiftError, setShift, refreshShift } = useStaffPos();
  const { user } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const [closed, setClosed] = useState(null);
  const [unpaidTabs] = useState(() => unpaidTabsOf(user?.email));
  const { report, failed, loading } = useShiftReport(shift?.shiftId ?? 0);

  useEffect(() => { refreshShift(); }, [refreshShift]);

  if (closed) {
    return <ShiftReportModal shift={closed} onClose={() => navigate('/staff/shifts', { replace: true })} />;
  }
  if (shift === undefined) return <Loading text="Đang kiểm tra ca làm việc..." />;
  if (shiftError && !shift) return <ErrorState title="Không kiểm tra được ca làm việc" message={shiftError} onRetry={refreshShift} />;
  if (!shift) return <Navigate to="/staff/shifts" replace />;

  return (
    <div className="space-y-4">
      <div>
        <Link to="/staff/shifts" className="text-sm text-gray-500 hover:text-primary-600 inline-flex items-center gap-1">
          <ChevronLeft className="w-4 h-4" /> Ca bán hàng
        </Link>
        <h2 className="text-xl font-bold text-gray-900 mt-1">Chốt ca #{shift.shiftId}</h2>
        <p className="text-sm text-gray-500">{shift.staffName} · mở lúc {formatDateTime(shift.openedAt, { seconds: false })}</p>
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_380px] gap-5 items-start">
        <div className="min-w-0">
          <ShiftReportBody shift={report?.shift?.shiftId === shift.shiftId ? { ...report.shift, ...shift } : shift}
            report={report} failed={failed} loading={loading} />
        </div>
        <aside className="lg:sticky lg:top-4 bg-white rounded-2xl border border-gray-100 p-4">
          <h3 className="font-bold text-gray-900 mb-3">Kiểm đếm két</h3>
          <CashCountForm shift={shift} unpaidTabs={unpaidTabs} noteColumns={2}
            onClosed={(done) => {
              setShift(null);
              setClosed(done);
              toast.success(`Đã chốt ca #${done.shiftId}`);
            }} />
        </aside>
      </div>
    </div>
  );
};

export default ShiftClosePage;
