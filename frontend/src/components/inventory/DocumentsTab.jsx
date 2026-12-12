import { useEffect, useState } from 'react';
import { ChevronRight, FileSearch, PackageMinus, PackagePlus, Trash2 } from 'lucide-react';
import { CellStack, MobileCard } from '../ui';
import Loading from '../shared/Loading';
import ErrorState from '../shared/ErrorState';
import Pagination from '../shared/Pagination';
import Drawer, { DetailGrid } from '../admin/Drawer';
import { inventoryApi } from '../../services/storeApi';
import useListQuery from '../../hooks/useListQuery';
import SearchBox from '../shared/SearchBox';
import Highlight from '../shared/Highlight';
import NoResults from '../shared/NoResults';
import { formatDate, formatDateTime } from '../../utils/formatDate';
import { DOCUMENT_TYPES } from './DocumentFormModal';

const TYPE_BADGES = {
  import: ['bg-emerald-50 text-emerald-700', 'bg-emerald-600'],
  export: ['bg-orange-50 text-orange-700', 'bg-orange-500'],
  dispose: ['bg-red-50 text-red-700', 'bg-red-600'],
  adjust: ['bg-sky-50 text-sky-700', 'bg-sky-500'],
};

const EXTRA_TYPES = { adjust: { label: 'Phiếu kiểm kê', short: 'Kiểm kê' } };

