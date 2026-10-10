import { useCallback, useEffect, useRef, useState } from 'react';
import { Search } from 'lucide-react';
import Loading from '../shared/Loading';
import ErrorState from '../shared/ErrorState';
import Pagination from '../shared/Pagination';
import MovementTable, { MOVEMENT_TYPES } from './MovementTable';
import { DocumentDetailModal } from './DocumentsTab';
import { inventoryApi } from '../../services/storeApi';
import useListParams, { useDebouncedSearch } from '../../hooks/useListParams';

/**
 * "Lịch sử": every stock movement, newest first. Filters: SKU / product / document code, type (with "Ngừng kinh
 * doanh"), date range and the person; the store comes from the board (admin: one store or all of them).
 */
const HistoryTab = ({ storeId, showStore, reloadKey }) => {
  const { params, page, size, setParams, setPage, setSize } = useListParams({ keyword: '', type: '', from: '', to: '', actor: '' }, { prefix: 'his' });
  const applyKeyword = useCallback((keyword) => setParams({ keyword }), [setParams]);
  const [keywordInput, setKeywordInput] = useDebouncedSearch(params.keyword, applyKeyword);
  const [actors, setActors] = useState([]);
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [openDocument, setOpenDocument] = useState(null);
  const counter = useRef(0);

  useEffect(() => {
    inventoryApi.getActors(storeId).then(setActors).catch(() => setActors([]));
  }, [storeId]);

  const load = useCallback(async () => {
    const requestId = ++counter.current;
    setLoading(true);
    setError(null);
    try {
      const data = await inventoryApi.searchMovements({ storeId, keyword: params.keyword, type: params.type, fromDate: params.from,
        toDate: params.to, actorId: params.actor, page, size });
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
      <div className="bg-white rounded-2xl border border-gray-100 p-4 flex flex-col xl:flex-row gap-3 xl:items-center">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input type="search" value={keywordInput} onChange={(event) => setKeywordInput(event.target.value)} placeholder="SKU, mã SP, tên, mã phiếu, mã hoá đơn"
            aria-label="Tìm trong lịch sử kho" className="w-full pl-9 pr-3 py-2 bg-gray-50 border border-gray-100 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary-200" />
        </div>
        <select value={params.type} onChange={(event) => setParams({ type: event.target.value })} aria-label="Loại biến động" className="px-3 py-2 border border-gray-200 rounded-xl bg-white text-sm">
          <option value="">Mọi loại</option>
          {MOVEMENT_TYPES.map((type) => <option key={type.value} value={type.value}>{type.label}</option>)}
        </select>
        <select value={params.actor} onChange={(event) => setParams({ actor: event.target.value })} aria-label="Người thực hiện" className="px-3 py-2 border border-gray-200 rounded-xl bg-white text-sm">
          <option value="">Mọi người thực hiện</option>
          {actors.map((actor) => <option key={actor.accountId} value={actor.accountId}>{actor.name}</option>)}
        </select>
        <label className="flex items-center gap-2 text-sm text-gray-500">Từ
          <input type="date" value={params.from} onChange={(event) => setParams({ from: event.target.value })} className="px-2 py-1.5 border border-gray-200 rounded-lg" />
        </label>
        <label className="flex items-center gap-2 text-sm text-gray-500">đến
          <input type="date" value={params.to} onChange={(event) => setParams({ to: event.target.value })} className="px-2 py-1.5 border border-gray-200 rounded-lg" />
        </label>
      </div>

      <div className="bg-white rounded-2xl border border-gray-100 overflow-hidden">
        {loading && !result ? <Loading text="Đang tải lịch sử kho..." /> : error ? (
          <div className="p-4"><ErrorState title="Không tải được lịch sử kho" message={error.message} onRetry={load} /></div>
        ) : items.length === 0 ? (
          <p className="text-sm text-gray-500 text-center py-16">Không có biến động nào khớp bộ lọc.</p>
        ) : (
          <div className={loading ? 'opacity-60' : ''}>
            <MovementTable rows={items} showStore={showStore} showProduct onOpenDocument={setOpenDocument} />
          </div>
        )}
        {result && !error && (
          <Pagination page={result.page} size={result.size} totalItems={result.totalItems} totalPages={result.totalPages}
            onPageChange={setPage} onSizeChange={setSize} />
        )}
      </div>

      <DocumentDetailModal documentId={openDocument} onClose={() => setOpenDocument(null)} />
    </div>
  );
};

export default HistoryTab;
