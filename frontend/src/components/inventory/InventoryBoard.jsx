import { useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import toast from '../feedback/toastStore';
import StockTab from './StockTab';
import DocumentsTab from './DocumentsTab';
import HistoryTab from './HistoryTab';
import DocumentFormModal from './DocumentFormModal';
import { inventoryApi } from '../../services/storeApi';

const TABS = [
  { key: 'stock', label: 'Số tồn' },
  { key: 'documents', label: 'Phiếu xuất nhập' },
  { key: 'history', label: 'Lịch sử' },
];

/**
 * The one stock of the shop (online orders and the counter sell from it): "Số tồn", "Phiếu xuất nhập" (receipts,
 * stocktakes, disposals) and "Lịch sử". Staff cannot dispose. Tab and filters stay in the URL.
 * ?tab=documents&new=import&variantId=12 opens a receipt with that SKU (link "Nhập hàng" of the product page);
 * &productCode=SP000006 instead opens it with every SKU on sale of the product (link of the product list).
 */
const InventoryBoard = ({ isAdmin = false }) => {
  const [searchParams, setSearchParams] = useSearchParams();
  const tab = TABS.some((item) => item.key === searchParams.get('tab')) ? searchParams.get('tab') : 'stock';
  const [form, setForm] = useState(null); // DocumentFormModal initial
  const [reloadKey, setReloadKey] = useState(0);
  const handledLink = useRef(false);

  const update = useCallback((changes) => setSearchParams((current) => {
    const next = new URLSearchParams(current);
    Object.entries(changes).forEach(([key, value]) => (value ? next.set(key, value) : next.delete(key)));
    return next;
  }, { replace: true }), [setSearchParams]);

  const openDocument = useCallback((type, rows) => setForm({ type, rows }), []);

  // "Nhập hàng" link of the product page: open the receipt once with the SKU chosen
  useEffect(() => {
    const type = searchParams.get('new');
    if (!type || handledLink.current) return;
    handledLink.current = true;
    const variantId = searchParams.get('variantId');
    const productCode = searchParams.get('productCode');
    const done = (rows) => {
      openDocument(type, rows);
      update({ new: '', variantId: '', productCode: '' });
    };
    if (variantId) {
      inventoryApi.getSku(variantId).then((row) => done([row])).catch(() => done([]));
    } else if (productCode) {
      // every SKU on sale of the product (link "Nhập hàng" of the product list)
      inventoryApi.getStock({ keyword: productCode, size: 100 })
        .then((page) => done((page?.items || []).filter((row) => row.productCode === productCode && row.active)))
        .catch(() => done([]));
    } else {
      done([]);
    }
  }, [searchParams, openDocument, update]);

  const saved = (message) => {
    setForm(null);
    toast.success(message);
    setReloadKey((key) => key + 1);
  };

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-xl font-bold text-gray-900">Quản lý xuất nhập tồn</h2>
        <p className="text-sm text-gray-500 mt-1">
          Một nguồn hàng chung cho đơn online và bán tại quầy. Số lượng chỉ thay đổi qua phiếu xuất nhập, bán hàng và huỷ đơn; tất cả
          thay đổi đều được ghi lịch sử.
        </p>
      </div>

      <div className="flex gap-1 overflow-x-auto border-b border-gray-200" role="tablist">
        {TABS.map((item) => (
          <button key={item.key} type="button" role="tab" aria-selected={tab === item.key}
            onClick={() => update({ tab: item.key === 'stock' ? '' : item.key })}
            className={`px-4 py-2 text-sm font-medium whitespace-nowrap border-b-2 -mb-px ${tab === item.key ? 'border-primary-600 text-primary-600' : 'border-transparent text-gray-500 hover:text-gray-800'}`}>
            {item.label}
          </button>
        ))}
      </div>

      {tab === 'stock' && (
        <StockTab isAdmin={isAdmin} reloadKey={reloadKey} onNewDocument={openDocument}
          onHistory={(row) => update({ tab: 'history', hisKeyword: row.sku, hisPage: '' })} />
      )}
      {tab === 'documents' && <DocumentsTab isAdmin={isAdmin} reloadKey={reloadKey} onNewDocument={openDocument} />}
      {tab === 'history' && <HistoryTab reloadKey={reloadKey} />}

      {form && <DocumentFormModal initial={form} isAdmin={isAdmin} onClose={() => setForm(null)} onSaved={saved} />}
    </div>
  );
};

export default InventoryBoard;
