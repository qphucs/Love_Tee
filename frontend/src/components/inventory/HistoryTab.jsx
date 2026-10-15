import { useEffect, useState } from 'react';
import { History } from 'lucide-react';
import Loading from '../shared/Loading';
import ErrorState from '../shared/ErrorState';
import Pagination from '../shared/Pagination';
import MovementTable, { MOVEMENT_TYPES } from './MovementTable';
import { DocumentDetailModal } from './DocumentsTab';
import { inventoryApi } from '../../services/storeApi';
import useListQuery from '../../hooks/useListQuery';
import SearchBox from '../shared/SearchBox';
import NoResults from '../shared/NoResults';

/**
 * "Lịch sử": every stock movement, newest first. Filters: SKU / product / document code, type (with "Ngừng kinh
 * doanh"), date range and the person; the store comes from the board (admin: one store or all of them).
 */
const HistoryTab = ({ storeId, showStore, reloadKey }) => {
  const movementList = useListQuery({
    defaults: { type: '', from: '', to: '', actor: '' },
    prefix: 'his',
    deps: [storeId, reloadKey],
    fetcher: ({ keyword: listKeyword, type, from, to, actor, page, size }, options) => inventoryApi.searchMovements({
      storeId, keyword: listKeyword, type, fromDate: from, toDate: to, actorId: actor, page, size,
    }, options),
  });
  const { params, setParams, setPage, setSize, result, loading, error, keyword, reload: load } = movementList;
  const [actors, setActors] = useState([]);
  const [openDocument, setOpenDocument] = useState(null);

  useEffect(() => {
    inventoryApi.getActors(storeId).then(setActors).catch(() => setActors([]));
  }, [storeId]);


  const items = result?.items || [];
  return (
    <div className="space-y-4">
      <div className="bg-white rounded-2xl border border-gray-100 p-4 flex flex-col xl:flex-row gap-3 xl:items-center">
        <SearchBox {...movementList.search} className="flex-1" placeholder="Tìm theo SKU, mã SP, tên, mã phiếu, mã hoá đơn…" ariaLabel="Tìm trong lịch sử kho" />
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
          <NoResults keyword={keyword} emptyText="Không có biến động nào khớp bộ lọc" icon={History} onClear={movementList.search.onClear} />
        ) : (
          <div className={loading ? 'opacity-60' : ''}>
            <MovementTable rows={items} showStore={showStore} showProduct onOpenDocument={setOpenDocument} keyword={keyword} />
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
