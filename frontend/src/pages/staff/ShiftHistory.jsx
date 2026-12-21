import { useState } from 'react';
import { History, Lock } from 'lucide-react';
import { posApi } from '../../services/storeApi';
import useListQuery from '../../hooks/useListQuery';
import Loading from '../../components/shared/Loading';
import ErrorState from '../../components/shared/ErrorState';
import Pagination from '../../components/shared/Pagination';
import RowActions from '../../components/shared/RowActions';
import { CloseShiftModal, ShiftReportModal } from '../../components/pos/ShiftDialogs';
import useAuth from '../../hooks/useAuth';
import useToast from '../../hooks/useToast';
import { formatCurrency } from '../../utils/formatCurrency';
import { formatDateTime } from '../../utils/formatDate';

/**
 * /staff/shifts and /admin/shifts — "Lịch sử ca": each shift with its sales, the cash expected and counted and the
 * difference (red when the drawer did not match). embedded: shown as a tab of "Ca bán hàng" (no own title). The admin sees every seller, a seller only their own shifts.
 */
const ShiftHistory = ({ embedded = false }) => {
  const shiftList = useListQuery({
    defaults: { from: '', to: '' },
    fetcher: ({ from, to, page, size }, options) => posApi.getShifts({ from: from || undefined, to: to || undefined, page, size }, options),
  });
  const { params, setParams, setPage, setSize, result: list, loading, error, reload } = shiftList;
  const [selected, setSelected] = useState(null); // báo cáo ca đang xem
  const [closing, setClosing] = useState(null); // ca admin đóng hộ
  const { isAdmin } = useAuth();
  const toast = useToast();
  const items = list?.items || [];

  return (
    <div className="list-page space-y-5">
      {!embedded && <div>
        <h2 className="text-xl font-bold text-gray-900 inline-flex items-center gap-2"><History className="w-5 h-5 text-primary-500" /> Lịch sử ca</h2>
        <p className="text-sm text-gray-500 mt-1">Mỗi ca: tiền đầu ca, tiền mặt thu, tiền phải có, tiền đếm được khi chốt ca. Ca lệch tiền tô đỏ, bấm vào để xem và in phiếu chốt ca.
          {isAdmin && ' Bấm vào ca "Đang mở" để đóng ca hộ nhân viên quên đóng.'}</p>
      </div>}
      <div className="bg-white rounded-2xl border border-gray-100 p-4 flex flex-wrap items-center gap-3 text-sm">
        <span className="text-gray-600">Mở ca từ</span>
        <input type="date" value={params.from} max={params.to || undefined} onChange={(event) => setParams({ from: event.target.value })}
          aria-label="Từ ngày" className="px-2 py-2 border border-gray-200 rounded-xl" />
        <span className="text-gray-600">đến</span>
        <input type="date" value={params.to} min={params.from || undefined} onChange={(event) => setParams({ to: event.target.value })}
          aria-label="Đến ngày" className="px-2 py-2 border border-gray-200 rounded-xl" />
      </div>
      <div className="list-card bg-white rounded-2xl border border-gray-100 overflow-hidden">
        {loading && !list ? <Loading text="Đang tải lịch sử ca..." /> : error ? (
          <div className="p-4"><ErrorState title="Không tải được lịch sử ca" message={error.message} onRetry={reload} /></div>
        ) : items.length === 0 ? <p className="py-12 text-center text-sm text-gray-500">Chưa có ca nào.</p> : (
          <div className={`list-scroll overflow-x-auto ${loading ? 'opacity-60' : ''}`}>
            <table className="w-full text-sm min-w-[900px]">
              <thead className="bg-gray-50 text-gray-500 text-left">
                <tr>
                  <th className="px-4 py-3 font-medium w-14">STT</th>
                  <th className="px-4 py-3 font-medium">ID</th>
                  <th className="px-4 py-3 font-medium">Thu ngân</th>
                  <th className="px-4 py-3 font-medium">Thời gian</th>
                  <th className="px-4 py-3 font-medium text-right">Hoá đơn</th>
                  <th className="px-4 py-3 font-medium text-right">Doanh thu</th>
                  <th className="px-4 py-3 font-medium text-right">Tiền mặt phải có</th>
                  <th className="px-4 py-3 font-medium text-right">Đếm được</th>
                  <th className="px-4 py-3 font-medium text-right">Chênh lệch</th>
                  <th className="px-4 py-3 font-medium text-right">Chức năng</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {items.map((shift, index) => {
                  const off = shift.difference != null && Number(shift.difference) !== 0;
                  return (
                    <tr key={shift.shiftId} onClick={() => setSelected(shift)} className={`cursor-pointer hover:bg-gray-50 ${off ? 'bg-red-50/40' : ''}`}>
                      <td className="px-4 py-3 text-gray-500 tabular-nums">{list.page * list.size + index + 1}</td>
                      <td className="px-4 py-3 font-mono text-xs">{shift.shiftId}</td>
                      <td className="px-4 py-3">{shift.staffName}</td>
                      <td className="px-4 py-3 text-xs text-gray-600">
                        {formatDateTime(shift.openedAt, { seconds: false })}
                        <span className="block">{shift.open ? <span className="text-emerald-600 font-semibold">Đang mở</span> : `→ ${formatDateTime(shift.closedAt, { seconds: false })}`}</span>
                      </td>
                      <td className="px-4 py-3 text-right">{shift.invoiceCount}</td>
                      <td className="px-4 py-3 text-right">{formatCurrency(shift.totalSales)}</td>
                      <td className="px-4 py-3 text-right">{formatCurrency(shift.expectedCash)}</td>
                      <td className="px-4 py-3 text-right">{shift.actualCash == null ? '—' : formatCurrency(shift.actualCash)}</td>
                      <td className={`px-4 py-3 text-right font-semibold ${off ? 'text-red-600' : 'text-emerald-600'}`}>
                        {shift.difference == null ? '—' : Number(shift.difference) === 0 ? 'Khớp'
                          : `${Number(shift.difference) > 0 ? '+' : ''}${formatCurrency(shift.difference)}`}
                        {off && shift.note && <span className="block text-xs font-normal text-gray-500 max-w-[220px] truncate ml-auto">{shift.note}</span>}
                      </td>
                      <td className="px-4 py-3">
                        <RowActions onDetail={() => setSelected(shift)} label={`ca #${shift.shiftId}`}
                          extra={[isAdmin && shift.open && { key: 'close', label: 'Đóng ca hộ', icon: Lock, tone: 'danger', onClick: () => setClosing(shift) }]} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        {list && !error && <Pagination page={list.page} size={list.size} totalItems={list.totalItems} totalPages={list.totalPages} onPageChange={setPage} onSizeChange={setSize} />}
      </div>
      {/* the admin closes a shift a seller forgot (counting the drawer for them); others see the report */}
      {closing && (
        <CloseShiftModal shift={closing} unpaidTabs={0} onClose={() => setClosing(null)}
          onClosed={(closed) => { toast.success(`Đã đóng ca #${closed.shiftId} của ${closed.staffName}`); setClosing(null); setSelected(closed); reload(); }} />
      )}
      {selected && <ShiftReportModal shift={selected} onClose={() => setSelected(null)} />}
    </div>
  );
};

export default ShiftHistory;
