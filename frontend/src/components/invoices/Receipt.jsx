import { formatCurrency } from '../../utils/formatCurrency';
import { formatDateTime } from '../../utils/formatDate';
import { PAYMENT_METHOD_LABELS, PAYMENT_TX_STATUS } from './invoiceLabels';
import useStoreInfo from '../../hooks/useStoreInfo';

// Only the receipt is printed, on 80 mm paper (thermal printer). window.print() prints the page with these rules.
const PRINT_CSS = `
@media print {
  @page { size: 80mm auto; margin: 3mm; }
  body * { visibility: hidden !important; }
  .print-receipt, .print-receipt * { visibility: visible !important; }
  .print-receipt { position: fixed !important; left: 0; top: 0; width: 74mm !important; margin: 0 !important;
    box-shadow: none !important; border: 0 !important; font-size: 11px !important; color: #000 !important; }
}`;

const Row = ({ label, value, bold = false }) => (
  <div className={`flex justify-between gap-2 ${bold ? 'font-bold text-sm' : ''}`}>
    <span>{label}</span>
    <span className="text-right">{value}</span>
  </div>
);

/**
 * Receipt of an invoice (detail from GET /staff/invoices/{id} or POST /pos/invoices). The header and the thank-you
 * line are the shop information (detail.store, from the shop settings; /store-info when missing).
 * An online order also prints its delivery part (receiver, address, carrier and tracking code, shipping fee) and the
 * amount the carrier collects on delivery, so the slip can go with the parcel.
 */
const Receipt = ({ detail }) => {
  const invoice = detail.invoice;
  const storeInfo = useStoreInfo();
  const shop = detail.store || storeInfo;
  const online = invoice.invoiceChannel === 'online';
  const carrier = detail.shippingCarriers?.find((option) => option.code === invoice.carrierName)?.label || invoice.carrierName;
  // cash on delivery still to collect: the COD payments not received yet
  const toCollect = (detail.payments || [])
    .filter((payment) => payment.method === 'cod' && payment.status === 'pending')
    .reduce((sum, payment) => sum + Number(payment.amount), 0);
  return (
    <div className="print-receipt mx-auto w-[300px] max-w-full bg-white border border-gray-200 rounded-xl p-4 font-mono text-xs text-gray-900">
      <style>{PRINT_CSS}</style>
      <div className="text-center">
        <p className="text-base font-bold">{shop.storeName || 'LoveTee'}</p>
        {shop.address && <p>{shop.address}</p>}
        {shop.phone && <p>ĐT: {shop.phone}</p>}
        <p className="mt-1 font-semibold">{online ? 'HÓA ĐƠN BÁN HÀNG ONLINE' : 'HÓA ĐƠN BÁN HÀNG'}</p>
        <p>{invoice.invoiceCode}</p>
        <p>{formatDateTime(invoice.createdAt)}</p>
      </div>
      <div className="mt-2 border-t border-dashed border-gray-400 pt-2 space-y-0.5">
        {detail.seller && <Row label="Thu ngân" value={detail.seller.fullName} />}
        <Row label={online ? 'Người mua' : 'Khách hàng'} value={invoice.buyerName || detail.customer?.fullName || 'Khách lẻ'} />
        {(invoice.buyerPhone || detail.customer?.phone) && <Row label="SĐT" value={invoice.buyerPhone || detail.customer.phone} />}
      </div>
      {online && (
        <div className="mt-2 border-t border-dashed border-gray-400 pt-2 space-y-0.5">
          <p className="font-semibold">GIAO ĐẾN</p>
          <Row label="Người nhận" value={invoice.receiverName || invoice.buyerName} />
          {(invoice.receiverPhone || invoice.buyerPhone) && <Row label="SĐT" value={invoice.receiverPhone || invoice.buyerPhone} />}
          {invoice.receiverFullAddress && <p>Địa chỉ: {invoice.receiverFullAddress}</p>}
          {carrier && <Row label="Vận chuyển" value={carrier} />}
          {invoice.trackingCode && <Row label="Mã vận đơn" value={invoice.trackingCode} />}
          {invoice.note && <p>Ghi chú: {invoice.note}</p>}
        </div>
      )}
      <div className="mt-2 border-t border-dashed border-gray-400 pt-2 space-y-1.5">
        {invoice.items.map((item) => (
          <div key={item.invoiceDetailId}>
            <p className="font-semibold">{item.productName}</p>
            <Row label={`${item.option?.replace('Size: ', '').replace(' | Màu: ', '/') || item.sku} x${item.quantity} @${formatCurrency(item.unitPrice)}`}
              value={formatCurrency(item.lineTotal)} />
          </div>
        ))}
      </div>
      <div className="mt-2 border-t border-dashed border-gray-400 pt-2 space-y-0.5">
        <Row label="Tạm tính" value={formatCurrency(invoice.subtotalAmount)} />
        {Number(invoice.customizationFee) > 0 && <Row label="Phí custom" value={formatCurrency(invoice.customizationFee)} />}
        {Number(invoice.discountAmount) > 0 && (
          <Row label={`Giảm giá${detail.vouchers?.length ? ` (${detail.vouchers.map((voucher) => voucher.label || voucher.code).join(', ')})` : ''}`}
            value={`-${formatCurrency(invoice.discountAmount)}`} />
        )}
        {online && (
          <Row label="Phí vận chuyển" value={Number(invoice.shippingFee) > 0 ? formatCurrency(invoice.shippingFee) : 'Miễn phí'} />
        )}
        <Row label="TỔNG CỘNG" value={formatCurrency(invoice.grandTotal)} bold />
      </div>
      <div className="mt-2 border-t border-dashed border-gray-400 pt-2 space-y-0.5">
        {detail.payments?.map((payment) => (
          <div key={payment.paymentTransactionId}>
            <Row label={`${PAYMENT_METHOD_LABELS[payment.method] || payment.method}${online && payment.status !== 'success' ? ` (${PAYMENT_TX_STATUS[payment.status] || payment.status})` : ''}`}
              value={formatCurrency(payment.amount)} />
            {payment.method === 'cash' && payment.cashGiven != null && (
              <>
                <Row label="  Khách đưa" value={formatCurrency(payment.cashGiven)} />
                <Row label="  Tiền thừa" value={formatCurrency(payment.changeAmount)} />
              </>
            )}
          </div>
        ))}
        {online && toCollect > 0 && (
          <div className="mt-1 border border-gray-900 rounded p-1">
            <Row label="THU HỘ (COD)" value={formatCurrency(toCollect)} bold />
          </div>
        )}
        {online && toCollect === 0 && invoice.paymentStatus === 'paid' && <p className="text-center font-semibold">ĐÃ THANH TOÁN - KHÔNG THU TIỀN</p>}
      </div>
      {/* a customer in love: a wish for their coming moment (or their love days), the shop's personal touch */}
      {detail.loveNote && <p className="mt-3 text-center font-semibold border-t border-b border-dashed border-gray-300 py-1.5">❤ {detail.loveNote}</p>}
      <p className="mt-3 text-center">{shop.receiptFooter || storeInfo.receiptFooter}</p>
    </div>
  );
};

export default Receipt;
