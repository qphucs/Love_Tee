import { Link } from 'react-router-dom';
import { assetUrl } from '../../services/apiClient';
import { ImageOff } from 'lucide-react';
import formatCurrency from '../../utils/formatCurrency';
import colorSwatch from '../../utils/colorSwatch';
import useColorCatalog from '../../hooks/useColorCatalog';

/** "S, M, L, XL" → "S–XL"; one size stays as it is. */
const sizeRange = (sizes) => (sizes.length > 1 ? `${sizes[0]}–${sizes[sizes.length - 1]}` : sizes[0] || '');

/**
 * Card for one item of GET /products (ProductSummaryResponse), as in Shop-Home / Shop-Products: picture 4:3, category
 * and "Custom được", name, price, colour swatches and sizes. Safe with missing fields.
 */
const ProductCard = ({ product }) => {
  useColorCatalog(); // swatches use the colour codes of "Size & màu sắc"
  if (!product) return null;
  const colors = product.colors || [];
  const sizes = product.sizes || [];
  const outOfStock = Number(product.totalStock) <= 0;
  const hasPriceRange = product.minPrice != null && product.maxPrice != null
    && Number(product.minPrice) !== Number(product.maxPrice);
  const detailPath = `/products/${product.productId}`;

  return (
    <article className="round-ui group relative flex h-full flex-col overflow-hidden rounded-[18px] bg-white shadow-card">
      <Link to={detailPath} className="relative block aspect-[4/3] bg-warm-100" tabIndex={-1} aria-hidden="true">
        {product.thumbnailUrl ? (
          <img
            src={assetUrl(product.thumbnailUrl)}
            alt=""
            loading="lazy"
            className="h-full w-full object-cover"
          />
        ) : (
          <span className="flex h-full w-full items-center justify-center text-warm-300">
            <ImageOff className="h-10 w-10" />
          </span>
        )}
        {outOfStock && <span className="ds-tag-dark absolute right-3 top-3">Hết hàng</span>}
      </Link>

      <div className="flex flex-1 flex-col gap-1.5 px-4 pb-4 pt-3.5">
        <div className="flex items-center justify-between gap-2">
          <span className="ds-sub truncate">{product.categoryName || ''}</span>
          {product.allowCustomization && <span className="ds-tag-dark shrink-0">Custom được</span>}
        </div>
        <h3 className="text-[15px] font-semibold leading-snug text-ink line-clamp-1">
          <Link to={detailPath} className="hover:text-btn transition-colors">{product.productName}</Link>
        </h3>
        <div className="mt-auto flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
          <span className="text-base font-extrabold text-price tabular-nums">
            {formatCurrency(product.minPrice ?? product.priceBase)}
            {hasPriceRange && ` – ${formatCurrency(product.maxPrice)}`}
          </span>
          <span className="ds-sub flex shrink-0 items-center gap-1">
            {colors.slice(0, 4).map((color) => (
              <span key={color} title={color} className="ds-swatch" style={{ backgroundColor: colorSwatch(color) }} />
            ))}
            {sizes.length > 0 && <span className="ml-0.5">{sizeRange(sizes)}</span>}
          </span>
        </div>
      </div>
    </article>
  );
};

export default ProductCard;
