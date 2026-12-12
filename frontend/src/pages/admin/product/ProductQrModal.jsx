import { useMemo } from 'react';
import { Printer } from 'lucide-react';
import { BrowserQRCodeSvgWriter } from '@zxing/browser';
import Modal from '../../../components/ui/Modal';

/** SVG markup of a QR code holding `text` (the SKU: the counter's "Quét mã" reads it back as that variant). */
const qrSvg = (text) => {
  try {
    return new BrowserQRCodeSvgWriter().write(text, 160, 160).outerHTML;
  } catch {
    return '';
  }
};

const escapeHtml = (text) => String(text).replace(/[&<>"]/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[char]));

/**
 * QR tags of a product's variants. The QR holds the SKU, so it exists as soon as the variant is created: nothing is
 * stored. "In tem" opens the print dialog with one tag per variant.
 */
const ProductQrModal = ({ open, onClose, productName, variants }) => {
  const tags = useMemo(() => variants.map((variant) => ({ ...variant, svg: qrSvg(variant.sku) })), [variants]);

  const print = () => {
    const win = window.open('', '_blank', 'width=900,height=700');
    if (!win) return;
    const cells = tags.map((tag) => `<div class="tag">${tag.svg}<b>${escapeHtml(tag.sku)}</b><span>${escapeHtml(productName)}</span><span>${escapeHtml(tag.color)} · ${escapeHtml(tag.size)}</span></div>`).join('');
    win.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>Tem QR ${escapeHtml(productName)}</title>
<style>body{font-family:sans-serif;margin:12px}.grid{display:flex;flex-wrap:wrap;gap:8px}.tag{width:190px;border:1px solid #bbb;padding:8px;text-align:center;page-break-inside:avoid;font-size:11px}
.tag svg{width:130px;height:130px}.tag b{display:block;font-family:monospace;font-size:12px;margin-top:4px}.tag span{display:block;color:#444}</style></head>
<body><div class="grid">${cells}</div><script>window.onload=function(){window.print()}</script></body></html>`);
    win.document.close();
  };

  return (
    <Modal open={open} size="xl" title="Mã QR sản phẩm" description={`${productName} · QR chứa mã SKU, quét được ở màn bán hàng tại quầy`} onClose={onClose}
      footer={(
        <>
          <button type="button" onClick={print} className="px-4 py-2 rounded-xl bg-primary-600 text-white text-sm font-medium inline-flex items-center gap-1.5">
            <Printer className="w-4 h-4" /> In tem
          </button>
          <button type="button" onClick={onClose} className="px-4 py-2 rounded-xl border border-gray-200 text-sm text-gray-600">Đóng</button>
        </>
      )}>
      {tags.length === 0 ? <p className="text-sm text-gray-500">Sản phẩm chưa có biến thể.</p> : (
        <ul className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
          {tags.map((tag) => (
            <li key={tag.variantId} className="rounded-xl border border-gray-200 p-3 text-center">
              <div className="mx-auto h-28 w-28 [&>svg]:h-full [&>svg]:w-full" dangerouslySetInnerHTML={{ __html: tag.svg }} />
              <p className="mt-1 font-mono text-xs font-semibold text-gray-900 break-all">{tag.sku}</p>
              <p className="text-xs text-gray-500">{tag.color} · {tag.size}</p>
            </li>
          ))}
        </ul>
      )}
    </Modal>
  );
};

export default ProductQrModal;
