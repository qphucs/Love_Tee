import { useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import toast from '../feedback/toastStore';
import StockTab from './StockTab';
import DocumentsTab from './DocumentsTab';
import ReportTab from './ReportTab';
import HistoryTab from './HistoryTab';
import DocumentFormModal from './DocumentFormModal';
import { inventoryApi } from '../../services/storeApi';

const TABS = [
<<<<<<< HEAD
  { key: 'stock', label: 'Số tồn' },
  { key: 'documents', label: 'Phiếu xuất nhập' },
=======
  { key: 'stock', label: 'Tồn kho' },
  { key: 'import', label: 'Nhập kho' },
  { key: 'export', label: 'Xuất kho' },
  { key: 'stocktake', label: 'Kiểm kê' },
  { key: 'report', label: 'Báo cáo' },
>>>>>>> origin/feature/cart-checkout-invoice
  { key: 'history', label: 'Lịch sử' },
];

// old links: ?tab=documents was the list of every document, now the receipts
const TAB_ALIASES = { documents: 'import' };

/**
<<<<<<< HEAD
 * The one stock of the shop (online orders and the counter sell from it): "Số tồn", "Phiếu xuất nhập" (receipts,
 * stocktakes, disposals) and "Lịch sử". Staff cannot dispose. Tab and filters stay in the URL.
 * ?tab=documents&new=import&variantId=12 opens a receipt with that SKU (link "Nhập hàng" of the product page);
 * &productCode=SP000006 instead opens it with every SKU on sale of the product (link of the product list).
=======
 * "Xuất nhập tồn": the one stock of the shop (online orders and the counter sell from it). "Tồn kho" (what is on the
 * shelf now), "Nhập kho" (receipts), "Xuất kho" (issues and disposals, admin), "Kiểm kê" (stocktakes), "Báo cáo" (tồn đầu,
 * nhập, xuất, tồn cuối of a period) and "Lịch sử" (the ledger). Tab and filters stay in the URL.
 * ?tab=import&new=import&variantId=12 opens a receipt with that SKU (link "Nhập kho" of the product page).
>>>>>>> origin/feature/cart-checkout-invoice
 */
const InventoryBoard = ({ isAdmin = false }) => {
  const [searchParams, setSearchParams] = useSearchParams();
  const rawTab = searchParams.get('tab');
  const wantedTab = TAB_ALIASES[rawTab] || rawTab;
  const tab = TABS.some((item) => item.key === wantedTab) ? wantedTab : 'stock';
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

  const openHistory = (row) => update({ tab: 'history', hisKeyword: row.sku, hisPage: '' });

  return (
    <div className="space-y-5">
      <div>
<<<<<<< HEAD
        <h2 className="text-xl font-bold text-gray-900">Quản lý xuất nhập tồn</h2>
        <p className="text-sm text-gray-500 mt-1">
          Một nguồn hàng chung cho đơn online và bán tại quầy. Số lượng chỉ thay đổi qua phiếu xuất nhập, bán hàng và huỷ đơn; tất cả
          thay đổi đều được ghi lịch sử.
=======
        <h2 className="text-xl font-bold text-gray-900">Xuất nhập tồn</h2>
        <p className="text-sm text-gray-500 mt-1">
          Một kho chung cho đơn online và bán tại quầy. Nhập, xuất và kiểm kê đều lập bằng phiếu; bán hàng và huỷ đơn tự cập
          nhật kho. Mọi thay đổi được ghi vào sổ kho và cộng lại thành báo cáo xuất nhập tồn theo kỳ.
>>>>>>> origin/feature/cart-checkout-invoice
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
        <StockTab isAdmin={isAdmin} reloadKey={reloadKey} onNewDocument={openDocument} onHistory={openHistory} />
      )}
      {tab === 'import' && <DocumentsTab kind="import" isAdmin={isAdmin} reloadKey={reloadKey} onNewDocument={openDocument} />}
      {tab === 'export' && <DocumentsTab kind="export" isAdmin={isAdmin} reloadKey={reloadKey} onNewDocument={openDocument} />}
      {tab === 'stocktake' && <DocumentsTab kind="stocktake" isAdmin={isAdmin} reloadKey={reloadKey} onNewDocument={openDocument} />}
      {tab === 'report' && <ReportTab key={reloadKey} onHistory={openHistory} />}
      {tab === 'history' && <HistoryTab reloadKey={reloadKey} />}

      {form && <DocumentFormModal initial={form} isAdmin={isAdmin} onClose={() => setForm(null)} onSaved={saved} />}
    </div>
  );
};

export default InventoryBoard;
