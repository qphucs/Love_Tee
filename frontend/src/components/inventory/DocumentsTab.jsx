import { useEffect, useState } from 'react';
import { FileSearch, PackageMinus, PackagePlus, SlidersHorizontal, Trash2 } from 'lucide-react';
import Modal from '../ui/Modal';
import Loading from '../shared/Loading';
import ErrorState from '../shared/ErrorState';
import Pagination from '../shared/Pagination';
import { DetailGrid } from '../admin/Drawer';
import { inventoryApi } from '../../services/storeApi';
import useListQuery from '../../hooks/useListQuery';
import SearchBox from '../shared/SearchBox';
import Highlight from '../shared/Highlight';
import NoResults from '../shared/NoResults';
import { formatDateTime } from '../../utils/formatDate';
import { DOCUMENT_TYPES } from './DocumentFormModal';

const TYPE_BADGES = {
  import: 'bg-emerald-50 text-emerald-700',
  export: 'bg-orange-50 text-orange-700',
  adjust: 'bg-amber-50 text-amber-700',
  dispose: 'bg-red-50 text-red-700',
};

const BUTTON_TONES = {
  emerald: 'bg-emerald-600 hover:bg-emerald-700',
  orange: 'bg-orange-500 hover:bg-orange-600',
  amber: 'bg-amber-500 hover:bg-amber-600',
  red: 'bg-red-600 hover:bg-red-700',
};

/**
 * The three document tabs of "Xuất nhập tồn". prefix keeps each tab's filters apart in the URL; type is what the list
 * asks for ("out" = every issue: export + dispose); typeOptions lets the person narrow a group of types;
 * buttons are the documents that can be written from the tab (adminOnly: the admin only).
 */
