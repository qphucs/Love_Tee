import { Link } from 'react-router-dom';
import { assetUrl } from '../../services/apiClient';
import { ImageOff, Paintbrush } from 'lucide-react';
import { motion } from 'framer-motion';
import formatCurrency from '../../utils/formatCurrency';
import colorSwatch from '../../utils/colorSwatch';
import useColorCatalog from '../../hooks/useColorCatalog';

/** Card for one item of GET /products (ProductSummaryResponse). Safe with missing fields. */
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
    <motion.div whileHover={{ y: -5 }} className="card group">
      <div className="relative aspect-[4/5] overflow-hidden bg-gray-100">
        <Link to={detailPath} className="block w-full h-full">
          {product.thumbnailUrl ? (
            <img
              src={assetUrl(product.thumbnailUrl)}
              alt={product.productName}
              loading="lazy"
              className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
            />
          ) : (
            <div className="w-full h-full flex items-center justify-center text-gray-300">
              <ImageOff className="w-10 h-10" />
            </div>
          )}
        </Link>

        {product.allowCustomization && (
          <span className="absolute top-3 left-3 bg-white/90 backdrop-blur text-primary-600 text-xs font-bold px-3 py-1.5 rounded-full shadow-sm">
            Custom được
          </span>
        )}
        {outOfStock && (
          <span className="absolute top-3 right-3 bg-gray-900/80 text-white text-xs font-semibold px-3 py-1.5 rounded-full">
            Hết hàng
          </span>
        )}
      </div>

      <div className="p-4">
        {product.categoryName && <p className="text-xs text-gray-400 mb-1">{product.categoryName}</p>}
        <Link to={detailPath}>
          <h3 className="font-medium text-gray-900 mb-2 group-hover:text-primary-600 transition-colors line-clamp-1">
            {product.productName}
          </h3>
        </Link>

        <div className="flex items-center gap-2 mb-3">
          <span className="font-bold text-primary-600">
            {formatCurrency(product.minPrice ?? product.priceBase)}
            {hasPriceRange && ` - ${formatCurrency(product.maxPrice)}`}
          </span>
        </div>

        <div className="flex items-center gap-1 min-h-4">
          {colors.slice(0, 5).map((color) => (
            <span
              key={color}
              title={color}
              className="w-4 h-4 rounded-full border border-gray-200"
              style={{ backgroundColor: colorSwatch(color) }}
            />
          ))}
          {sizes.length > 0 && <span className="text-xs text-gray-400 ml-1">{sizes.join(', ')}</span>}
        </div>

        {product.allowCustomization && (
          <Link
            to={`/custom/${product.productId}`}
            className="mt-3 inline-flex items-center gap-1.5 text-sm font-semibold text-primary-600 hover:text-primary-700"
          >
            <Paintbrush className="w-4 h-4" /> Custom mẫu này
          </Link>
        )}
      </div>
    </motion.div>
  );
};

export default ProductCard;