const TypePill = ({ type }) => {
  const [badge, dot] = TYPE_BADGES[type] || ['bg-gray-100 text-gray-600', 'bg-gray-400'];
  return (
    <span className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold ${badge}`}>
      <span className={`h-1.5 w-1.5 rounded-full ${dot}`} aria-hidden="true" />
      {(DOCUMENT_TYPES[type] || EXTRA_TYPES[type])?.short || type}
    </span>
  );
};

const BUTTON_TONES = {
  emerald: 'bg-emerald-600 hover:bg-emerald-700',
  orange: 'bg-orange-500 hover:bg-orange-600',
  red: 'bg-red-600 hover:bg-red-700',
};

/**
 * The two document tabs of "Xuất nhập tồn". prefix keeps each tab's filters apart in the URL; type is what the list
 * asks for ("out" = every issue: export + dispose); typeOptions lets the person narrow a group of types;
 * buttons are the documents that can be written from the tab (adminOnly: the admin only).
 */
const KINDS = {
  all: {
    prefix: 'doc',
    type: '',
    typeOptions: ['import', 'export', 'dispose', 'adjust'],
    allLabel: 'Tất cả phiếu',
    search: 'Tìm theo mã phiếu, nhà cung cấp, lý do…',
    empty: 'Chưa có phiếu nhập xuất nào',
    buttons: [
      { type: 'import', label: 'Lập phiếu nhập', icon: PackagePlus, tone: 'emerald' },
      { type: 'export', label: 'Lập phiếu xuất', icon: PackageMinus, tone: 'orange', adminOnly: true },
      { type: 'dispose', label: 'Xuất huỷ hàng hỏng', icon: Trash2, tone: 'red', adminOnly: true },
    ],
    staffNote: 'Chỉ quản trị viên được lập phiếu xuất và xuất huỷ.',
  },
  import: {
    prefix: 'imp',
    type: 'import',
    search: 'Tìm theo mã phiếu, nhà cung cấp, ghi chú…',
    detailHeader: 'Nhà cung cấp / ghi chú',
    empty: 'Chưa có phiếu nhập hàng nào',
    buttons: [{ type: 'import', label: 'Lập phiếu nhập hàng', icon: PackagePlus, tone: 'emerald' }],
  },
  export: {
    prefix: 'exp',
    type: 'out',
    typeOptions: ['export', 'dispose'],
    search: 'Tìm theo mã phiếu, lý do…',
    detailHeader: 'Lý do xuất',
    empty: 'Chưa có phiếu xuất hàng nào',
    buttons: [
      { type: 'export', label: 'Lập phiếu xuất hàng', icon: PackageMinus, tone: 'orange', adminOnly: true },
      { type: 'dispose', label: 'Xuất huỷ hàng hỏng', icon: Trash2, tone: 'red', adminOnly: true },
    ],
    staffNote: 'Chỉ quản trị viên được lập phiếu xuất hàng và xuất huỷ; bạn xem được danh sách phiếu.',
  },
};

/** Lines of one stock document: stock before, change, stock after. */
export const DocumentDetailModal = ({ documentId, onClose }) => {
  const [detail, setDetail] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!documentId) return undefined;
    let cancelled = false;
    setDetail(null);
    setError(null);
    inventoryApi.getDocument(documentId).then((data) => { if (!cancelled) setDetail(data); }).catch((err) => { if (!cancelled) setError(err); });
    return () => { cancelled = true; };
  }, [documentId]);

  const document = detail?.document;
  return (
    <Drawer open={Boolean(documentId)} onClose={onClose} title={document ? `${document.typeLabel} ${document.documentCode}` : 'Phiếu xuất nhập'}>
      {error ? <ErrorState title="Không tải được phiếu" message={error.message} /> : !detail ? <Loading text="Đang tải phiếu..." /> : (
        <div className="space-y-4">
          <DetailGrid rows={[
            ['Mã phiếu', <span key="code" className="font-mono">{document.documentCode}</span>],
            document.supplierName && ['Nhà cung cấp', document.supplierName],
            document.declaredQuantity != null && ['Tổng số lượng khai báo', `${document.declaredQuantity} (đã chia ${document.totalQuantity})`],
            ['Ghi chú / lý do', document.note],
            ['Người lập', document.createdByName],
            ['Thời gian', formatDateTime(document.createdAt)],
          ]} />
          <div className="overflow-x-auto [contain:paint] border border-gray-100 rounded-xl">
            <table className="w-full text-sm min-w-[520px]">
              <thead className="bg-gray-50 text-gray-500 text-left">
                <tr>
                  <th className="px-3 py-2 font-medium">Sản phẩm</th>
                  <th className="px-3 py-2 font-medium text-right">Trước</th>
                  <th className="px-3 py-2 font-medium text-right">Thay đổi</th>
                  <th className="px-3 py-2 font-medium text-right">Sau</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {detail.lines.map((line) => (
                  <tr key={line.movementId}>
                    <td className="px-3 py-2"><p className="font-mono text-xs">{line.sku}</p><p className="text-xs text-gray-500">{line.productCode} · {line.productName} · {line.size}/{line.color}</p></td>
                    <td className="px-3 py-2 text-right">{line.quantityBefore}</td>
                    <td className={`px-3 py-2 text-right font-semibold ${line.changeQty > 0 ? 'text-emerald-600' : 'text-red-600'}`}>{line.changeQty > 0 ? '+' : ''}{line.changeQty}</td>
                    <td className="px-3 py-2 text-right">{line.qtyAfter}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </Drawer>
  );
};

/**
 * "Nhập hàng" and "Xuất hàng" of Xuất nhập tồn: the stock documents of one kind, newest first, with the button that
 * writes a new one. kind: import | export. Writing an issue or a disposal is for the admin.
 */
const DocumentsTab = ({ kind = 'import', isAdmin, reloadKey, onNewDocument }) => {
  const config = KINDS[kind] || KINDS.import;
  const documentList = useListQuery({
    defaults: { type: '', from: '', to: '' },
    prefix: config.prefix,
    deps: [reloadKey],
    fetcher: ({ keyword: listKeyword, type, from, to, page, size }, options) => inventoryApi.getDocuments({
      keyword: listKeyword, type: config.typeOptions ? (type || config.type) : config.type, fromDate: from, toDate: to, page, size,
    }, options),
  });
  const { params, setParams, setPage, setSize, result, loading, error, keyword, reload: load } = documentList;
  const [openId, setOpenId] = useState(null);

  const buttons = config.buttons.filter((button) => isAdmin || !button.adminOnly);
  const items = result?.items || [];
  return (
    <div className="list-body space-y-4">
      {(buttons.length > 0 || config.staffNote) && (
        <div className="flex flex-wrap items-center gap-2">
          {buttons.map(({ type, label, icon: Icon, tone }) => (
            <button key={type} type="button" onClick={() => onNewDocument(type, [])}
              className={`px-4 py-2 rounded-xl text-white text-sm font-medium inline-flex items-center gap-2 ${BUTTON_TONES[tone]}`}>
              <Icon className="w-4 h-4" /> {label}
            </button>
          ))}
          {!isAdmin && config.staffNote && <p className="text-sm text-gray-500">{config.staffNote}</p>}
        </div>
      )}

      <div className="bg-white rounded-2xl border border-gray-100 p-4 flex flex-col lg:flex-row gap-3 lg:items-center">
        <SearchBox {...documentList.search} className="flex-1" placeholder={config.search} ariaLabel="Tìm phiếu xuất nhập" />
        {config.typeOptions && (
          <select value={params.type} onChange={(event) => setParams({ type: event.target.value })} aria-label="Loại phiếu" className="px-3 py-2 border border-gray-200 rounded-xl bg-white text-sm">
            <option value="">{config.allLabel || 'Tất cả phiếu xuất'}</option>
            {config.typeOptions.map((key) => <option key={key} value={key}>{(DOCUMENT_TYPES[key] || EXTRA_TYPES[key]).label}</option>)}
          </select>
        )}
        <label className="flex items-center gap-2 text-sm text-gray-500">Từ
          <input type="date" value={params.from} onChange={(event) => setParams({ from: event.target.value })} className="px-2 py-1.5 border border-gray-200 rounded-lg" />
        </label>
        <label className="flex items-center gap-2 text-sm text-gray-500">đến
          <input type="date" value={params.to} onChange={(event) => setParams({ to: event.target.value })} className="px-2 py-1.5 border border-gray-200 rounded-lg" />
        </label>
      </div>

      <div className="list-card bg-white rounded-2xl border border-gray-100 overflow-hidden">
        {loading && !result ? <Loading text="Đang tải phiếu xuất nhập..." /> : error ? (
          <div className="p-4"><ErrorState title="Không tải được phiếu xuất nhập" message={error.message} onRetry={load} /></div>
        ) : items.length === 0 ? (
          <NoResults keyword={keyword} emptyText={config.empty} icon={FileSearch} onClear={documentList.search.onClear} />
        ) : (
          <div className={`list-fill ${loading ? 'opacity-60' : ''}`}>
            <ul className="md:hidden space-y-2 p-3 bg-warm-50/60">
              {items.map((document) => (
                <li key={document.documentId}>
                  <MobileCard active={document.documentId === openId} onClick={() => setOpenId(document.documentId)}
                    code={<Highlight text={document.documentCode} keyword={keyword} />}
                    status={<TypePill type={document.documentType} />}
                    title={document.supplierName || document.note || '—'}
                    subtitle={`${document.createdByName || '—'} · ${formatDateTime(document.createdAt, { seconds: false })}`}
                    amount={`${document.totalQuantity} cái`} />
                </li>
              ))}
            </ul>
            <div className="list-scroll hidden md:block overflow-x-auto">
            <table className="w-full table-fixed text-sm min-w-[760px]">
              <colgroup>
                <col className="w-14" /><col className="w-[30%]" /><col className="w-[14%]" /><col className="w-[16%]" /><col className="w-[18%]" /><col className="w-[14%]" /><col className="w-12" />
              </colgroup>
              <thead className="bg-gray-50 text-gray-500 text-left">
                <tr>
                  <th className="px-4 py-3 font-medium">STT</th>
                  <th className="px-4 py-3 font-medium">Mã phiếu</th>
                  <th className="px-4 py-3 font-medium">Loại</th>
                  <th className="px-4 py-3 font-medium text-right">Số lượng</th>
                  <th className="px-4 py-3 font-medium">Người lập</th>
                  <th className="px-4 py-3 font-medium">Thời gian</th>
                  <th className="px-2 py-3"><span className="sr-only">Mở chi tiết</span></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {items.map((document, index) => {
                  const open = document.documentId === openId;
                  return (
                    <tr key={document.documentId} onClick={() => setOpenId(document.documentId)}
                      className={`cursor-pointer ${open ? 'bg-primary-50' : 'hover:bg-gray-50'}`}>
                      <td className="px-4 py-3 text-gray-500 tabular-nums">{result.page * result.size + index + 1}</td>
                      <td className="px-4 py-3">
                        <CellStack
                          primary={<span className="font-mono font-semibold"><Highlight text={document.documentCode} keyword={keyword} /></span>}
                          secondary={document.supplierName || document.note
                            ? <Highlight text={[document.supplierName, document.note].filter(Boolean).join(' · ')} keyword={keyword} />
                            : null} />
                      </td>
                      <td className="px-4 py-3"><TypePill type={document.documentType} /></td>
                      <td className="px-4 py-3">
                        <CellStack align="right" primary={<span className="font-semibold">{document.totalQuantity}</span>} secondary={`${document.lineCount} dòng`} />
                      </td>
                      <td className="px-4 py-3"><CellStack primary={document.createdByName || '—'} /></td>
                      <td className="px-4 py-3">
                        <CellStack primary={formatDate(document.createdAt)} secondary={formatDateTime(document.createdAt, { seconds: false }).split(' ')[1]} />
                      </td>
                      <td className="px-2 py-3 text-right">
                        <button type="button" aria-label={`Mở chi tiết ${document.documentCode}`}
                          onClick={(event) => { event.stopPropagation(); setOpenId(document.documentId); }}
                          className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-warm-400 hover:bg-warm-100 hover:text-warm-900">
                          <ChevronRight className="h-4 w-4" aria-hidden="true" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            </div>
          </div>
        )}
        {result && !error && (
          <Pagination page={result.page} size={result.size} totalItems={result.totalItems} totalPages={result.totalPages}
            onPageChange={setPage} onSizeChange={setSize} />
        )}
      </div>

      <DocumentDetailModal documentId={openId} onClose={() => setOpenId(null)} />
    </div>
  );
};

export default DocumentsTab;
