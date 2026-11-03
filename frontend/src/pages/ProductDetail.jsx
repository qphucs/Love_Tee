import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useParams, Link, useNavigate, useLocation } from 'react-router-dom';
import { ShoppingCart, CheckCircle2, ImageOff, Info, PackageX, Paintbrush } from 'lucide-react';
import { getProductById } from '../services/productApi';
import { assetUrl } from '../services/apiClient';
import cartApi from '../services/cartApi';
import useAuth from '../hooks/useAuth';
import useCart from '../hooks/useCart';
import useToast from '../hooks/useToast';
import { QuantityStepper } from '../components/ui/NumberInput';
import PairShirtPicker from '../components/shared/PairShirtPicker';
import Loading from '../components/shared/Loading';
import ErrorState from '../components/shared/ErrorState';
import EmptyState from '../components/shared/EmptyState';
import formatCurrency from '../utils/formatCurrency';
import colorSwatch from '../utils/colorSwatch';
import useColorCatalog from '../hooks/useColorCatalog';
import pendingCartAction from '../utils/pendingCartAction';
import { loginPathFor } from '../routes/routePaths';

const GENDER_LABELS = { male: 'Nam', female: 'Nữ', unisex: 'Unisex' };

const ProductDetail = () => {
  useColorCatalog(); // swatches use the colour codes of "Size & màu sắc"
  const { id } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const { isAuthenticated, canShop, initializing } = useAuth();
  const { refreshCart, setItemsSelected } = useCart();

  const [product, setProduct] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);
  const [selectedImage, setSelectedImage] = useState(0);
  const [selectedColor, setSelectedColor] = useState('');
  const [selectedVariantId, setSelectedVariantId] = useState(null);
  const [quantity, setQuantity] = useState(1);
  const [buyMode, setBuyMode] = useState('single'); // single | pair
  const [pairShirts, setPairShirts] = useState([{ color: '', variantId: null }, { color: '', variantId: null }]);
  const toast = useToast();
  const [adding, setAdding] = useState(false);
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
      const shirt = { color: firstAvailable?.color || '', variantId: firstAvailable?.variantId ?? null };
      setPairShirts([shirt, shirt]);
      setBuyMode('single');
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

  // "Mua ngay": the cart page opens with only the line(s) just added ticked, the other lines stay in the cart un-ticked
  const openCartWithOnly = useCallback(async (cartItemIds) => {
    const cart = await cartApi.getCart();
    const others = (cart?.items || []).map((item) => item.cartItemId).filter((id) => !cartItemIds.includes(id));
    setItemsSelected(others, false);
    setItemsSelected(cartItemIds, true);
    navigate('/cart');
  }, [navigate, setItemsSelected]);

  const addToCart = useCallback(
    async ({ variantId, quantity: amount, buyNow }) => {
      setAdding(true);
      try {
        const line = await cartApi.addToCart({ variantId, quantity: amount });
        await refreshCart();
        if (buyNow) {
          await openCartWithOnly([line.cartItemId]);
          return;
        }
        toast.success(`Đã thêm ${amount} sản phẩm vào giỏ hàng`);
      } catch {
        // apiClient showed the reason (out of stock, discontinued...)
      } finally {
        setAdding(false);
      }
    },
    [openCartWithOnly, refreshCart, toast]
  );

  const addPairToCart = useCallback(
    async ({ firstVariantId, secondVariantId, buyNow }) => {
      setAdding(true);
      try {
        const lines = await cartApi.addPair({ firstVariantId, secondVariantId, quantity: 1 });
        await refreshCart();
        if (buyNow) {
          await openCartWithOnly(lines.map((line) => line.cartItemId));
          return;
        }
        toast.success('Đã thêm cặp áo vào giỏ hàng');
      } catch {
        // apiClient showed the reason (out of stock, no longer sold as a pair...)
      } finally {
        setAdding(false);
      }
    },
    [openCartWithOnly, refreshCart, toast]
  );

  // Finish the "add to cart" a guest started before being sent to the login page.
  useEffect(() => {
    if (!product || initializing || !canShop || pendingHandled.current) return;
    pendingHandled.current = true;
    const pending = pendingCartAction.takeFor(product.productId);
    if (!pending) return;
    const variant = product.variants?.find((item) => item.variantId === pending.variantId);
    if (!variant) return;
    if (pending.secondVariantId) {
      const second = product.variants?.find((item) => item.variantId === pending.secondVariantId);
      if (!second) return;
      setBuyMode('pair');
      setPairShirts([{ color: variant.color, variantId: variant.variantId }, { color: second.color, variantId: second.variantId }]);
      addPairToCart({ firstVariantId: variant.variantId, secondVariantId: second.variantId, buyNow: pending.buyNow });
      return;
    }
    setSelectedColor(variant.color);
    setSelectedImage(0);
    setSelectedVariantId(variant.variantId);
    setQuantity(pending.quantity);
    addToCart({ variantId: variant.variantId, quantity: pending.quantity, buyNow: pending.buyNow });
  }, [product, initializing, canShop, addToCart, addPairToCart]);

  const handleSelectColor = (color) => {
    setSelectedColor(color);
    setSelectedImage(0);
    const sameColor = variants.filter((variant) => variant.color === color);
    const next = sameColor.find((variant) => variant.stockQuantity > 0) || sameColor[0];
    setSelectedVariantId(next?.variantId ?? null);
    setQuantity(1);
  };

  const handleAddPair = (buyNow) => {
    const [first, second] = pairShirts;
    if (!first.variantId || !second.variantId) {
      toast.warning('Vui lòng chọn màu và size cho cả hai áo.');
      return;
    }
    if (!isAuthenticated) {
      pendingCartAction.save({ productId: product.productId, variantId: first.variantId, secondVariantId: second.variantId, quantity: 1, buyNow });
      navigate(loginPathFor(location));
      return;
    }
    if (!canShop) {
      toast.warning('Tài khoản nhân viên không mua hàng được. Vui lòng dùng tài khoản khách hàng.');
      return;
    }
    addPairToCart({ firstVariantId: first.variantId, secondVariantId: second.variantId, buyNow });
  };

  const handleAddToCart = (buyNow) => {
    if (buyMode === 'pair') {
      handleAddPair(buyNow);
      return;
    }
    if (!selectedVariant) {
      toast.warning('Vui lòng chọn màu và size.');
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
    if (!canShop) {
      toast.warning('Tài khoản nhân viên không mua hàng được. Vui lòng dùng tài khoản khách hàng.');
      return;
    }
    addToCart({ variantId: selectedVariant.variantId, quantity, buyNow });
  };

  if (loading) return <Loading text="Đang tải sản phẩm..." />;

  if (loadError) {
    return (
      <div className="w-full px-4 sm:px-6 lg:px-10 py-16">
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

  // the gallery of the chosen colour; a colour without images shows the main images
  const colorGroup = (product.colorImages || []).find((group) => group.color.toLowerCase() === selectedColor.toLowerCase());
  const images = colorGroup?.images.length ? colorGroup.images : product.images || [];
  /** First image of a colour, for the two shirts of a pair. */
  const imageOfColor = (color) => (product.colorImages || []).find((group) => group.color.toLowerCase() === color.toLowerCase())?.images[0]?.imageUrl
    || product.images?.[0]?.imageUrl || product.thumbnailUrl;
  const canPair = Boolean(product.allowPair) && variants.length > 0;
  const isPair = canPair && buyMode === 'pair';
  const pairVariants = pairShirts.map((shirt) => variants.find((variant) => variant.variantId === shirt.variantId) || null);
  const sameShirtTwice = pairVariants[0] && pairVariants[0] === pairVariants[1];
  const pairShort = pairVariants.some((variant) => !variant || variant.stockQuantity <= 0) || (sameShirtTwice && pairVariants[0].stockQuantity < 2);
  const singlesPrice = 2 * Number(product.priceBase);
  const pairSaving = singlesPrice - Number(product.effectivePairPrice);
  const currentImage = images[selectedImage]?.imageUrl || product.thumbnailUrl;
  const price = selectedVariant?.price ?? product.minPrice ?? product.priceBase;
  const canBuy = Boolean(selectedVariant) && stock > 0;

  return (
    <div className="w-full px-4 sm:px-6 lg:px-10 py-8">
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

      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] xl:grid-cols-[minmax(0,5fr)_minmax(0,4fr)] gap-8 lg:gap-12 mb-16">
        <div className="space-y-4">
          <div className="aspect-[4/5] lg:aspect-square xl:aspect-[5/4] 2xl:aspect-[4/3] bg-gray-100 rounded-3xl overflow-hidden">
            {isPair ? (
              <div className="grid grid-cols-2 gap-1 h-full">
                {pairShirts.map((shirt, index) => (imageOfColor(shirt.color) ? (
                  <img key={index} src={assetUrl(imageOfColor(shirt.color))} alt={`${product.productName} áo ${index + 1} màu ${shirt.color}`} className="w-full h-full object-cover" />
                ) : (
                  <div key={index} className="flex items-center justify-center text-gray-300"><ImageOff className="w-12 h-12" /></div>
                )))}
              </div>
            ) : currentImage ? (
              <img src={assetUrl(currentImage)} alt={product.productName} className="w-full h-full object-cover" />
            ) : (
              <div className="w-full h-full flex items-center justify-center text-gray-300">
                <ImageOff className="w-16 h-16" />
              </div>
            )}
          </div>
          {isPair && <p className="text-sm text-gray-500">Ảnh màu {pairShirts[0].color} + {pairShirts[1].color}</p>}
          {!isPair && images.length > 1 && (
            <div className="grid grid-cols-4 md:grid-cols-5 xl:grid-cols-6 gap-3 sm:gap-4">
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

          {canPair && (
            <div role="radiogroup" aria-label="Cách mua" className="grid grid-cols-2 gap-2.5 mb-6">
              {[
                ['single', 'Mua lẻ', `1 áo · ${formatCurrency(selectedVariant?.price ?? product.priceBase)}`],
                ['pair', 'Mua cặp', `2 áo · ${formatCurrency(product.effectivePairPrice)}${pairSaving > 0 ? ` · tiết kiệm ${formatCurrency(pairSaving)}` : ''}`],
              ].map(([mode, title, detail]) => (
                <button key={mode} type="button" role="radio" aria-checked={buyMode === mode} onClick={() => setBuyMode(mode)}
                  className={`flex flex-col gap-1 text-left px-4 py-3.5 rounded-xl border transition-colors ${buyMode === mode ? 'border-2 border-primary-600 bg-primary-50 text-primary-700' : 'border-gray-200 bg-white text-gray-800 hover:border-primary-300'}`}>
                  <span className="font-semibold">{title}</span>
                  <span className="text-[13px]">{detail}</span>
                </button>
              ))}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-3 mb-6 text-sm">
            {isPair ? (
              <span className={pairShort ? 'text-red-500 font-medium' : 'text-green-600 font-medium flex items-center gap-1'}>
                {!pairShort && <CheckCircle2 className="w-4 h-4" />}
                {sameShirtTwice && pairVariants[0].stockQuantity < 2
                  ? `${pairVariants[0].size}/${pairVariants[0].color} chỉ còn ${pairVariants[0].stockQuantity} cái, chưa đủ cho 2 áo`
                  : pairVariants.map((variant) => (variant ? `${variant.size}/${variant.color} còn ${variant.stockQuantity}` : 'chưa chọn')).join(' · ')}
              </span>
            ) : selectedVariant ? (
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
            {!isPair && selectedVariant?.sku && <span className="text-gray-400">SKU: {selectedVariant.sku}</span>}
          </div>

          <div className="mb-8 flex items-baseline gap-3">
            <span className="text-3xl font-bold text-primary-600">{formatCurrency(isPair ? product.effectivePairPrice : price)}</span>
            {isPair && pairSaving > 0 && <span className="text-base text-gray-500 line-through">{formatCurrency(singlesPrice)}</span>}
          </div>

          {isPair && (
            <div className="mb-8 flex-1">
              <div className="grid gap-3 [grid-template-columns:repeat(auto-fit,minmax(200px,1fr))]">
                {pairShirts.map((shirt, index) => (
                  <PairShirtPicker key={index} title={`Áo ${index + 1}`} variants={variants} color={shirt.color} variantId={shirt.variantId}
                    onChange={(next) => setPairShirts((current) => current.map((item, position) => (position === index ? next : item)))} />
                ))}
              </div>
              <p className="mt-2 text-xs text-gray-500">Mỗi áo chọn size và màu riêng. Cặp vào giỏ thành một nhóm, đặt hàng thì trừ kho cả hai áo.</p>
            </div>
          )}

          <div className={isPair ? 'hidden' : 'space-y-6 mb-8 flex-1'}>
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
              <QuantityStepper value={quantity} min={1} max={Math.max(stock, 1)} delay={0} onCommit={setQuantity} />
            </div>

            {product.allowCustomization && (
              <p className="flex items-start gap-2 text-sm text-gray-500 bg-lavender-50 rounded-xl p-3">
                <Info className="w-4 h-4 mt-0.5 shrink-0 text-primary-500" />
                Bạn có thể tự thiết kế in/thêu tên, ngày kỷ niệm hoặc ảnh lên mẫu áo này, xem trước demo rồi gửi shop duyệt.
              </p>
            )}
          </div>


          {!isAuthenticated && (
            <p className="text-xs text-gray-500 mb-3">Bạn cần đăng nhập để thêm vào giỏ hàng và đặt mua.</p>
          )}

          <div className="flex gap-4">
            <button
              type="button"
              onClick={() => handleAddToCart(false)}
              disabled={adding || (isPair ? pairShort : !canBuy)}
              className="flex-1 btn-primary py-4 flex items-center justify-center gap-2 text-lg disabled:opacity-60 disabled:cursor-not-allowed"
            >
              <ShoppingCart className="w-5 h-5" /> {adding ? 'Đang thêm...' : isPair ? 'Thêm cặp vào giỏ' : 'Thêm vào giỏ'}
            </button>
            <button
              type="button"
              onClick={() => handleAddToCart(true)}
              disabled={adding || (isPair ? pairShort : !canBuy)}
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
        <p className="text-gray-600 whitespace-pre-line max-w-4xl">
          {product.description || 'Sản phẩm chưa có mô tả chi tiết.'}
        </p>
      </div>
    </div>
  );
};

export default ProductDetail;
