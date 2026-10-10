import { useCallback, useEffect, useRef, useState } from 'react';
import { PackageMinus, PackagePlus, Search, SlidersHorizontal } from 'lucide-react';
import Modal from '../ui/Modal';
import Loading from '../shared/Loading';
import ErrorState from '../shared/ErrorState';
import Pagination from '../shared/Pagination';
import { DetailGrid } from '../admin/Drawer';
import { inventoryApi } from '../../services/storeApi';
import useListParams, { useDebouncedSearch } from '../../hooks/useListParams';
import { formatDateTime } from '../../utils/formatDate';
import { DOCUMENT_TYPES } from './DocumentFormModal';

const TYPE_BADGES = { import: 'bg-emerald-50 text-emerald-700', adjust: 'bg-amber-50 text-amber-700', dispose: 'bg-red-50 text-red-700' };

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
    <Modal open={Boolean(documentId)} size="lg" onClose={onClose} title={document ? `${document.typeLabel} ${document.documentCode}` : 'Phiếu kho'}
      footer={<button type="button" onClick={onClose} className="px-4 py-2 rounded-xl border border-gray-200 text-sm">Đóng</button>}>
      {error ? <ErrorState title="Không tải được phiếu" message={error.message} /> : !detail ? <Loading text="Đang tải phiếu..." /> : (
        <div className="space-y-4">
          <DetailGrid rows={[
            ['Mã phiếu', <span key="code" className="font-mono">{document.documentCode}</span>],
            ['Cửa hàng / kho', `${document.storeName} (${document.storeCode})`],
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

/** "Phiếu kho": receipts, stocktakes and disposals (admin) of the store(s), newest first. */
const DocumentsTab = ({ storeId, isAdmin, reloadKey, onNewDocument }) => {
  const { params, page, size, setParams, setPage, setSize } = useListParams({ keyword: '', type: '', from: '', to: '' }, { prefix: 'doc' });
  const applyKeyword = useCallback((keyword) => setParams({ keyword }), [setParams]);
  const [keywordInput, setKeywordInput] = useDebouncedSearch(params.keyword, applyKeyword);
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [openId, setOpenId] = useState(null);
  const counter = useRef(0);

  const load = useCallback(async () => {
    const requestId = ++counter.current;
    setLoading(true);
    setError(null);
    try {
      const data = await inventoryApi.getDocuments({ storeId, keyword: params.keyword, type: params.type, fromDate: params.from, toDate: params.to, page, size });
      if (requestId === counter.current) setResult(data);
    } catch (err) {
      if (requestId === counter.current) setError(err);
    } finally {
      if (requestId === counter.current) setLoading(false);
    }
  }, [storeId, params, page, size]);

  useEffect(() => {
    load();
  }, [load, reloadKey]);

  const items = result?.items || [];
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={() => onNewDocument('import', [])} className="px-4 py-2 rounded-xl bg-emerald-600 text-white text-sm font-medium inline-flex items-center gap-2 hover:bg-emerald-700">
          <PackagePlus className="w-4 h-4" /> Nhập kho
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
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input type="search" value={keywordInput} onChange={(event) => setKeywordInput(event.target.value)} placeholder="Mã phiếu, nhà cung cấp, ghi chú"
            aria-label="Tìm phiếu kho" className="w-full pl-9 pr-3 py-2 bg-gray-50 border border-gray-100 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary-200" />
        </div>
        <select value={params.type} onChange={(event) => setParams({ type: event.target.value })} aria-label="Loại phiếu" className="px-3 py-2 border border-gray-200 rounded-xl bg-white text-sm">
          <option value="">Mọi loại phiếu</option>
          {Object.entries(DOCUMENT_TYPES).map(([key, value]) => <option key={key} value={key}>{value.label}</option>)}
        </select>
        <label className="flex items-center gap-2 text-sm text-gray-500">Từ
          <input type="date" value={params.from} onChange={(event) => setParams({ from: event.target.value })} className="px-2 py-1.5 border border-gray-200 rounded-lg" />
        </label>
        <label className="flex items-center gap-2 text-sm text-gray-500">đến
          <input type="date" value={params.to} onChange={(event) => setParams({ to: event.target.value })} className="px-2 py-1.5 border border-gray-200 rounded-lg" />
        </label>
      </div>

      <div className="bg-white rounded-2xl border border-gray-100 overflow-hidden">
        {loading && !result ? <Loading text="Đang tải phiếu kho..." /> : error ? (
          <div className="p-4"><ErrorState title="Không tải được phiếu kho" message={error.message} onRetry={load} /></div>
        ) : items.length === 0 ? (
          <p className="text-sm text-gray-500 text-center py-16">Chưa có phiếu kho nào.</p>
        ) : (
          <div className={`overflow-x-auto ${loading ? 'opacity-60' : ''}`}>
            <table className="w-full text-sm min-w-[820px]">
              <thead className="bg-gray-50 text-gray-500 text-left">
                <tr>
                  <th className="px-4 py-3 font-medium">Mã phiếu</th>
                  <th className="px-4 py-3 font-medium">Loại</th>
                  <th className="px-4 py-3 font-medium">Cửa hàng / kho</th>
                  <th className="px-4 py-3 font-medium text-right">Số dòng</th>
                  <th className="px-4 py-3 font-medium text-right">Số lượng</th>
                  <th className="px-4 py-3 font-medium">Nhà cung cấp / lý do</th>
                  <th className="px-4 py-3 font-medium">Người lập</th>
                  <th className="px-4 py-3 font-medium">Thời gian</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {items.map((document) => (
                  <tr key={document.documentId} className="hover:bg-gray-50">
                    <td className="px-4 py-3">
                      <button type="button" onClick={() => setOpenId(document.documentId)} className="font-mono text-xs text-primary-600 hover:underline">{document.documentCode}</button>
                    </td>
                    <td className="px-4 py-3"><span className={`px-2 py-0.5 rounded-full text-xs font-medium ${TYPE_BADGES[document.documentType]}`}>{DOCUMENT_TYPES[document.documentType]?.short}</span></td>
                    <td className="px-4 py-3">{document.storeName}</td>
                    <td className="px-4 py-3 text-right">{document.lineCount}</td>
                    <td className="px-4 py-3 text-right font-medium">{document.totalQuantity}</td>
                    <td className="px-4 py-3 text-xs text-gray-600 max-w-[240px]">
                      {document.supplierName && <p className="font-medium text-gray-800">{document.supplierName}</p>}
                      <p className="truncate">{document.note || '—'}</p>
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
