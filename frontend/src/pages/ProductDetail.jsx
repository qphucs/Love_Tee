import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useParams, Link, useNavigate, useLocation, useSearchParams } from 'react-router-dom';
import { ImageOff, PackageX } from 'lucide-react';
import PairShirtPicker from '../components/shared/PairShirtPicker';
import { discountBadge, discountText, pairPriceOf, windowText } from '../utils/priceDisplay';
import { getProductById } from '../services/productApi';
import { assetUrl } from '../services/apiClient';
import cartApi from '../services/cartApi';
import useAuth from '../hooks/useAuth';
import useCart from '../hooks/useCart';
import useToast from '../hooks/useToast';
import Loading from '../components/shared/Loading';
import ErrorState from '../components/shared/ErrorState';
import EmptyState from '../components/shared/EmptyState';
import formatCurrency from '../utils/formatCurrency';
import colorSwatch from '../utils/colorSwatch';
import useColorCatalog from '../hooks/useColorCatalog';
import pendingCartAction from '../utils/pendingCartAction';
import { GENDER_LABELS } from '../utils/genderLabels';
import { loginPathFor } from '../routes/routePaths';
import ProductReviews from '../components/reviews/ProductReviews';

// Titles of the size groups when a product has several genders
const GROUP_TITLES = { male: 'Áo nam', female: 'Áo nữ', unisex: 'Unisex' };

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
  const toast = useToast();
  const [adding, setAdding] = useState(false);
  const pendingHandled = useRef(false);
  // "Mua đơn" (one shirt at the single price) or "Mua cặp" (two shirts at the pair price); ?mode=pair opens the pair
  const [searchParams] = useSearchParams();
  const [buyMode, setBuyMode] = useState(searchParams.get('mode') === 'pair' ? 'pair' : 'single');
  const [pairShirts, setPairShirts] = useState([{ color: '', variantId: null }, { color: '', variantId: null }]);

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
      const firstShirt = { color: firstAvailable?.color || '', variantId: firstAvailable?.variantId ?? null };
      setPairShirts([firstShirt, firstShirt]);
      if (!data.pricing?.allowPair) setBuyMode('single');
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

  // "Mua ngay": the cart page opens with only the line(s) just added ticked, the other lines stay in the cart un-ticked
  const openCartWithOnly = useCallback(async (cartItemIds) => {
    const cart = await cartApi.getCart();
    const others = (cart?.items || []).map((item) => item.cartItemId).filter((id) => !cartItemIds.includes(id));
    setItemsSelected(others, false);
    setItemsSelected(cartItemIds, true);
    navigate('/cart');
  }, [navigate, setItemsSelected]);

  const addToCart = useCallback(
    async ({ variantId, secondVariantId, quantity: amount, buyNow }) => {
      setAdding(true);
      try {
        // a pair answers its two lines, a single shirt its line
        const added = secondVariantId
          ? await cartApi.addPair({ firstVariantId: variantId, secondVariantId, quantity: amount })
          : await cartApi.addToCart({ variantId, quantity: amount });
        const lineIds = (Array.isArray(added) ? added : [added]).map((line) => line.cartItemId);
        await refreshCart();
        if (buyNow) {
          await openCartWithOnly(lineIds);
          return;
        }
        toast.success(secondVariantId ? `Đã thêm ${amount} cặp áo vào giỏ hàng` : `Đã thêm ${amount} sản phẩm vào giỏ hàng`);
      } catch {
        // apiClient showed the reason (out of stock, discontinued...)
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
    const second = pending.secondVariantId ? product.variants?.find((item) => item.variantId === pending.secondVariantId) : null;
    if (pending.secondVariantId && !second) return;
    setSelectedImage(0);
    setQuantity(pending.quantity);
    if (second) {
      setBuyMode('pair');
      setPairShirts([{ color: variant.color, variantId: variant.variantId }, { color: second.color, variantId: second.variantId }]);
    } else {
      setSelectedColor(variant.color);
      setSelectedVariantId(variant.variantId);
    }
    addToCart({ variantId: variant.variantId, secondVariantId: second?.variantId, quantity: pending.quantity, buyNow: pending.buyNow });
  }, [product, initializing, canShop, addToCart]);

  const handleSelectColor = (color) => {
    setSelectedColor(color);
    setSelectedImage(0);
    const sameColor = variants.filter((variant) => variant.color === color);
    const next = sameColor.find((variant) => variant.stockQuantity > 0) || sameColor[0];
    setSelectedVariantId(next?.variantId ?? null);
    setQuantity(1);
  };

  const handleAddToCart = (buyNow) => {
    const pairMode = buyMode === 'pair';
    const firstId = pairMode ? pairShirts[0].variantId : selectedVariant?.variantId;
    const secondId = pairMode ? pairShirts[1].variantId : null;
    if (!firstId || (pairMode && !secondId)) {
      toast.warning(pairMode ? 'Vui lòng chọn màu và size cho cả 2 áo.' : 'Vui lòng chọn màu và size.');
      return;
    }
    if (!isAuthenticated) {
      pendingCartAction.save({ productId: product.productId, variantId: firstId, secondVariantId: secondId, quantity, buyNow });
      navigate(loginPathFor(location));
      return;
    }
    if (!canShop) {
      toast.warning('Tài khoản nhân viên không mua hàng được. Vui lòng dùng tài khoản khách hàng.');
      return;
    }
    addToCart({ variantId: firstId, secondVariantId: secondId, quantity, buyNow });
  };

  const switchMode = (mode) => {
    setBuyMode(mode);
    setQuantity(1);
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
  const currentImage = images[selectedImage]?.imageUrl || product.thumbnailUrl;
  const pricing = product.pricing || {};
  const canPair = Boolean(pricing.allowPair) && variants.length > 0;
  const pairMode = canPair && buyMode === 'pair';
  const pairVariants = pairShirts.map((shirt) => variants.find((variant) => variant.variantId === shirt.variantId) || null);
  const pairPrice = pairMode ? pairPriceOf(product, pairVariants[0], pairVariants[1]) : null;
  // shown price: one shirt (sale applied) or one pair; original struck through when lower
  const price = pairMode
    ? pairPrice?.price ?? pricing.pairPrice
    : selectedVariant?.price ?? product.minPrice ?? product.priceBase;
  const originalPrice = pairMode
    ? pairPrice?.original ?? pricing.pairOriginalPrice
    : selectedVariant?.originalPrice ?? (pricing.saleActive ? pricing.originalMinPrice : null);
  const saleEnds = pairMode ? (pricing.pairSaleActive && pricing.pairSaleEndsAt) : (pricing.saleActive && pricing.saleEndsAt);
  // how many pairs can be bought: the same variant twice needs 2 per pair
  const pairStock = pairMode && pairVariants[0] && pairVariants[1]
    ? (pairVariants[0].variantId === pairVariants[1].variantId
      ? Math.floor(pairVariants[0].stockQuantity / 2)
      : Math.min(pairVariants[0].stockQuantity, pairVariants[1].stockQuantity))
    : 0;
  const canBuy = pairMode ? pairStock > 0 : Boolean(selectedVariant) && stock > 0;

  // sizes of the colour, in rows by gender (Nam / Nữ) as in Shop-Detail; unisex sizes have no row title
  const genderRows = ['male', 'female', 'unisex', '']
    .map((gender) => ({ gender, items: variantsOfColor.filter((variant) => (variant.gender || '') === gender) }))
    .filter((row) => row.items.length > 0);
  // one gender only (or unisex): one group, no title
  const showGenderTitles = genderRows.length > 1;
  const maxQuantity = Math.max(pairMode ? pairStock : stock, 1);
  const stockText = pairMode
    ? (pairStock > 0 ? `Còn đủ hàng cho ${pairStock} cặp` : 'Cặp này đã hết hàng, hãy chọn màu / size khác')
    : !selectedVariant ? 'Sản phẩm chưa có phân loại để bán' : stock > 0 ? `Còn ${stock} sản phẩm` : 'Hết hàng';

  return (
    <div className="round-ui w-full text-ink">
      <nav aria-label="Đường dẫn" className="px-4 pb-4 pt-5 text-[13px] text-warm-500 sm:px-6 lg:px-10">
        <Link to="/" className="hover:text-ink">Trang chủ</Link>
        <span className="mx-1.5">/</span>
        <Link to="/products" className="hover:text-ink">Bộ sưu tập</Link>
        {product.category && (
          <>
            <span className="mx-1.5">/</span>
            <Link to={`/products?categoryId=${product.category.categoryId}`} className="hover:text-ink">{product.category.categoryName}</Link>
          </>
        )}
        <span className="mx-1.5">/</span>
        <span className="text-ink">{product.productName}</span>
      </nav>

      <div className="grid items-start gap-7 px-4 pb-12 sm:px-6 lg:grid-cols-[1.1fr_1fr] lg:px-10">
        <div className="ds-card flex flex-col gap-3.5 p-4">
          <div className="aspect-[4/3] overflow-hidden rounded-[14px] bg-warm-100">
            {currentImage ? (
              <img src={assetUrl(currentImage)} alt={product.productName} className="h-full w-full object-cover" />
            ) : (
              <div className="flex h-full w-full items-center justify-center text-warm-300"><ImageOff className="h-16 w-16" /></div>
            )}
          </div>
          {images.length > 1 && (
            <div className="flex flex-wrap gap-2.5">
              {images.map((image, index) => (
                <button key={image.imageId} type="button" onClick={() => setSelectedImage(index)}
                  aria-label={`Ảnh ${index + 1}`} aria-pressed={index === selectedImage}
                  className={`h-[76px] w-[76px] overflow-hidden rounded-[14px] bg-warm-100 ${index === selectedImage ? 'ring-2 ring-btn' : ''}`}>
                  <img src={assetUrl(image.imageUrl)} alt="" className="h-full w-full object-cover" />
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="flex flex-col gap-[22px]">
          <div className="ds-card flex flex-col gap-3.5 p-[26px]">
            {product.allowCustomization && (
              <div className="flex flex-wrap gap-2"><span className="ds-tag px-2.5 py-1">Hỗ trợ in / thêu theo yêu cầu</span></div>
            )}
            <h1 className="text-[26px] sm:text-[30px] font-extrabold leading-[1.15] tracking-[-0.02em]">{product.productName}</h1>
            <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1">
              <span className="text-[30px] font-extrabold text-price tabular-nums">
                {formatCurrency(price)}{pairMode && <span className="text-base font-bold"> / cặp</span>}
              </span>
              {discountBadge(originalPrice, price) && (
                <>
                  <span className="text-lg text-warm-400 line-through tabular-nums">{formatCurrency(originalPrice)}</span>
                  <span className="rounded-full bg-price px-2.5 py-0.5 text-xs font-bold text-white">{discountBadge(originalPrice, price)}</span>
                </>
              )}
              <span className={`ds-sub ${!canBuy ? 'font-semibold text-btn' : ''}`}>
                {!pairMode && selectedVariant?.sku ? `SKU: ${selectedVariant.sku} · ` : ''}{stockText}
              </span>
            </div>
            {discountText(originalPrice, price) && (
              <p className="text-sm font-medium text-emerald-700">
                {pairMode ? `Mua cặp tiết kiệm hơn 2 áo lẻ · ${discountText(originalPrice, price)}` : discountText(originalPrice, price)}
                {saleEnds && <span className="font-normal text-warm-500"> · {windowText(null, saleEnds).replace('Đến', 'đến')}</span>}
              </p>
            )}
            <p className="whitespace-pre-line text-sm leading-relaxed text-warm-500">
              {product.description || 'Sản phẩm chưa có mô tả chi tiết.'}
            </p>
          </div>

          <div className="ds-card flex flex-col gap-[22px] p-[26px]">
            {canPair && (
              <div role="radiogroup" aria-label="Cách mua" className="grid grid-cols-2 gap-2.5">
                {[
                  { key: 'single', title: 'Mua đơn', text: `1 áo · ${formatCurrency(selectedVariant?.price ?? product.minPrice)}` },
                  { key: 'pair', title: 'Mua cặp', text: `2 áo · ${formatCurrency(pricing.pairPrice)}` },
                ].map((option) => (
                  <button key={option.key} type="button" role="radio" aria-checked={buyMode === option.key} onClick={() => switchMode(option.key)}
                    className={`rounded-[14px] border p-3 text-left transition-colors ${buyMode === option.key ? 'border-btn bg-primary-50' : 'border-warm-200 hover:border-warm-300'}`}>
                    <span className="block text-sm font-bold text-ink">{option.title}</span>
                    <span className="block text-xs text-warm-500">{option.text}</span>
                  </button>
                ))}
              </div>
            )}

            {pairMode && (
              <div className="grid gap-3 sm:grid-cols-2">
                {['Áo 1', 'Áo 2'].map((title, index) => (
                  <PairShirtPicker key={title} title={title} variants={variants} color={pairShirts[index].color}
                    variantId={pairShirts[index].variantId}
                    onChange={(shirt) => { setPairShirts((current) => current.map((item, at) => (at === index ? shirt : item))); setQuantity(1); }} />
                ))}
              </div>
            )}

            {!pairMode && colors.length > 0 && (
              <div>
                <h2 className="ds-label mb-2.5">Màu sắc · {selectedColor}</h2>
                <div className="flex flex-wrap gap-3">
                  {colors.map((color) => (
                    <button key={color} type="button" title={color} aria-label={`Màu ${color}`} aria-pressed={selectedColor === color}
                      onClick={() => handleSelectColor(color)}
                      className={`h-[30px] w-[30px] rounded-[10px] shadow-[inset_0_0_0_1px_rgba(17,17,17,.18)] ${selectedColor === color ? 'ring-2 ring-btn ring-offset-2' : ''}`}
                      style={{ backgroundColor: colorSwatch(color) }} />
                  ))}
                </div>
              </div>
            )}

            {!pairMode && genderRows.length > 0 && (
              <div>
                <h2 className="ds-label mb-2.5">Kích cỡ</h2>
                <div className="flex flex-col gap-2">
                  {genderRows.map((row, index) => (
                    <div key={row.gender || 'any'} className="flex flex-col gap-2">
                      {showGenderTitles && (
                        <p className={`text-[13px] font-semibold text-warm-700 ${index ? 'mt-2' : ''}`}>{GROUP_TITLES[row.gender] || 'Khác'}</p>
                      )}
                      <div className="flex flex-wrap gap-2">
                        {row.items.map((variant) => {
                          const selected = variant.variantId === selectedVariantId;
                          const soldOut = variant.stockQuantity <= 0;
                          return (
                            <button key={variant.variantId} type="button" aria-pressed={selected}
                              aria-label={`Size ${variant.size}${variant.gender && variant.gender !== 'unisex' ? ` ${GENDER_LABELS[variant.gender]}` : ''}${soldOut ? ', hết hàng' : ''}`}
                              onClick={() => { setSelectedVariantId(variant.variantId); setQuantity(1); }}
                              className={`h-11 min-w-14 rounded-[12px] px-3 text-sm font-semibold transition-colors ${selected
                                ? 'bg-ink text-white' : 'bg-fill text-warm-700 hover:bg-warm-100'} ${soldOut ? 'opacity-40 line-through' : ''}`}>
                              {variant.size}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="flex items-center justify-between">
              <h2 className="ds-label">{pairMode ? 'Số cặp (1 cặp = 2 áo)' : 'Số lượng'}</h2>
              <div className="flex items-center gap-3 rounded-[14px] bg-fill p-1">
                <button type="button" onClick={() => setQuantity((value) => Math.max(1, value - 1))} disabled={quantity <= 1}
                  aria-label="Giảm số lượng" className="h-10 min-w-10 rounded-[12px] bg-white text-sm font-semibold disabled:opacity-40">−</button>
                <span className="min-w-6 text-center font-bold tabular-nums" aria-live="polite">{quantity}</span>
                <button type="button" onClick={() => setQuantity((value) => Math.min(maxQuantity, value + 1))} disabled={quantity >= maxQuantity}
                  aria-label="Tăng số lượng" className="h-10 min-w-10 rounded-[12px] bg-white text-sm font-semibold disabled:opacity-40">+</button>
              </div>
            </div>
          </div>

          <div className="flex gap-2.5">
            <button type="button" onClick={() => handleAddToCart(false)} disabled={adding || !canBuy}
              className="ds-btn ds-btn-lg ds-btn-p flex-1">
              {adding ? 'Đang thêm...' : 'Thêm vào giỏ'}
            </button>
            <button type="button" onClick={() => handleAddToCart(true)} disabled={adding || !canBuy}
              className="ds-btn ds-btn-lg ds-btn-k flex-1">
              Mua ngay
            </button>
          </div>
          {product.allowCustomization && (
            <Link to={`/custom/${product.productId}`} className="ds-btn ds-btn-lg ds-btn-s w-full">Custom mẫu này</Link>
          )}
          {!isAuthenticated && <p className="text-[13px] text-warm-500">Bạn cần đăng nhập để thêm vào giỏ hàng và đặt mua.</p>}
        </div>
      </div>
      <ProductReviews productId={product.productId} />
    </div>
  );
};

export default ProductDetail;
