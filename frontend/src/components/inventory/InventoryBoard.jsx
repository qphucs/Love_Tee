import { useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import Notice from '../admin/Notice';
import StockTab from './StockTab';
import DocumentsTab from './DocumentsTab';
import HistoryTab from './HistoryTab';
import StoresTab from './StoresTab';
import DocumentFormModal from './DocumentFormModal';
import { inventoryApi } from '../../services/storeApi';

const TABS = [
  { key: 'stock', label: 'Tồn kho' },
  { key: 'documents', label: 'Phiếu kho' },
  { key: 'history', label: 'Lịch sử' },
  { key: 'stores', label: 'Cửa hàng & kho', adminOnly: true },
];

/**
 * Stock of the stores: "Tồn kho", "Phiếu kho" (receipts, stocktakes, disposals), "Lịch sử" and, for the admin,
 * "Cửa hàng & kho". Staff always work on their own store (the backend refuses another one) and cannot dispose;
 * the admin chooses the store (lists can show every store). Tab, store and filters stay in the URL.
 * ?tab=documents&new=import&variantId=12 opens a receipt with that SKU (link "Nhập kho" of the product page).
 */
const InventoryBoard = ({ stores = null, isAdmin = false, onStoresChanged }) => {
  const [searchParams, setSearchParams] = useSearchParams();
  const tab = TABS.some((item) => item.key === searchParams.get('tab') && (isAdmin || !item.adminOnly)) ? searchParams.get('tab') : 'stock';
  const defaultStore = stores?.find((store) => store.isWarehouse && store.isActive) || stores?.find((store) => store.isActive);
  const storeParam = searchParams.get('store');
  // stock list: one store; documents / history (admin): one store or every store ('all')
  const selected = isAdmin ? (storeParam || String(defaultStore?.storeId || '')) : '';
  const listStoreId = isAdmin && selected !== 'all' ? selected || undefined : undefined;
  const stockStoreId = isAdmin ? (selected === 'all' ? String(defaultStore?.storeId || '') : selected) || undefined : undefined;
  const [staffStore, setStaffStore] = useState(null);
  const [form, setForm] = useState(null); // DocumentFormModal initial
  const [notice, setNotice] = useState(null);
  const [reloadKey, setReloadKey] = useState(0);
  const handledLink = useRef(false);

  const update = useCallback((changes) => setSearchParams((current) => {
    const next = new URLSearchParams(current);
    Object.entries(changes).forEach(([key, value]) => (value ? next.set(key, value) : next.delete(key)));
    return next;
  }, { replace: true }), [setSearchParams]);

  const openDocument = useCallback((type, rows) => {
    setForm({ type, rows, storeId: isAdmin ? stockStoreId : undefined, storeName: staffStore?.storeName });
  }, [isAdmin, stockStoreId, staffStore]);

  // "Nhập kho" link of the product page: open the receipt once with the SKU chosen
  useEffect(() => {
    const type = searchParams.get('new');
    if (!type || handledLink.current) return;
    handledLink.current = true;
    const variantId = searchParams.get('variantId');
    const done = (rows) => {
      openDocument(type, rows);
      update({ new: '', variantId: '' });
    };
    if (variantId) {
      inventoryApi.getSku(variantId, stockStoreId).then((row) => done([row])).catch(() => done([]));
    } else {
      done([]);
    }
  }, [searchParams, openDocument, update, stockStoreId]);

  const saved = (message) => {
    setForm(null);
    setNotice({ type: 'success', text: message });
    setReloadKey((key) => key + 1);
  };

  const onStoreLoaded = useCallback((store) => setStaffStore(store), []);
  const headerStore = isAdmin ? stores?.find((store) => String(store.storeId) === selected)?.storeName : staffStore?.storeName;

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-gray-900">Kho hàng</h2>
          <p className="text-sm text-gray-500 mt-1">
            {selected === 'all' ? 'Mọi cửa hàng và kho' : <>Tồn kho tại <strong>{headerStore || 'cửa hàng'}</strong></>}. Số lượng chỉ thay đổi qua phiếu kho, bán hàng và huỷ đơn; mọi thay đổi đều được ghi lịch sử.
          </p>
        </div>
        {isAdmin && tab !== 'stores' && (
          <select value={selected} onChange={(event) => update({ store: event.target.value })} aria-label="Cửa hàng / kho"
            className="px-3 py-2 border border-gray-200 rounded-xl bg-white text-sm">
            {tab !== 'stock' && <option value="all">Tất cả cửa hàng & kho</option>}
            {stores.map((store) => (
              <option key={store.storeId} value={store.storeId}>{store.storeName}{store.isWarehouse ? ' (kho tổng)' : ''}{store.isActive ? '' : ' (ngừng)'}</option>
            ))}
          </select>
        )}
      </div>

      <div className="flex gap-1 overflow-x-auto border-b border-gray-200" role="tablist">
        {TABS.filter((item) => isAdmin || !item.adminOnly).map((item) => (
          <button key={item.key} type="button" role="tab" aria-selected={tab === item.key}
            onClick={() => update({ tab: item.key === 'stock' ? '' : item.key })}
            className={`px-4 py-2 text-sm font-medium whitespace-nowrap border-b-2 -mb-px ${tab === item.key ? 'border-primary-600 text-primary-600' : 'border-transparent text-gray-500 hover:text-gray-800'}`}>
            {item.label}
          </button>
        ))}
      </div>

      <Notice notice={notice} onClose={() => setNotice(null)} />

      {tab === 'stock' && (
        <StockTab storeId={stockStoreId} isAdmin={isAdmin} reloadKey={reloadKey} onNewDocument={openDocument} onStoreLoaded={onStoreLoaded}
          onHistory={(row) => update({ tab: 'history', hisKeyword: row.sku, hisPage: '' })} />
      )}
      {tab === 'documents' && <DocumentsTab storeId={listStoreId} isAdmin={isAdmin} reloadKey={reloadKey} onNewDocument={openDocument} />}
      {tab === 'history' && <HistoryTab storeId={listStoreId} showStore={isAdmin && selected === 'all'} reloadKey={reloadKey} />}
      {tab === 'stores' && isAdmin && <StoresTab onStoresChanged={onStoresChanged} />}

      {form && <DocumentFormModal initial={form} stores={stores} isAdmin={isAdmin} onClose={() => setForm(null)} onSaved={saved} />}
    </div>
  );
};

export default InventoryBoard;
