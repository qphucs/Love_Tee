import { useEffect, useState } from 'react';
import { ArrowLeft, ChevronLeft, ChevronRight, PackageX, Plus } from 'lucide-react';
import Modal from '../ui/Modal';
import SearchBox from '../shared/SearchBox';
import Highlight from '../shared/Highlight';
import Loading from '../shared/Loading';
import ProductThumb from './ProductThumb';
import { formatCurrency } from '../../utils/formatCurrency';

const PAGE_SIZE = 8;

/**
 * "Chọn sản phẩm" at the counter: the products as a table (search + pages), then "Chọn" shows that product's sizes and
 * colours as chips; the variant (SKU, price, stock) is shown before it goes to the cart. The search, the product list
 * and adding to the cart stay in StaffPos (same stock figures as before).
 */
/** "Áo 1" / "Áo 2" of a pair at the counter: one select of the variants of the product (sold out disabled). */
const PairSelect = ({ label, variants, value, onChange }) => (
  <label className="block text-sm">
    <span className="mb-1 block text-xs font-medium text-gray-500">{label}</span>
    <select value={value ?? ''} onChange={(event) => onChange(event.target.value ? Number(event.target.value) : null)}
      className="w-full rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm">
      <option value="">Chọn màu / size…</option>
      {variants.map((variant) => (
        <option key={variant.variantId} value={variant.variantId} disabled={variant.stock === 0}>
          {variant.color} / {variant.size} — còn {variant.stock}
        </option>
      ))}
    </select>
  </label>
);

