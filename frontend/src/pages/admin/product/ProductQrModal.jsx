import { useMemo } from 'react';
import { Copy, Download, Printer } from 'lucide-react';
import useToast from '../../../hooks/useToast';
import { BrowserQRCodeSvgWriter } from '@zxing/browser';
import Modal from '../../../components/ui/Modal';

/** SVG markup of a QR code holding `text` (the SKU: the counter's "Quét mã" reads it back as that variant). */
const qrSvg = (text) => {
  try {
    // createElementNS leaves out xmlns; an SVG loaded as an image (for the PNG) needs it
    const svg = new BrowserQRCodeSvgWriter().write(text, 160, 160);
    svg.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
    return svg.outerHTML;
  } catch {
    return '';
  }
};

/** PNG of a tag (white background, QR and the SKU under it) as a Blob. */
const tagPng = (tag) => new Promise((resolve, reject) => {
  const image = new Image();
  image.onload = () => {
    const canvas = document.createElement('canvas');
    canvas.width = 480;
    canvas.height = 540;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(image, 40, 20, 400, 400);
    ctx.fillStyle = '#111';
    ctx.textAlign = 'center';
    ctx.font = 'bold 28px monospace';
    ctx.fillText(tag.sku, 240, 470);
    ctx.font = '22px sans-serif';
    ctx.fillText(`${tag.color} · ${tag.size}`, 240, 508);
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('png'))), 'image/png');
  };
  image.onerror = reject;
  image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(tag.svg)}`;
});

const saveBlob = (blob, name) => {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = name;
  document.body.appendChild(link); // Firefox ignores a link that is not in the page
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
};

const escapeHtml = (text) => String(text).replace(/[&<>"]/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[char]));

/**
 * QR tags of a product's variants. The QR holds the SKU, so it exists as soon as the variant is created: nothing is
 * stored. "In tem" opens the print dialog with one tag per variant.
 */
const ProductQrModal = ({ open, onClose, productName, variants }) => {
  const toast = useToast();
  const tags = useMemo(() => variants.map((variant) => ({ ...variant, svg: qrSvg(variant.sku) })), [variants]);

  const copy = async (tag) => {
    try {
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': tagPng(tag) })]);
      toast.success(`Đã sao chép ảnh QR ${tag.sku}`);
    } catch {
      try {
        await navigator.clipboard.writeText(tag.sku);
        toast.success(`Trình duyệt không cho chép ảnh, đã chép mã ${tag.sku}`);
      } catch { toast.error('Không sao chép được'); }
    }
  };
  const save = async (tag) => {
    try { saveBlob(await tagPng(tag), `qr-${tag.sku}.png`); } catch { toast.error('Không lưu được ảnh QR'); }
  };
  const saveAll = async () => {
    for (const tag of tags) {
      // eslint-disable-next-line no-await-in-loop
      await save(tag);
      // eslint-disable-next-line no-await-in-loop
      await new Promise((resolve) => { setTimeout(resolve, 250); });
    }
  };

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
          <button type="button" onClick={saveAll} disabled={!tags.length} className="px-4 py-2 rounded-xl border border-gray-200 text-sm text-gray-700 inline-flex items-center gap-1.5 disabled:opacity-40">
            <Download className="w-4 h-4" /> Lưu tất cả về máy
          </button>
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
              <div className="mt-2 flex justify-center gap-1.5">
                <button type="button" onClick={() => copy(tag)} className="inline-flex items-center gap-1 rounded-lg border border-gray-200 px-2 py-1 text-xs text-gray-700 hover:border-primary-300 hover:text-primary-600">
                  <Copy className="h-3.5 w-3.5" /> Sao chép
                </button>
                <button type="button" onClick={() => save(tag)} className="inline-flex items-center gap-1 rounded-lg border border-gray-200 px-2 py-1 text-xs text-gray-700 hover:border-primary-300 hover:text-primary-600">
                  <Download className="h-3.5 w-3.5" /> Lưu
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </Modal>
  );
};

export default ProductQrModal;
