import { useEffect, useState } from 'react';
import { AlertTriangle, Loader2 } from 'lucide-react';
import Modal from '../ui/Modal';
import { adminProductApi } from '../../services/adminApi';

/**
 * "Xoá" = "Ngừng kinh doanh" of a product or a variant, and "Kinh doanh lại".
 * Discontinuing first asks the backend what would happen: "Tồn kho của X SKU (tổng N sản phẩm) sẽ về 0", or the list
 * of pending online orders that block it. target: { kind: 'product' | 'variant', id, code, name, isActive }.
 * onDone(message) after a successful change.
 */
const DiscontinueDialog = ({ target, onDone, onCancel }) => {
  const [check, setCheck] = useState(null);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const discontinuing = Boolean(target?.isActive);
  const isProduct = target?.kind === 'product';

  useEffect(() => {
    setCheck(null);
    setError('');
    if (!target || !target.isActive) return undefined;
    let cancelled = false;
    const request = isProduct ? adminProductApi.checkDiscontinue(target.id) : adminProductApi.checkVariantDiscontinue(target.id);
    request.then((data) => { if (!cancelled) setCheck(data); }).catch((err) => { if (!cancelled) setError(err.message); });
    return () => { cancelled = true; };
  }, [target, isProduct]);

  const confirm = async () => {
    setSaving(true);
    setError('');
    try {
      const response = isProduct
        ? await adminProductApi.updateProductStatus(target.id, !target.isActive)
        : await adminProductApi.updateVariantStatus(target.id, !target.isActive);
      onDone(response.message);
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  if (!target) return null;
  const blocked = discontinuing && check?.blocked;
  const waiting = discontinuing && !check && !error;
  const what = isProduct ? 'sản phẩm' : 'biến thể';

  return (
    <Modal open size="sm" onClose={onCancel} closeDisabled={saving}
      title={discontinuing ? `Ngừng kinh doanh ${target.code}?` : `Kinh doanh lại ${target.code}?`}
      footer={(
        <>
          <button type="button" onClick={onCancel} disabled={saving} className="px-4 py-2 rounded-xl border border-gray-200 text-sm text-gray-600">
            {blocked ? 'Đóng' : 'Hủy'}
          </button>
          {!blocked && (
            <button type="button" onClick={confirm} disabled={saving || waiting}
              className={`px-4 py-2 rounded-xl text-sm font-medium text-white flex items-center gap-2 disabled:opacity-60 ${discontinuing ? 'bg-red-600 hover:bg-red-700' : 'bg-primary-600 hover:bg-primary-700'}`}>
              {(saving || waiting) && <Loader2 className="w-4 h-4 animate-spin" />}
              {discontinuing ? 'Ngừng kinh doanh' : 'Kinh doanh lại'}
            </button>
          )}
        </>
      )}>
      <div className="space-y-3 text-sm text-gray-700">
        <p className="font-medium text-gray-900">{target.name}</p>
        {discontinuing ? (
          waiting ? <p className="text-gray-500">Đang kiểm tra tồn kho và đơn hàng...</p> : blocked ? (
            <div className="rounded-xl bg-amber-50 border border-amber-200 p-3 text-amber-800">
              <p className="font-medium flex items-center gap-2"><AlertTriangle className="w-4 h-4" /> Chưa thể ngừng kinh doanh</p>
              <p className="mt-1">Còn {check.pendingInvoiceCodes.length} đơn online chưa xác nhận có {what} này. Hãy xác nhận hoặc huỷ các đơn sau trước:</p>
              <p className="mt-2 font-mono text-xs break-words">{check.pendingInvoiceCodes.join(', ')}</p>
            </div>
          ) : check && (
            <>
              <div className="rounded-xl bg-red-50 border border-red-200 p-3 text-red-700">
                Tồn kho của <strong>{check.skuWithStock} SKU</strong> (tổng <strong>{check.units} sản phẩm</strong>) sẽ về 0 ở mọi cửa hàng và kho.
              </div>
              <ul className="list-disc pl-5 space-y-1 text-gray-600">
                <li>Mỗi SKU còn hàng được ghi một dòng "Ngừng kinh doanh" vào lịch sử kho.</li>
                <li>{isProduct ? 'Sản phẩm và mọi biến thể' : 'Biến thể'} biến mất khỏi cửa hàng và máy bán tại quầy; giỏ hàng đang chứa sẽ báo "Sản phẩm đã ngừng bán".</li>
                <li>Dữ liệu và hoá đơn cũ vẫn được giữ nguyên (xoá mềm).</li>
              </ul>
            </>
          )
        ) : (
          <p>{isProduct ? 'Sản phẩm và các biến thể' : 'Biến thể'} sẽ được bán lại với <strong>tồn kho 0</strong>. Muốn bán, hãy lập phiếu nhập kho ở mục Kho hàng.</p>
        )}
        {error && <p className="text-red-600 bg-red-50 rounded-lg p-2">{error}</p>}
      </div>
    </Modal>
  );
};

export default DiscontinueDialog;
