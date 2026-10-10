import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useParams, Link, useNavigate, useLocation } from 'react-router-dom';
import { ShoppingCart, CheckCircle2, AlertCircle, ImageOff, Info, PackageX, Paintbrush } from 'lucide-react';
import { getProductById } from '../services/productApi';
import { assetUrl } from '../services/apiClient';
import cartApi from '../services/cartApi';
import useAuth from '../hooks/useAuth';
import useCart from '../hooks/useCart';
import Loading from '../components/shared/Loading';
import ErrorState from '../components/shared/ErrorState';
import EmptyState from '../components/shared/EmptyState';
import formatCurrency from '../utils/formatCurrency';
import colorSwatch from '../utils/colorSwatch';
import pendingCartAction from '../utils/pendingCartAction';
import { loginPathFor } from '../routes/routePaths';

const GENDER_LABELS = { male: 'Nam', female: 'Nữ', unisex: 'Unisex' };

const ProductDetail = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const { isAuthenticated, isCustomer, initializing } = useAuth();
  const { refreshCart } = useCart();

  const [product, setProduct] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);
  const [selectedImage, setSelectedImage] = useState(0);
  const [selectedColor, setSelectedColor] = useState('');
  const [selectedVariantId, setSelectedVariantId] = useState(null);
  const [quantity, setQuantity] = useState(1);
  const [adding, setAdding] = useState(false);
  const [feedback, setFeedback] = useState(null); // { type: 'success' | 'error', text }
  const pendingHandled = useRef(false);

  const loadProduct = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const data = await getProductById(id);
      setProduct(data);
      setSelectedImage(0);
      const firstAvailable = data.variants?.find((variant) => variant.stockQuantity > 0) || data.variants?.[0];
      setSelectedColor(firstAvailable?.color || '');
      setSelectedVariantId(firstAvailable?.variantId ?? null);
      setQuantity(1);
    } catch (err) {
      setLoadError(err);
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    pendingHandled.current = false;
    loadProduct();
  }, [loadProduct]);

  const variants = useMemo(() => product?.variants || [], [product]);
  const colors = useMemo(() => [...new Set(variants.map((variant) => variant.color))], [variants]);
  const variantsOfColor = variants.filter((variant) => variant.color === selectedColor);
  const selectedVariant = variants.find((variant) => variant.variantId === selectedVariantId) || null;
  const stock = selectedVariant?.stockQuantity ?? 0;

  const addToCart = useCallback(
    async ({ variantId, quantity: amount, buyNow }) => {
      setAdding(true);
      setFeedback(null);
      try {
        await cartApi.addToCart({ variantId, quantity: amount });
        await refreshCart();
        if (buyNow) {
          navigate('/checkout');
          return;
        }
        setFeedback({ type: 'success', text: 'Đã thêm sản phẩm vào giỏ hàng!' });
      } catch (err) {
        setFeedback({ type: 'error', text: err.message });
      } finally {
        setAdding(false);
      }
    },
    [navigate, refreshCart]
  );

  // Finish the "add to cart" a guest started before being sent to the login page.
  useEffect(() => {
    if (!product || initializing || !isCustomer || pendingHandled.current) return;
    pendingHandled.current = true;
    const pending = pendingCartAction.takeFor(product.productId);
    if (!pending) return;
    const variant = product.variants?.find((item) => item.variantId === pending.variantId);
    if (!variant) return;
    setSelectedColor(variant.color);
    setSelectedVariantId(variant.variantId);
    setQuantity(pending.quantity);
    addToCart({ variantId: variant.variantId, quantity: pending.quantity, buyNow: pending.buyNow });
  }, [product, initializing, isCustomer, addToCart]);

  const handleSelectColor = (color) => {
    setSelectedColor(color);
    const sameColor = variants.filter((variant) => variant.color === color);
    const next = sameColor.find((variant) => variant.stockQuantity > 0) || sameColor[0];
    setSelectedVariantId(next?.variantId ?? null);
    setQuantity(1);
    setFeedback(null);
  };

  const handleAddToCart = (buyNow) => {
    if (!selectedVariant) {
      setFeedback({ type: 'error', text: 'Vui lòng chọn màu và size.' });
      return;
    }
    if (!isAuthenticated) {
      pendingCartAction.save({
        productId: product.productId,
        variantId: selectedVariant.variantId,
        quantity,
        buyNow,
      });
      navigate(loginPathFor(location));
      return;
    }
    if (!isCustomer) {
      setFeedback({ type: 'error', text: 'Tài khoản quản trị không thể mua hàng. Vui lòng dùng tài khoản khách hàng.' });
      return;
    }
    addToCart({ variantId: selectedVariant.variantId, quantity, buyNow });
  };

  if (loading) return <Loading text="Đang tải sản phẩm..." />;

  if (loadError) {
    return (
      <div className="max-w-7xl mx-auto px-4 py-16">
        {loadError.status === 404 ? (
          <EmptyState
            icon={PackageX}
            title="Sản phẩm không tồn tại"
            description="Sản phẩm có thể đã ngừng bán hoặc đường dẫn không đúng."
            actionText="Xem sản phẩm khác"
            actionLink="/products"
          />
        ) : (
          <ErrorState title="Không tải được sản phẩm" message={loadError.message} onRetry={loadProduct} />
        )}
      </div>
    );
  }

  const images = product.images || [];
  const currentImage = images[selectedImage]?.imageUrl || product.thumbnailUrl;
  const price = selectedVariant?.price ?? product.minPrice ?? product.priceBase;
  const canBuy = Boolean(selectedVariant) && stock > 0;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      <nav className="text-sm text-gray-500 mb-8">
        <Link to="/" className="hover:text-primary-600">Trang chủ</Link>
        <span className="mx-2">/</span>
        <Link to="/products" className="hover:text-primary-600">Bộ sưu tập</Link>
        {product.category && (
          <>
            <span className="mx-2">/</span>
            <Link to={`/products?categoryId=${product.category.categoryId}`} className="hover:text-primary-600">
              {product.category.categoryName}
            </Link>
          </>
        )}
        <span className="mx-2">/</span>
        <span className="text-gray-900 font-medium">{product.productName}</span>
      </nav>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-12 mb-16">
        <div className="space-y-4">
          <div className="aspect-[4/5] bg-gray-100 rounded-3xl overflow-hidden">
            {currentImage ? (
              <img src={assetUrl(currentImage)} alt={product.productName} className="w-full h-full object-cover" />
            ) : (
              <div className="w-full h-full flex items-center justify-center text-gray-300">
                <ImageOff className="w-16 h-16" />
              </div>
            )}
          </div>
          {images.length > 1 && (
            <div className="grid grid-cols-4 gap-4">
              {images.map((image, index) => (
                <button
                  key={image.imageId}
                  type="button"
                  onClick={() => setSelectedImage(index)}
                  className={`aspect-square bg-gray-100 rounded-2xl overflow-hidden border-2 transition-colors ${index === selectedImage ? 'border-primary-400' : 'border-transparent hover:border-primary-200'}`}
                >
                  <img src={assetUrl(image.imageUrl)} alt={`${product.productName} ${index + 1}`} className="w-full h-full object-cover" />
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="flex flex-col">
          {product.allowCustomization && (
            <span className="inline-block px-3 py-1 bg-pinky-100 text-primary-600 text-xs font-bold rounded-full w-max mb-4">
              Hỗ trợ in/thêu theo yêu cầu
            </span>
          )}

          <h1 className="text-3xl font-bold text-gray-900 mb-3">{product.productName}</h1>

          <div className="flex items-center gap-3 mb-6 text-sm">
            {selectedVariant ? (
              stock > 0 ? (
                <span className="text-green-600 font-medium flex items-center gap-1">
                  <CheckCircle2 className="w-4 h-4" /> Còn {stock} sản phẩm
                </span>
              ) : (
                <span className="text-red-500 font-medium">Hết hàng</span>
              )
            ) : (
              <span className="text-gray-500">Sản phẩm chưa có phân loại để bán</span>
            )}
            {selectedVariant?.sku && <span className="text-gray-400">SKU: {selectedVariant.sku}</span>}
          </div>

          <div className="mb-8">
            <span className="text-3xl font-bold text-primary-600">{formatCurrency(price)}</span>
          </div>

          <div className="space-y-6 mb-8 flex-1">
            {colors.length > 0 && (
              <div>
                <h4 className="font-semibold text-gray-900 mb-3 text-sm">
                  Màu sắc: <span className="font-normal text-gray-600">{selectedColor}</span>
                </h4>
                <div className="flex flex-wrap gap-3">
                  {colors.map((color) => (
                    <button
                      key={color}
                      type="button"
                      title={color}
                      aria-label={`Màu ${color}`}
                      onClick={() => handleSelectColor(color)}
                      className={`w-10 h-10 rounded-full border-2 shadow-sm transition-all ${selectedColor === color ? 'border-primary-500 scale-110' : 'border-gray-200'}`}
                      style={{ backgroundColor: colorSwatch(color) }}
                    />
                  ))}
                </div>
              </div>
            )}

            {variantsOfColor.length > 0 && (
              <div>
                <h4 className="font-semibold text-gray-900 mb-3 text-sm">Size</h4>
                <div className="flex flex-wrap gap-2">
                  {variantsOfColor.map((variant) => {
                    const selected = variant.variantId === selectedVariantId;
                    const soldOut = variant.stockQuantity <= 0;
                    return (
                      <button
                        key={variant.variantId}
                        type="button"
                        onClick={() => {
                          setSelectedVariantId(variant.variantId);
                          setQuantity(1);
                          setFeedback(null);
                        }}
                        className={`min-w-14 h-12 px-3 rounded-xl border text-sm font-medium transition-colors ${selected
                          ? 'border-primary-500 bg-primary-50 text-primary-600'
                          : 'border-gray-200 text-gray-600 hover:border-primary-300'} ${soldOut ? 'opacity-50 line-through' : ''}`}
                      >
                        {variant.size}
                        {variant.gender && variant.gender !== 'unisex' && (
                          <span className="block text-[10px] font-normal">{GENDER_LABELS[variant.gender]}</span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <div>
              <h4 className="font-semibold text-gray-900 mb-3 text-sm">Số lượng</h4>
              <div className="flex items-center border border-gray-200 rounded-xl overflow-hidden bg-white w-max">
                <button
                  type="button"
                  onClick={() => setQuantity((value) => Math.max(1, value - 1))}
                  className="w-10 h-10 flex items-center justify-center text-gray-500 hover:bg-gray-50 hover:text-primary-600"
                  aria-label="Giảm số lượng"
                >
                  -
                </button>
                <span className="w-12 text-center font-medium text-gray-900">{quantity}</span>
                <button
                  type="button"
                  onClick={() => setQuantity((value) => Math.min(Math.max(stock, 1), value + 1))}
                  className="w-10 h-10 flex items-center justify-center text-gray-500 hover:bg-gray-50 hover:text-primary-600"
                  aria-label="Tăng số lượng"
                >
                  +
                </button>
              </div>
            </div>

            {product.allowCustomization && (
              <p className="flex items-start gap-2 text-sm text-gray-500 bg-lavender-50 rounded-xl p-3">
                <Info className="w-4 h-4 mt-0.5 shrink-0 text-primary-500" />
                Bạn có thể tự thiết kế in/thêu tên, ngày kỷ niệm hoặc ảnh lên mẫu áo này, xem trước demo rồi gửi shop duyệt.
              </p>
            )}
          </div>

          {feedback && (
            <div
              className={`mb-4 p-3 border text-sm font-medium rounded-xl flex items-center gap-2 ${feedback.type === 'success'
                ? 'bg-green-50 border-green-200 text-green-700'
                : 'bg-red-50 border-red-200 text-red-700'}`}
            >
              {feedback.type === 'success' ? <CheckCircle2 className="w-5 h-5 shrink-0" /> : <AlertCircle className="w-5 h-5 shrink-0" />}
              <span>{feedback.text}</span>
              {feedback.type === 'success' && (
                <Link to="/cart" className="ml-auto underline font-semibold text-green-800">Xem giỏ hàng</Link>
              )}
            </div>
          )}

          {!isAuthenticated && (
            <p className="text-xs text-gray-500 mb-3">Bạn cần đăng nhập để thêm vào giỏ hàng và đặt mua.</p>
          )}

          <div className="flex gap-4">
            <button
              type="button"
              onClick={() => handleAddToCart(false)}
              disabled={adding || !canBuy}
              className="flex-1 btn-primary py-4 flex items-center justify-center gap-2 text-lg disabled:opacity-60 disabled:cursor-not-allowed"
            >
              <ShoppingCart className="w-5 h-5" /> {adding ? 'Đang thêm...' : 'Thêm vào giỏ'}
            </button>
            <button
              type="button"
              onClick={() => handleAddToCart(true)}
              disabled={adding || !canBuy}
              className="flex-1 bg-gray-900 text-white font-medium py-4 px-6 rounded-xl hover:bg-gray-800 transition-all text-lg disabled:opacity-60 disabled:cursor-not-allowed"
            >
              Mua ngay
            </button>
          </div>

          {product.allowCustomization && (
            <Link
              to={`/custom/${product.productId}`}
              className="mt-4 w-full py-4 rounded-xl border-2 border-primary-200 text-primary-600 font-semibold flex items-center justify-center gap-2 hover:bg-primary-50 transition-colors"
            >
              <Paintbrush className="w-5 h-5" /> Custom mẫu này
            </Link>
          )}
        </div>
      </div>

      <div className="border-t border-gray-100 pt-12">
        <h2 className="text-lg font-semibold text-gray-900 mb-4">Chi tiết sản phẩm</h2>
        <p className="text-gray-600 whitespace-pre-line">
          {product.description || 'Sản phẩm chưa có mô tả chi tiết.'}
        </p>
      </div>
    </div>
  );
};

export default ProductDetail;