const KINDS = {
  import: {
    prefix: 'imp',
    type: 'import',
    search: 'Tìm theo mã phiếu, nhà cung cấp, ghi chú…',
    detailHeader: 'Nhà cung cấp / ghi chú',
    empty: 'Chưa có phiếu nhập kho nào',
    buttons: [{ type: 'import', label: 'Lập phiếu nhập kho', icon: PackagePlus, tone: 'emerald' }],
  },
  export: {
    prefix: 'exp',
    type: 'out',
    typeOptions: ['export', 'dispose'],
    search: 'Tìm theo mã phiếu, lý do…',
    detailHeader: 'Lý do xuất',
    empty: 'Chưa có phiếu xuất kho nào',
    buttons: [
      { type: 'export', label: 'Lập phiếu xuất kho', icon: PackageMinus, tone: 'orange', adminOnly: true },
      { type: 'dispose', label: 'Xuất huỷ hàng hỏng', icon: Trash2, tone: 'red', adminOnly: true },
    ],
    staffNote: 'Chỉ quản trị viên được lập phiếu xuất kho và xuất huỷ; bạn xem được danh sách phiếu.',
  },
  stocktake: {
    prefix: 'stk',
    type: 'adjust',
    search: 'Tìm theo mã phiếu, lý do…',
    detailHeader: 'Lý do kiểm kê',
    empty: 'Chưa có phiếu kiểm kê nào',
    buttons: [{ type: 'adjust', label: 'Lập phiếu kiểm kê', icon: SlidersHorizontal, tone: 'amber' }],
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
    <Modal open={Boolean(documentId)} size="lg" onClose={onClose} title={document ? `${document.typeLabel} ${document.documentCode}` : 'Phiếu xuất nhập'}
      footer={<button type="button" onClick={onClose} className="px-4 py-2 rounded-xl border border-gray-200 text-sm">Đóng</button>}>
      {error ? <ErrorState title="Không tải được phiếu" message={error.message} /> : !detail ? <Loading text="Đang tải phiếu..." /> : (
        <div className="space-y-4">
          <DetailGrid rows={[
            ['Mã phiếu', <span key="code" className="font-mono">{document.documentCode}</span>],
            document.supplierName && ['Nhà cung cấp', document.supplierName],
            ['Ghi chú / lý do', document.note],
            ['Người lập', document.createdByName],
            ['Thời gian', formatDateTime(document.createdAt)],
          ]} />
          <div className="overflow-x-auto border border-gray-100 rounded-xl">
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
    </Modal>
  );
};

<<<<<<< HEAD
/** "Phiếu xuất nhập": receipts, stocktakes and disposals (admin) of the shop, newest first. */
const DocumentsTab = ({ isAdmin, reloadKey, onNewDocument }) => {
=======
/**
 * "Nhập kho", "Xuất kho" and "Kiểm kê" of Xuất nhập tồn: the stock documents of one kind, newest first, with the button
 * that writes a new one. kind: import | export | stocktake. Writing an issue or a disposal is for the admin.
 */
const DocumentsTab = ({ kind = 'import', isAdmin, reloadKey, onNewDocument }) => {
  const config = KINDS[kind] || KINDS.import;
>>>>>>> origin/feature/cart-checkout-invoice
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
    <div className="space-y-4">
<<<<<<< HEAD
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={() => onNewDocument('import', [])} className="px-4 py-2 rounded-xl bg-emerald-600 text-white text-sm font-medium inline-flex items-center gap-2 hover:bg-emerald-700">
          <PackagePlus className="w-4 h-4" /> Nhập hàng
        </button>
        <button type="button" onClick={() => onNewDocument('adjust', [])} className="px-4 py-2 rounded-xl bg-amber-500 text-white text-sm font-medium inline-flex items-center gap-2 hover:bg-amber-600">
          <SlidersHorizontal className="w-4 h-4" /> Điều chỉnh kiểm kê
        </button>
        {isAdmin && (
          <button type="button" onClick={() => onNewDocument('dispose', [])} className="px-4 py-2 rounded-xl bg-red-600 text-white text-sm font-medium inline-flex items-center gap-2 hover:bg-red-700">
            <PackageMinus className="w-4 h-4" /> Xuất huỷ
          </button>
        )}
      </div>

      <div className="bg-white rounded-2xl border border-gray-100 p-4 flex flex-col lg:flex-row gap-3 lg:items-center">
        <SearchBox {...documentList.search} className="flex-1" placeholder="Tìm theo mã phiếu, nhà cung cấp, ghi chú…" ariaLabel="Tìm phiếu xuất nhập" />
        <select value={params.type} onChange={(event) => setParams({ type: event.target.value })} aria-label="Loại phiếu" className="px-3 py-2 border border-gray-200 rounded-xl bg-white text-sm">
          <option value="">Tất cả loại phiếu</option>
          {Object.entries(DOCUMENT_TYPES).map(([key, value]) => <option key={key} value={key}>{value.label}</option>)}
        </select>
=======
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
        <SearchBox {...documentList.search} className="flex-1" placeholder={config.search} ariaLabel="Tìm phiếu kho" />
        {config.typeOptions && (
          <select value={params.type} onChange={(event) => setParams({ type: event.target.value })} aria-label="Loại phiếu" className="px-3 py-2 border border-gray-200 rounded-xl bg-white text-sm">
            <option value="">Mọi phiếu xuất</option>
            {config.typeOptions.map((key) => <option key={key} value={key}>{DOCUMENT_TYPES[key].label}</option>)}
          </select>
        )}
>>>>>>> origin/feature/cart-checkout-invoice
        <label className="flex items-center gap-2 text-sm text-gray-500">Từ
          <input type="date" value={params.from} onChange={(event) => setParams({ from: event.target.value })} className="px-2 py-1.5 border border-gray-200 rounded-lg" />
        </label>
        <label className="flex items-center gap-2 text-sm text-gray-500">đến
          <input type="date" value={params.to} onChange={(event) => setParams({ to: event.target.value })} className="px-2 py-1.5 border border-gray-200 rounded-lg" />
        </label>
      </div>

      <div className="bg-white rounded-2xl border border-gray-100 overflow-hidden">
        {loading && !result ? <Loading text="Đang tải phiếu xuất nhập..." /> : error ? (
          <div className="p-4"><ErrorState title="Không tải được phiếu xuất nhập" message={error.message} onRetry={load} /></div>
        ) : items.length === 0 ? (
<<<<<<< HEAD
          <NoResults keyword={keyword} emptyText="Chưa có phiếu xuất nhập nào" icon={FileSearch} onClear={documentList.search.onClear} />
=======
          <NoResults keyword={keyword} emptyText={config.empty} icon={FileSearch} onClear={documentList.search.onClear} />
>>>>>>> origin/feature/cart-checkout-invoice
        ) : (
          <div className={`overflow-x-auto ${loading ? 'opacity-60' : ''}`}>
            <table className="w-full text-sm min-w-[820px]">
              <thead className="bg-gray-50 text-gray-500 text-left">
                <tr>
                  <th className="px-4 py-3 font-medium">Mã phiếu</th>
                  {config.typeOptions && <th className="px-4 py-3 font-medium">Loại</th>}
                  <th className="px-4 py-3 font-medium text-right">Số dòng</th>
                  <th className="px-4 py-3 font-medium text-right">Số lượng</th>
                  <th className="px-4 py-3 font-medium">{config.detailHeader}</th>
                  <th className="px-4 py-3 font-medium">Người lập</th>
                  <th className="px-4 py-3 font-medium">Thời gian</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {items.map((document) => (
                  <tr key={document.documentId} className="hover:bg-gray-50">
                    <td className="px-4 py-3">
                      <button type="button" onClick={() => setOpenId(document.documentId)} className="font-mono text-xs text-primary-600 hover:underline"><Highlight text={document.documentCode} keyword={keyword} /></button>
                    </td>
                    {config.typeOptions && (
                      <td className="px-4 py-3"><span className={`px-2 py-0.5 rounded-full text-xs font-medium ${TYPE_BADGES[document.documentType]}`}>{DOCUMENT_TYPES[document.documentType]?.short}</span></td>
                    )}
                    <td className="px-4 py-3 text-right">{document.lineCount}</td>
                    <td className="px-4 py-3 text-right font-medium">{document.totalQuantity}</td>
                    <td className="px-4 py-3 text-xs text-gray-600 max-w-[280px]">
                      {document.supplierName && <p className="font-medium text-gray-800"><Highlight text={document.supplierName} keyword={keyword} /></p>}
                      <p className="truncate">{document.note ? <Highlight text={document.note} keyword={keyword} /> : '—'}</p>
                    </td>
                    <td className="px-4 py-3 text-gray-600">{document.createdByName}</td>
                    <td className="px-4 py-3 text-xs text-gray-500 whitespace-nowrap">{formatDateTime(document.createdAt, { seconds: false })}</td>
                  </tr>
                ))}
              </tbody>
            </table>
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