const PosProductPicker = ({
  open, onClose, search, products, loading, searchedKeyword, cart, sizeTags, onAdd, onAddPair, inline = false,
}) => {
  const [page, setPage] = useState(0);
  const [product, setProduct] = useState(null); // product whose sizes / colours are shown
  const [size, setSize] = useState(null);
  const [color, setColor] = useState(null);
  // "Bán cặp": two shirts of the product at the pair price, each its own colour / size
  const [pairMode, setPairMode] = useState(false);
  const [pairIds, setPairIds] = useState([null, null]);

  // a new search starts at page 1; closing the box goes back to the list
  useEffect(() => { setPage(0); }, [products]);
  useEffect(() => { if (!open) setProduct(null); }, [open]);

  const pages = Math.max(1, Math.ceil(products.length / PAGE_SIZE));
  const shown = products.slice(page * PAGE_SIZE, page * PAGE_SIZE + PAGE_SIZE);

  const choose = (item) => {
    setProduct(item);
    setPairMode(false);
    setPairIds([null, null]);
    // pre-select when there is only one choice, or the only size / colour in stock
    const sizes = [...new Set(item.variants.map((variant) => variant.size))];
    const colors = [...new Set(item.variants.map((variant) => variant.color))];
    setSize(sizes.length === 1 ? sizes[0] : null);
    setColor(colors.length === 1 ? colors[0] : null);
  };

  const sizes = product ? [...new Set(product.variants.map((variant) => variant.size))] : [];
  const colors = product ? [...new Set(product.variants.map((variant) => variant.color))] : [];
  const variantOf = (s, c) => product?.variants.find((variant) => variant.size === s && variant.color === c);
  const stockOfSize = (s) => product.variants.filter((variant) => variant.size === s).reduce((sum, v) => sum + v.stock, 0);
  const variant = size && color ? variantOf(size, color) : null;
  const inCart = variant ? cart.find((item) => item.variantId === variant.variantId)?.quantity || 0 : 0;

  const chip = (active, disabled) => `px-3 py-1.5 rounded-lg border text-sm font-medium transition ${active
    ? 'border-primary-600 bg-primary-50 text-primary-700 ring-1 ring-primary-600'
    : disabled ? 'border-gray-200 text-gray-300 line-through cursor-not-allowed'
      : 'border-gray-200 text-gray-700 hover:border-primary-300'}`;

  const body = (
    <>
      {product ? (
        <div className="space-y-4">
          <button type="button" onClick={() => setProduct(null)} className="text-sm text-gray-600 hover:text-primary-600 inline-flex items-center gap-1">
            <ArrowLeft className="w-4 h-4" /> Danh sách sản phẩm
          </button>
          <div className="flex gap-4">
            <ProductThumb url={product.thumbnailUrl} name={product.productName} className="w-28 h-28 shrink-0" />
            <div className="min-w-0 flex-1 space-y-3">
              {product.totalStock === 0 && (
                <p className="text-sm rounded-xl bg-red-50 text-red-700 px-3 py-2">
                  Sản phẩm này đã hết hàng ở tất cả size và màu. Lập phiếu nhập hàng để bán tiếp.
                </p>
              )}
              <div>
                <p className="text-xs font-medium text-gray-500 mb-1.5">Size</p>
                <div className="flex flex-wrap gap-2">
                  {sizes.map((s) => (
                    <button key={s} type="button" disabled={stockOfSize(s) === 0} onClick={() => setSize(s)} className={chip(size === s, stockOfSize(s) === 0)}>
                      {s}
                      {sizeTags(s).map((tag) => <span key={tag} className="ml-1.5 text-[10px] font-semibold text-rose-700 bg-rose-50 rounded px-1">{tag}</span>)}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <p className="text-xs font-medium text-gray-500 mb-1.5">Màu</p>
                <div className="flex flex-wrap gap-2">
                  {colors.map((c) => {
                    const v = size ? variantOf(size, c) : null;
                    const disabled = size ? !v || v.stock === 0 : !product.variants.some((item) => item.color === c && item.stock > 0);
                    return <button key={c} type="button" disabled={disabled} onClick={() => setColor(c)} className={chip(color === c, disabled)}>{c}</button>;
                  })}
                </div>
              </div>
            </div>
          </div>
          {product.allowPair && (
            <div className="flex gap-2" role="radiogroup" aria-label="Cách bán">
              {[{ key: false, label: 'Bán đơn' }, { key: true, label: `Bán cặp · ${formatCurrency(product.pairPrice)}` }].map((option) => (
                <button key={String(option.key)} type="button" role="radio" aria-checked={pairMode === option.key}
                  onClick={() => setPairMode(option.key)} className={chip(pairMode === option.key, false)}>
                  {option.label}
                </button>
              ))}
            </div>
          )}
          {pairMode ? (() => {
            const [first, second] = pairIds.map((id) => product.variants.find((item) => item.variantId === id) || null);
            const pairsLeft = first && second
              ? (first.variantId === second.variantId ? Math.floor(first.stock / 2) : Math.min(first.stock, second.stock)) : 0;
            return (
              <div className="space-y-3 rounded-xl border border-gray-200 bg-gray-50 px-4 py-3">
                <div className="grid gap-3 sm:grid-cols-2">
                  {['Áo 1', 'Áo 2'].map((label, index) => (
                    <PairSelect key={label} label={label} variants={product.variants} value={pairIds[index]}
                      onChange={(id) => setPairIds((current) => current.map((value, at) => (at === index ? id : value)))} />
                  ))}
                </div>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <p className="text-sm">
                    {product.pairOriginalPrice != null && Number(product.pairOriginalPrice) > Number(product.pairPrice) && (
                      <span className="mr-1.5 text-gray-400 line-through">{formatCurrency(product.pairOriginalPrice)}</span>
                    )}
                    <span className="font-semibold text-primary-600">{formatCurrency(product.pairPrice)} / cặp</span>
                    <span className="block text-xs text-gray-500">Giá chính xác theo 2 áo đã chọn hiện ở giỏ. {first && second ? `Đủ hàng cho ${pairsLeft} cặp.` : ''}</span>
                  </p>
                  <button type="button" disabled={!first || !second || pairsLeft === 0} onClick={() => onAddPair(first, second, product)}
                    className="btn-primary px-4 py-2 text-sm inline-flex items-center gap-1.5 disabled:opacity-50">
                    <Plus className="w-4 h-4" /> Thêm cặp vào giỏ
                  </button>
                </div>
              </div>
            );
          })() : variant ? (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-gray-200 bg-gray-50 px-4 py-3">
              <div className="text-sm">
                <p className="font-semibold text-gray-900">{variant.size} · {variant.color} · <span className="font-mono">{variant.sku}</span></p>
                <p className="text-primary-600 font-semibold">
                  {variant.originalPrice != null && Number(variant.originalPrice) > Number(variant.price) && (
                    <span className="mr-1.5 font-normal text-gray-400 line-through">{formatCurrency(variant.originalPrice)}</span>
                  )}
                  {formatCurrency(variant.price)}
                </p>
                <p className={`text-xs ${variant.stock === 0 ? 'text-red-600 inline-flex items-center gap-1' : 'text-gray-500'}`}>
                  {variant.stock === 0 ? <><PackageX className="w-3.5 h-3.5" /> Hết hàng</> : `Còn ${variant.stock}`}
                  {inCart > 0 && ` · trong giỏ ${inCart}`}
                </p>
                {variant.reserved > 0 && <p className="text-[11px] text-amber-700">Đang giữ {variant.reserved} cho đơn online</p>}
              </div>
              <button type="button" disabled={variant.stock === 0} onClick={() => onAdd(variant, product)}
                className="btn-primary px-4 py-2 text-sm inline-flex items-center gap-1.5 disabled:opacity-50">
                <Plus className="w-4 h-4" /> Thêm vào giỏ
              </button>
            </div>
          ) : (
            <p className="text-sm text-gray-500">Chọn size và màu để xem mã SKU, giá và tồn kho.</p>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          <SearchBox value={search.keyword} autoFocus onChange={search.setKeyword} onSubmit={() => {}} onClear={() => search.setKeyword('')}
            pending={loading || search.keyword.trim() !== searchedKeyword}
            onCompositionStart={search.onCompositionStart} onCompositionEnd={search.onCompositionEnd}
            placeholder="Tìm theo tên, mã, SKU…" ariaLabel="Tìm sản phẩm" />
          {loading && !products.length ? <Loading text="Đang tải sản phẩm..." /> : products.length === 0 ? (
            <p className="text-center text-sm text-gray-500 py-10">
              {searchedKeyword ? `Không tìm thấy kết quả cho "${searchedKeyword}"` : 'Không tìm thấy sản phẩm.'}
            </p>
          ) : (
            <div className={`overflow-x-auto rounded-xl border border-gray-100 ${loading ? 'opacity-60' : ''}`}>
              <table className="w-full text-sm">
                <thead className="bg-gray-50 text-xs text-gray-500">
                  <tr>
                    <th className="px-3 py-2 text-left w-10">STT</th>
                    <th className="px-3 py-2 text-left w-16">Ảnh</th>
                    <th className="px-3 py-2 text-left">Mã</th>
                    <th className="px-3 py-2 text-left">Tên sản phẩm</th>
                    <th className="px-3 py-2 text-right">Giá</th>
                    <th className="px-3 py-2 text-right">Tồn</th>
                    <th className="px-3 py-2" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {shown.map((item, index) => (
                    <tr key={item.productId} className={item.totalStock === 0 ? 'opacity-60' : ''}>
                      <td className="px-3 py-2 text-gray-500">{page * PAGE_SIZE + index + 1}</td>
                      <td className="px-3 py-2"><ProductThumb url={item.thumbnailUrl} name={item.productName} className="w-11 h-11" /></td>
                      <td className="px-3 py-2 font-mono text-xs text-gray-600">SP{item.productId}</td>
                      <td className="px-3 py-2">
                        <p className="font-medium text-gray-900"><Highlight text={item.productName} keyword={searchedKeyword} /></p>
                        <p className="text-xs text-gray-500">{item.variants.length} biến thể</p>
                      </td>
                      <td className="px-3 py-2 text-right whitespace-nowrap text-primary-600 font-semibold">
                        {formatCurrency(item.minPrice)}{Number(item.maxPrice) !== Number(item.minPrice) ? ` – ${formatCurrency(item.maxPrice)}` : ''}
                      </td>
                      <td className={`px-3 py-2 text-right ${item.totalStock === 0 ? 'text-red-600' : 'text-gray-700'}`}>
                        {item.totalStock === 0 ? 'Hết hàng' : item.totalStock}
                      </td>
                      <td className="px-3 py-2 text-right">
                        <button type="button" onClick={() => choose(item)}
                          className="px-3 py-1.5 rounded-lg bg-primary-600 text-white text-xs font-semibold hover:bg-primary-700">Chọn</button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {pages > 1 && (
            <div className="flex items-center justify-end gap-2 text-sm">
              <button type="button" disabled={page === 0} onClick={() => setPage(page - 1)} aria-label="Trang trước"
                className="p-1.5 rounded-lg border border-gray-200 disabled:opacity-40"><ChevronLeft className="w-4 h-4" /></button>
              <span className="text-gray-600">Trang {page + 1} / {pages}</span>
              <button type="button" disabled={page >= pages - 1} onClick={() => setPage(page + 1)} aria-label="Trang sau"
                className="p-1.5 rounded-lg border border-gray-200 disabled:opacity-40"><ChevronRight className="w-4 h-4" /></button>
            </div>
          )}
        </div>
      )}
    </>
  );
  if (inline) return body;
  return (
    <Modal open={open} size="xl" title={product ? product.productName : 'Chọn sản phẩm'} onClose={onClose}
      footer={<button type="button" onClick={onClose} className="px-4 py-2 rounded-xl border border-gray-200 text-sm">Xong</button>}>
      {body}
    </Modal>
  );
};

export default PosProductPicker;
