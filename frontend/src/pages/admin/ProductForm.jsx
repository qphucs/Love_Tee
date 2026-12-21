import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ArrowLeft, Trash2, Loader2, ImagePlus, RotateCcw, PackagePlus, Eye, Plus } from 'lucide-react';
import { adminCategoryApi, adminProductApi, adminUploadApi } from '../../services/adminApi';
import { assetUrl } from '../../services/apiClient';
import Loading from '../../components/shared/Loading';
import ErrorState from '../../components/shared/ErrorState';
import StatusBadge from '../../components/admin/StatusBadge';
import { MoneyInput } from '../../components/ui/NumberInput';
import useAttributeOptions from '../../hooks/useAttributeOptions';
import useProductStatusChange from '../../hooks/useProductStatusChange';
import useToast from '../../hooks/useToast';
import useConfirm from '../../hooks/useConfirm';
import { saveConfirmingLoss } from '../../utils/belowCost';
import useUnsavedChanges, { isDirty } from '../../hooks/useUnsavedChanges';
import { CHECK_FIELDS_MESSAGE } from '../../services/apiClient';
import { slugify } from '../../utils/searchText';
import ProductVariantsSection from './product/ProductVariantsSection';
import { VariantPickerModal } from './product/VariantPicker';
import { MainImagesPanel, MainImagesWindow } from './product/ProductImagesSection';
import { ColorThumb } from './product/ColorImages';
import colorSwatch from '../../utils/colorSwatch';
import ProductImportModal from './product/ProductImportModal';
import ProductPricingFields from './product/ProductPricingFields';
import { toInputDateTime } from '../../utils/priceDisplay';
import { ProductSalesSection, ProductStockHistorySection } from './product/ProductHistorySections';
import { toCategoryTree, categoryOptionLabel } from '../../utils/categoryTree';
import formatCurrency from '../../utils/formatCurrency';
import { DEFAULT_GENDER, inputClass, marginOf, toNumberOrNull } from './product/productFormOptions';
import { importCostError } from '../../utils/productImport';

// priceBase is a number (null while empty)
const EMPTY_INFO = {
  categoryId: '', productName: '', slug: '', description: '', priceBase: null, allowCustomization: false,
  // pair sale (see ProductPricingFields; the single sale is a "Chương trình giảm giá"); dates are datetime-local values
  allowPair: false, pairPrice: null, pairWindow: false, pairStartsAt: '', pairEndsAt: '',
};

/** Pricing part of the form from the API (product.pricing). */
const pricingInfo = (pricing) => ({
  allowPair: Boolean(pricing?.allowPair),
  pairPrice: pricing?.pairSalePrice == null ? null : Number(pricing.pairSalePrice),
  pairWindow: false, // the pair price has no time window any more: saving clears an old one
  pairStartsAt: toInputDateTime(pricing?.pairSaleStartsAt),
  pairEndsAt: toInputDateTime(pricing?.pairSaleEndsAt),
});

const TABS = [
  { key: 'variants', label: 'Biến thể & số lượng' },
  { key: 'sales', label: 'Lịch sử bán' },
  { key: 'stock', label: 'Lịch sử xuất nhập' },
];

/** Compact inputs of the product information block (the rest of the admin keeps inputClass). */
const compactInput = 'w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary-200 transition-all focus:bg-white';

const costsOf = (variants) => (variants || []).filter((variant) => variant.isActive && variant.costPrice != null).map((variant) => Number(variant.costPrice));

/** "200.000 ₫" or "180.000 ₫ - 200.000 ₫" when the variants cost differently; null before the first receipt. */
const costRange = (variants) => {
  const costs = costsOf(variants);
  if (costs.length === 0) return null;
  const [min, max] = [Math.min(...costs), Math.max(...costs)];
  return min === max ? formatCurrency(min) : `${formatCurrency(min)} - ${formatCurrency(max)}`;
};

/** Margin of one unit at the general price: from what was typed (new product) or from the cost of the variants. */
const PriceMargin = ({ price, variants, cost }) => {
  const costs = variants ? costsOf(variants) : cost > 0 ? [Number(cost)] : [];
  if (price == null || costs.length === 0) return null;
  const [low, high] = [marginOf(price, Math.max(...costs)), marginOf(price, Math.min(...costs))];
  return (
    <p className={`mt-1.5 text-sm font-medium ${low.loss ? 'text-red-600' : 'text-emerald-700'}`}>
      Tiền lời / cái: {low.text}{low.text !== high.text && ` đến ${high.text}`}
    </p>
  );
};

const MarginCell = ({ price, cost }) => {
  const margin = price != null && cost > 0 ? marginOf(price, cost) : null;
  return <td className={`px-3 py-2 text-xs font-semibold ${margin?.loss ? 'text-red-600' : 'text-emerald-700'}`}>{margin ? margin.text : '—'}</td>;
};

/**
 * /admin/products/add creates a product, its variants (size × colour), images and, when wanted, the first stock receipt in one request;
 * /admin/products/:id/edit is the product page: information, images, variants with the stock of each store,
 * recent sales and the stock history of every SKU. The product code and the SKUs are generated.
 */
const ProductFormContent = () => {
  const { id } = useParams();
  const isEdit = Boolean(id);
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const tab = TABS.some((item) => item.key === searchParams.get('tab')) ? searchParams.get('tab') : 'variants';
  const historyVariantId = searchParams.get('sku') || '';

  const [categories, setCategories] = useState([]);
  const [product, setProduct] = useState(null);
  const [imagesOpen, setImagesOpen] = useState(false); // "Ảnh chính" window
  const [info, setInfo] = useState(EMPTY_INFO);
  const [savedInfo, setSavedInfo] = useState(EMPTY_INFO); // what the server has: the form is "dirty" when it differs
  const [fieldErrors, setFieldErrors] = useState({});
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);
  const [saving, setSaving] = useState(false);
  const [nameCheck, setNameCheck] = useState(null); // { name, message } of the last duplicate the server found
  const toast = useToast();
  const confirm = useConfirm();
  const changeStatus = useProductStatusChange();
  const notify = useCallback(({ type, text }) => (type === 'error' ? toast.error(text) : toast.success(text)), [toast]);

  // Create mode only: generated variants and images sent together with the product.
  const [selectedSizes, setSelectedSizes] = useState([]);
  const [selectedColors, setSelectedColors] = useState([]);
  const attributes = useAttributeOptions(); // sizes and colours to choose from ("Size & màu sắc")
  const [removedVariants, setRemovedVariants] = useState([]); // keys taken out of size × colour
  const [newPrices, setNewPrices] = useState({}); // key → own sale price
  const [purchasePrice, setPurchasePrice] = useState(null); // giá gốc: starts the first receipt, works out the margin
  const [draftImport, setDraftImport] = useState(null); // answers of the import modal, sent with the product
  const [importOpen, setImportOpen] = useState(false);
  const [picking, setPicking] = useState(false); // "Thêm biến thể" window
  const [colorImageUrls, setColorImageUrls] = useState({}); // colour → urls
  const uploadColor = useRef(null); // the colour the next chosen file is for; null = main image
  const [imageUrls, setImageUrls] = useState([]);
  const [imageUrlInput, setImageUrlInput] = useState('');
  const [uploading, setUploading] = useState(false);
  const fileRef = useRef(null);

  const setTab = (key, extra = {}) => setSearchParams((current) => {
    const next = new URLSearchParams(current);
    next.set('tab', key);
    Object.entries(extra).forEach(([name, value]) => (value ? next.set(name, value) : next.delete(name)));
    return next;
  }, { replace: true });

  const loadProduct = useCallback(async () => {
    if (!isEdit) return;
    const data = await adminProductApi.getProduct(id);
    setProduct(data);
    const loaded = {
      categoryId: data.category ? String(data.category.categoryId) : '',
      productName: data.productName || '',
      slug: data.slug || '',
      description: data.description || '',
      priceBase: data.priceBase == null ? null : Number(data.priceBase),
      allowCustomization: Boolean(data.allowCustomization),
      ...pricingInfo(data.pricing),
    };
    setInfo(loaded);
    setSavedInfo(loaded);
  }, [id, isEdit]);

  const loadPage = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const categoryList = await adminCategoryApi.getOptions();
      setCategories(categoryList || []);
      await loadProduct();
    } catch (err) {
      setLoadError(err);
    } finally {
      setLoading(false);
    }
  }, [loadProduct]);

  useEffect(() => {
    loadPage();
  }, [loadPage]);

  const reloadProduct = async () => {
    try {
      await loadProduct();
    } catch {
      // apiClient showed the error
    }
  };

  // Same name as another product: asked 400 ms after the last key; the answer counts only for the text it was asked for
  const typedName = info.productName.trim();
  const nameConflict = nameCheck?.name === typedName ? nameCheck.message : null;
  useEffect(() => {
    if (!typedName) return undefined;
    let stale = false;
    const timer = setTimeout(async () => {
      try {
        const answer = await adminProductApi.checkName(typedName, isEdit ? id : undefined);
        if (!stale) setNameCheck(answer.available ? null : { name: typedName, message: answer.message });
      } catch {
        // the save still checks it
      }
    }, 400);
    return () => { stale = true; clearTimeout(timer); };
  }, [typedName, id, isEdit]);

  const newVariants = useMemo(() => selectedSizes
    .flatMap((size) => selectedColors.map((color) => ({ key: `${size}|${color}`.toLowerCase(), gender: DEFAULT_GENDER, size, color })))
    .filter((variant) => !removedVariants.includes(variant.key)), [selectedSizes, selectedColors, removedVariants]);
  const newColors = [...new Set(newVariants.map((variant) => variant.color))];
  const importLines = (draftImport?.lines || []).filter((line) => newVariants.some((variant) => variant.key === line.key));
  const importTotal = importLines.reduce((sum, line) => sum + line.quantity, 0);
  // a variant taken out of the table after the receipt was written: its quantity is gone, the receipt must be shared again
  const importUneven = importLines.length > 0 && importTotal !== draftImport.declaredQuantity;

  // unsaved information (and, when creating, variants or images not sent yet)
  const dirty = isDirty(info, savedInfo) || (!isEdit && (newVariants.length > 0 || imageUrls.length > 0));
  const { release } = useUnsavedChanges(dirty);

  const changeInfo = (event) => {
    const { name, value, type, checked } = event.target;
    setInfo((previous) => ({ ...previous, [name]: type === 'checkbox' ? checked : value }));
    setFieldErrors((previous) => ({ ...previous, [name]: undefined }));
  };

  const validateInfo = () => {
    const errors = {};
    if (!info.productName.trim()) errors.productName = 'Vui lòng nhập tên sản phẩm';
    else if (info.productName.trim().length > 200) errors.productName = 'Tên sản phẩm tối đa 200 ký tự';
    if (!info.categoryId) errors.categoryId = 'Vui lòng chọn danh mục';
    if (info.priceBase === null || info.priceBase < 0) errors.priceBase = 'Giá bán phải lớn hơn hoặc bằng 0';
    if (info.allowPair && info.pairPrice != null && (info.pairPrice <= 0 || info.priceBase == null || info.pairPrice >= info.priceBase * 2)) {
      errors.pairPrice = 'Giá giảm áo cặp phải lớn hơn 0 và nhỏ hơn 2 × giá bán đơn';
    }
    const windowError = (enabled, startsAt, endsAt) => {
      if (!enabled) return undefined;
      if (!startsAt || !endsAt) return 'Vui lòng chọn thời gian bắt đầu và kết thúc';
      return startsAt < endsAt ? undefined : 'Thời gian kết thúc phải sau thời gian bắt đầu';
    };
    if (info.allowPair && info.pairPrice != null) errors.pairWindow = windowError(info.pairWindow, info.pairStartsAt, info.pairEndsAt);
    Object.keys(errors).forEach((key) => errors[key] === undefined && delete errors[key]);
    if (info.slug.trim() && !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(info.slug.trim())) errors.slug = 'Slug chỉ gồm chữ thường không dấu, số và dấu gạch ngang';
    // the stock-in slip of a new product is costed at "Giá gốc": the backend refuses lines without a purchase price
    if (!isEdit) errors.purchasePrice = importCostError(importLines, purchasePrice);
    Object.keys(errors).forEach((key) => errors[key] === undefined && delete errors[key]);
    setFieldErrors(errors);
    if (Object.keys(errors).length) toast.error(CHECK_FIELDS_MESSAGE);
    return Object.keys(errors).length === 0;
  };

  const buildInfoPayload = () => ({
    categoryId: Number(info.categoryId),
    productName: info.productName.trim(),
    slug: info.slug.trim() || null,
    description: info.description.trim() || null,
    priceBase: info.priceBase,
    allowCustomization: info.allowCustomization,
    allowPair: info.allowPair,
    pairPrice: info.allowPair ? info.pairPrice : null,
    pairSaleStartsAt: info.allowPair && info.pairPrice != null && info.pairWindow ? info.pairStartsAt || null : null,
    pairSaleEndsAt: info.allowPair && info.pairPrice != null && info.pairWindow ? info.pairEndsAt || null : null,
  });

  // ------------------------------------------------------------ create-mode helpers
  // the variant table follows size × colour; a chip chosen again brings back the lines taken out of it
  const applyPick = (colors, sizes) => {
    setSelectedColors(colors);
    setSelectedSizes(sizes);
    setRemovedVariants([]);
    setPicking(false);
  };

  const addImageUrl = () => {
    const url = imageUrlInput.trim();
    if (!/^https?:\/\/.+/.test(url)) {
      toast.error('Đường dẫn ảnh phải bắt đầu bằng http:// hoặc https://');
      return;
    }
    if (!imageUrls.includes(url)) setImageUrls([...imageUrls, url]);
    setImageUrlInput('');
  };

  const chooseFile = (color) => {
    uploadColor.current = color;
    fileRef.current?.click();
  };

  const uploadImage = async (file) => {
    if (!file) return;
    setUploading(true);
    const color = uploadColor.current;
    try {
      const { url } = await adminUploadApi.uploadImage(file, 'products');
      if (color) setColorImageUrls((current) => ({ ...current, [color]: [...(current[color] || []), url] }));
      else setImageUrls((current) => [...current, url]);
    } catch {
      // apiClient showed the error
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const toggleProductStatus = async () => {
    const changed = await changeStatus({ kind: 'product', id: product?.productId, code: product?.productCode, name: product?.productName, isActive: product?.isActive });
    if (changed) await reloadProduct();
  };

  // ------------------------------------------------------------ submit
  const handleSubmit = async (event) => {
    event.preventDefault();
    if (!validateInfo() || nameConflict) return;
    if (importUneven) {
      toast.error(`Phiếu nhập kho mới chia ${importTotal} / ${draftImport.declaredQuantity} cái. Hãy mở Nhập kho và chia đủ.`);
      return;
    }
    setSaving(true);
    try {
      if (isEdit) {
        // a sale price under the cost of some variant asks to confirm selling at a loss
        const saved = await saveConfirmingLoss((confirmBelowCost) => adminProductApi.updateProduct(id,
          { ...buildInfoPayload(), confirmBelowCost }, confirmBelowCost ? undefined : { silent: true }), confirm);
        if (!saved) return;
        await loadProduct();
        toast.success(`Đã lưu sản phẩm ${product?.productCode || ''}. Giá mới không làm thay đổi hoá đơn cũ.`);
      } else {
        const created = await adminProductApi.createProduct({
          ...buildInfoPayload(),
          variants: newVariants.map((variant) => ({
            gender: variant.gender,
            size: variant.size,
            color: variant.color,
            priceOverride: toNumberOrNull(newPrices[variant.key]),
          })),
          imageUrls,
          colorImages: newColors.flatMap((color) => (colorImageUrls[color] || []).map((imageUrl) => ({ color, imageUrl }))),
          initialImport: importLines.length === 0 ? null : {
            declaredQuantity: draftImport.declaredQuantity,
            supplierName: draftImport.supplierName,
            note: draftImport.note,
            lines: importLines.map(({ key, quantity }) => {
              const variant = newVariants.find((item) => item.key === key);
              return { size: variant.size, color: variant.color, quantity, unitCost: purchasePrice > 0 ? purchasePrice : null }; // the price typed with the product (Giá gốc / giá nhập)
            }),
          },
        });
        release();
        // the toast stays while the page changes
        toast.success(created.importDocumentCode
          ? `Đã tạo sản phẩm ${created.productCode} "${created.productName}" và lập phiếu ${created.importDocumentCode}.`
          : `Đã tạo sản phẩm ${created.productCode} "${created.productName}". Số lượng đang là 0, hãy nhập kho để bán.`);
        navigate(`/admin/products/${created.productId}/edit`, { replace: true, state: { showQr: true } }); // opens the QR tags of the new variants
      }
    } catch (err) {
      // apiClient showed the error; the form keeps what was typed
      if (err.status === 409 && err.message?.startsWith('Tên sản phẩm đã tồn tại')) setNameCheck({ name: typedName, message: err.message });
    } finally {
      setSaving(false);
    }
  };

  if (loadError) {
    const notFound = loadError.status === 404;
    return (
      <ErrorState
        title={notFound ? 'Không tìm thấy sản phẩm' : 'Không tải được dữ liệu sản phẩm'}
        message={notFound ? `Sản phẩm #${id} không tồn tại.` : loadError.message}
        onRetry={notFound ? undefined : loadPage}
      >
        <button type="button" onClick={() => navigate('/admin/products')}
          className="inline-flex items-center gap-2 px-5 py-2.5 border border-gray-200 hover:bg-gray-50 text-gray-700 text-sm font-semibold rounded-xl">
          <ArrowLeft className="w-4 h-4" /> Quay lại danh sách
        </button>
      </ErrorState>
    );
  }
  // edit mode renders only once this product is loaded (never the empty state of another page)
  if (loading || (isEdit && String(product?.productId) !== String(id))) {
    return <Loading text="Đang tải dữ liệu sản phẩm..." />;
  }

  return (
    <div className="space-y-6 pb-16">
      <div className="flex flex-col sm:flex-row sm:items-center gap-4">
        <button type="button" onClick={() => navigate('/admin/products')} aria-label="Quay lại danh sách"
          className="self-start p-2 hover:bg-white border border-transparent hover:border-gray-200 rounded-xl transition-all bg-gray-50/50">
          <ArrowLeft className="w-5 h-5 text-gray-600" />
        </button>
        <div className="flex-1 min-w-0">
          <h2 className="text-xl font-bold text-gray-900 flex flex-wrap items-center gap-3">
            <span className="truncate">{isEdit ? product?.productName : (info.productName.trim() || 'Sản phẩm mới')}</span>
            {isEdit ? <StatusBadge active={product?.isActive} activeText="Đang kinh doanh" inactiveText="Ngừng kinh doanh" />
              : <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium bg-gray-100 text-gray-600"><span className="w-1.5 h-1.5 rounded-full bg-gray-400" />Chưa lưu</span>}
          </h2>
        </div>
        {isEdit && (
          <Link to={`/products/${product?.productId}`} target="_blank" rel="noreferrer"
            className="px-4 py-2 rounded-xl border border-gray-200 text-gray-700 text-sm font-medium hover:bg-gray-50 flex items-center gap-2">
            <Eye className="w-4 h-4" /> Xem trên cửa hàng
          </Link>
        )}
        {isEdit && (product?.isActive ? (
          <button type="button" onClick={toggleProductStatus}
            className="px-4 py-2 rounded-xl border border-red-200 text-red-600 text-sm font-medium hover:bg-red-50 flex items-center gap-2">
            <Trash2 className="w-4 h-4" /> Xoá (ngừng kinh doanh)
          </button>
        ) : (
          <button type="button" onClick={toggleProductStatus}
            className="px-4 py-2 rounded-xl border border-green-200 text-green-700 text-sm font-medium hover:bg-green-50 flex items-center gap-2">
            <RotateCcw className="w-4 h-4" /> Kinh doanh lại
          </button>
        ))}
      </div>

      <div className="space-y-6">
        <form id="product-info-form" onSubmit={handleSubmit} noValidate className="bg-white rounded-2xl shadow-sm border border-gray-100 p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h3 className="text-lg font-semibold text-gray-900">Thông tin sản phẩm</h3>
            <button type="submit" disabled={saving || Boolean(nameConflict) || importUneven}
              className="px-4 py-2 rounded-xl bg-primary-600 text-white text-sm font-semibold flex items-center gap-2 hover:bg-primary-700 disabled:opacity-60">
              {saving && <Loader2 className="w-4 h-4 animate-spin" />}
              {isEdit ? 'Lưu thông tin' : 'Tạo sản phẩm'}
            </button>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-5 gap-5 lg:gap-6">
            {/* Cột trái: thông tin cơ bản */}
            <div className="lg:col-span-3 space-y-4">
              <div className="flex gap-4">
              <div className="min-w-0 flex-1 space-y-4">
              <div>
                <label htmlFor="productName" className="block text-sm font-medium text-gray-700 mb-1">Tên sản phẩm <span className="text-red-500">*</span></label>
                <input id="productName" name="productName" value={info.productName} maxLength={200} onChange={changeInfo} className={compactInput} placeholder="VD: Áo thun đôi Forever" />
                {(fieldErrors.productName || nameConflict) && <p role="alert" className="text-xs text-red-500 mt-1">{fieldErrors.productName || nameConflict}</p>}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="categoryId" className="block text-sm font-medium text-gray-700 mb-1">Danh mục <span className="text-red-500">*</span></label>
                  <select id="categoryId" name="categoryId" value={info.categoryId} onChange={changeInfo} className={compactInput}>
                    <option value="">-- Chọn danh mục --</option>
                    {toCategoryTree(categories).map((category) => (
                      <option key={category.categoryId} value={category.categoryId} disabled={!category.isActive && String(category.categoryId) !== info.categoryId}>
                        {categoryOptionLabel(category)}{category.isActive ? '' : ' (ngừng)'}
                      </option>
                    ))}
                  </select>
                  {fieldErrors.categoryId && <p className="text-xs text-red-500 mt-1">{fieldErrors.categoryId}</p>}
                  {categories.length === 0 && (
                    <p className="text-xs text-amber-600 mt-1">Chưa có danh mục. <Link to="/admin/categories" className="underline">Tạo danh mục</Link></p>
                  )}
                </div>
                <div>
                  <label htmlFor="slug" className="block text-sm font-medium text-gray-700 mb-1">Slug (đường dẫn)</label>
                  <input id="slug" name="slug" value={info.slug} maxLength={200} onChange={changeInfo} className={compactInput}
                    placeholder={slugify(info.productName) || 'Để trống để tự tạo từ tên'} />
                  {fieldErrors.slug && <p className="text-xs text-red-500 mt-1">{fieldErrors.slug}</p>}
                </div>
              </div>
              </div>
              <MainImagesPanel images={isEdit ? product?.images : imageUrls.map((url, index) => ({ imageUrl: url, isActive: true, isThumbnail: index === 0 }))}
                onOpen={isEdit ? () => setImagesOpen(true) : () => chooseFile(null)} />
              </div>
              <div>
                <label htmlFor="description" className="block text-sm font-medium text-gray-700 mb-1">Mô tả</label>
                <textarea id="description" name="description" rows={4} value={info.description} onChange={changeInfo} className={`${compactInput} resize-y`} />
              </div>
            </div>

            {/* Cột phải: giá & tuỳ chọn */}
            <div className="lg:col-span-2 lg:border-l lg:border-gray-100 lg:pl-6 space-y-3">
              <h4 className="text-sm font-semibold text-gray-900">Giá & tuỳ chọn</h4>
              {!isEdit && (
                <div>
                  <label htmlFor="purchasePrice" className="block text-sm font-medium text-gray-700 mb-1">
                    Giá gốc (₫) {importLines.length > 0 && <span className="text-red-500">*</span>}
                  </label>
                  <MoneyInput id="purchasePrice" value={purchasePrice} min={0} label="Giá gốc" className={compactInput} placeholder="200.000"
                    onValueChange={(value) => { setPurchasePrice(value); setFieldErrors((previous) => ({ ...previous, purchasePrice: undefined })); }} />
                  {fieldErrors.purchasePrice && <p role="alert" className="text-xs text-red-500 mt-1">{fieldErrors.purchasePrice}</p>}
                </div>
              )}
              <div>
                <div className="flex items-baseline justify-between gap-2 mb-1">
                  <label htmlFor="priceBase" className="text-sm font-medium text-gray-700">Giá bán chung (₫) <span className="text-red-500">*</span></label>
                  {isEdit && <span className="text-xs text-gray-500">Giá vốn: <strong className="text-gray-700">{costRange(product?.variants) || 'Chưa nhập kho'}</strong></span>}
                </div>
                <MoneyInput id="priceBase" value={info.priceBase} min={0} allowEmpty={false} label="Giá bán" className={compactInput} placeholder="250.000"
                  error={fieldErrors.priceBase}
                  onValueChange={(value) => { setInfo((previous) => ({ ...previous, priceBase: value })); setFieldErrors((previous) => ({ ...previous, priceBase: undefined })); }} />
                <PriceMargin price={info.priceBase} variants={isEdit ? product?.variants : null} cost={purchasePrice} />
                {isEdit && (() => {
                  // a general price no variant uses: tell where to change it
                  const shared = product?.variants?.filter((variant) => variant.priceOverride == null).length || 0;
                  if (!product?.variants?.length || shared > 0) return null;
                  return <p className="mt-1 text-xs text-amber-700">Tất cả biến thể đều có giá riêng; sửa giá ở bảng biến thể bên dưới.</p>;
                })()}
              </div>
              <ProductPricingFields info={info} errors={fieldErrors} productId={product?.productId}
                onChange={(patch) => {
                  setInfo((previous) => ({ ...previous, ...patch }));
                  setFieldErrors((previous) => ({ ...previous, pairPrice: undefined, pairWindow: undefined }));
                }} />
              <label className="flex items-center gap-2.5 text-sm text-gray-700">
                <input type="checkbox" name="allowCustomization" checked={info.allowCustomization} onChange={changeInfo} className="rounded text-primary-500" />
                Cho phép in/thêu theo yêu cầu (custom)
              </label>
            </div>
          </div>
            {!isEdit && <p className="text-xs text-gray-500">Lưu sản phẩm, biến thể và phiếu nhập kho trong cùng một lần. Chưa nhập kho thì sản phẩm có số lượng 0.</p>}
          </form>

          {isEdit && <MainImagesWindow open={imagesOpen} onClose={() => setImagesOpen(false)} product={product} onChanged={reloadProduct} onNotice={notify} />}

          {isEdit ? (
            <>
              <div className="flex gap-1 overflow-x-auto border-b border-gray-200" role="tablist">
                {TABS.map((item) => (
                  <button key={item.key} type="button" role="tab" aria-selected={tab === item.key} onClick={() => setTab(item.key)}
                    className={`px-4 py-2 text-sm font-medium whitespace-nowrap border-b-2 -mb-px ${tab === item.key ? 'border-primary-600 text-primary-600' : 'border-transparent text-gray-500 hover:text-gray-800'}`}>
                    {item.label}
                  </button>
                ))}
              </div>
              {tab === 'variants' && (
                <ProductVariantsSection product={product} onChanged={reloadProduct}
                  onShowHistory={(variantId) => setTab('stock', { sku: String(variantId) })} />
              )}
              {tab === 'sales' && (
                <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-6">
                  <h3 className="text-lg font-semibold text-gray-900 mb-4">Lịch sử bán gần đây</h3>
                  <ProductSalesSection productId={product?.productId} />
                </div>
              )}
              {tab === 'stock' && (
                <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-6">
                  <h3 className="text-lg font-semibold text-gray-900 mb-4">Lịch sử xuất nhập</h3>
                  <ProductStockHistorySection productId={product?.productId} variants={product?.variants || []}
                    variantId={historyVariantId} onVariantChange={(value) => setTab('stock', { sku: value })} />
                </div>
              )}
            </>
          ) : (
            <>
              <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-6 space-y-4">
                <div className="flex flex-wrap items-center gap-2">
                  <div className="flex-1 min-w-[16rem]">
                    <h3 className="text-lg font-semibold text-gray-900">Biến thể & số lượng</h3>
                    <p className="text-xs text-gray-500">Biến thể lưu cùng sản phẩm. SKU tự sinh dạng MÃ-MÀU-SIZE.</p>
                  </div>
                  <button type="button" disabled={newVariants.length === 0} onClick={() => setImportOpen(true)}
                    title={newVariants.length ? 'Nhập tổng số lượng, giá gốc và chia cho từng biến thể' : 'Thêm biến thể trước'}
                    className="px-3 py-2 rounded-xl border border-primary-600 text-primary-600 text-sm font-medium flex items-center gap-1 hover:bg-primary-50 disabled:opacity-40">
                    <PackagePlus className="w-4 h-4" /> Nhập kho
                  </button>
                  <button type="button" onClick={() => setPicking(true)} disabled={saving}
                    className="px-3 py-2 rounded-xl bg-primary-600 text-white text-sm font-medium flex items-center gap-1 hover:bg-primary-700 disabled:opacity-40">
                    <Plus className="w-4 h-4" /> Thêm biến thể
                  </button>
                </div>

                {newVariants.length === 0 ? (
                  <p className="py-8 text-center text-sm text-gray-500 border border-dashed border-gray-200 rounded-xl">
                    Chưa có biến thể nên chưa thể bán. Bấm "Thêm biến thể" để chọn màu và size.
                  </p>
                ) : (
                  <div className="overflow-x-auto [contain:paint] rounded-xl border border-gray-100">
                    <table className="w-full min-w-[960px] table-fixed text-sm text-left">
                      <colgroup>
                        <col className="w-12" /><col className="w-[28%]" /><col className="w-[18%]" /><col className="w-[12%]" /><col className="w-[12%]" /><col className="w-[8%]" /><col className="w-24" />
                      </colgroup>
                      <thead className="bg-gray-50 text-gray-500 whitespace-nowrap">
                        <tr>
                          <th className="px-3 py-3 font-medium">STT</th>
                          <th className="px-3 py-3 font-medium">Biến thể</th>
                          <th className="px-3 py-3 font-medium">Giá bán (trống = giá chung)</th>
                          <th className="px-3 py-3 font-medium text-right">Giá vốn</th>
                          <th className="px-3 py-3 font-medium text-right">Lãi / cái</th>
                          <th className="px-3 py-3 font-medium text-right">Tồn</th>
                          <th className="px-2 py-3"><span className="sr-only">Thao tác</span></th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-100">
                        {newVariants.map((variant, index) => (
                          <tr key={variant.key} className="transition-colors hover:bg-warm-50/70">
                            <td className="px-3 py-3 text-warm-500 tabular-nums">{index + 1}</td>
                            <td className="px-3 py-3">
                              <div className="flex min-w-0 items-center gap-2.5">
                                <ColorThumb color={variant.color} swatch={colorSwatch(variant.color)}
                                  images={(colorImageUrls[variant.color] || []).map((url) => ({ imageUrl: url, isActive: true }))}
                                  onClick={() => chooseFile(variant.color)} />
                                <div className="min-w-0">
                                  <p className="truncate font-medium text-gray-900">{variant.color} · {variant.size}</p>
                                  <p className="truncate font-mono text-xs text-gray-400">{variant.key.toUpperCase()}</p>
                                </div>
                              </div>
                            </td>
                            <td className="px-3 py-3">
                              <MoneyInput value={newPrices[variant.key] ?? null} onValueChange={(value) => setNewPrices((current) => ({ ...current, [variant.key]: value }))} min={0} label="Giá riêng" aria-label={`Giá riêng ${variant.size} / ${variant.color}`} className="w-36 px-2 py-1.5 border border-gray-200 rounded-lg" placeholder="Theo giá chung" />
                            </td>
                            <td className="px-3 py-3 text-right tabular-nums text-gray-700">{purchasePrice != null ? formatCurrency(purchasePrice) : <span className="text-gray-400">Chưa nhập</span>}</td>
                            <MarginCell price={newPrices[variant.key] ?? info.priceBase} cost={purchasePrice} />
                            <td className="px-3 py-3 text-right tabular-nums text-gray-500">0</td>
                            <td className="px-2 py-3 text-right">
                              <button type="button" onClick={() => setRemovedVariants((list) => [...list, variant.key])}
                                className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-white px-2.5 py-1 text-xs font-semibold text-red-600 hover:bg-red-50"
                                aria-label="Bỏ biến thể khỏi danh sách" title="Bỏ khỏi danh sách (chưa lưu)">
                                <Trash2 className="w-3.5 h-3.5" /> Bỏ
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                {newVariants.length > 0 && (
                  <div className="flex flex-wrap items-center gap-2 rounded-lg bg-gray-50 px-3 py-2.5 text-sm">
                    <span className="font-semibold text-gray-900">
                      Nhập kho: {importLines.length ? `${importTotal} / ${draftImport.declaredQuantity} cái` : 'chưa nhập'}
                    </span>
                    {importUneven && <span role="alert" className="text-xs font-medium text-red-600">Số lượng các biến thể ({importTotal}) không bằng tổng số lượng nhập ({draftImport.declaredQuantity}). Hãy mở Nhập kho và chia đủ.</span>}
                    {importLines.length > 0 && (
                      <button type="button" onClick={() => setDraftImport(null)} className="ml-auto text-xs font-medium text-gray-600 hover:text-red-600">Bỏ phiếu nhập</button>
                    )}
                  </div>
                )}
              </div>

              <VariantPickerModal open={picking} onClose={() => setPicking(false)}
                colors={attributes.activeColors} sizes={attributes.activeSizes}
                initialColors={selectedColors} initialSizes={selectedSizes}
                onSave={applyPick} reload={attributes.reload} loading={attributes.loading} />

              {importOpen && (
                <ProductImportModal productName={info.productName.trim()} initial={draftImport}
                  rows={newVariants.map((variant) => ({ key: variant.key, label: `${variant.size} / ${variant.color}`, stock: 0 }))}
                  onClose={() => setImportOpen(false)}
                  onSave={(answers) => {
                    setDraftImport(answers);
                    setImportOpen(false);
                  }} />
              )}

              <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-6 space-y-4">
                <h3 className="text-lg font-semibold text-gray-900">Hình ảnh</h3>
                <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={(event) => uploadImage(event.target.files?.[0])} />
                <h4 className="font-semibold text-sm text-gray-900">Ảnh chính</h4>
                <div className="flex flex-col sm:flex-row gap-2">
                  <button type="button" disabled={uploading} onClick={() => chooseFile(null)}
                    className="shrink-0 px-4 py-2 rounded-xl border border-gray-200 text-gray-700 text-sm font-medium inline-flex items-center gap-2 hover:bg-gray-50 disabled:opacity-50">
                    {uploading ? <Loader2 className="w-4 h-4 animate-spin" /> : <ImagePlus className="w-4 h-4" />} Tải ảnh lên
                  </button>
                  <input type="url" value={imageUrlInput} onChange={(event) => setImageUrlInput(event.target.value)}
                    onKeyDown={(event) => { if (event.key === 'Enter') { event.preventDefault(); addImageUrl(); } }}
                    className={inputClass} placeholder="hoặc dán đường dẫn https://..." />
                  <button type="button" onClick={addImageUrl} className="shrink-0 px-4 rounded-xl bg-gray-900 text-white text-sm">Thêm</button>
                </div>
                {imageUrls.length > 0 && (
                  <div className="grid grid-cols-3 sm:grid-cols-4 gap-3">
                    {imageUrls.map((url, index) => (
                      <div key={url} className="relative rounded-xl overflow-hidden border border-gray-100">
                        <img src={assetUrl(url)} alt={`Ảnh ${index + 1}`} className="w-full aspect-square object-cover bg-gray-100" />
                        {index === 0 && <span className="absolute top-1 left-1 bg-primary-600 text-white text-[10px] px-2 py-0.5 rounded-full">Ảnh đại diện</span>}
                        <button type="button" onClick={() => setImageUrls(imageUrls.filter((item) => item !== url))}
                          className="absolute top-1 right-1 p-1 rounded-lg bg-white/90 text-gray-600 hover:text-red-600" aria-label="Bỏ ảnh khỏi danh sách">
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
                <h4 className="font-semibold text-sm text-gray-900 pt-2">Ảnh theo màu <span className="font-normal text-gray-500">(theo các màu đã chọn ở trên)</span></h4>
                {newColors.length === 0 ? (
                  <p className="text-sm text-gray-500 border border-dashed border-gray-200 rounded-xl py-6 text-center">Chọn size và màu để thêm ảnh theo màu.</p>
                ) : (
                  <div className="overflow-x-auto rounded-xl border border-gray-100">
                    <table className="w-full min-w-[560px] table-fixed text-sm text-left">
                      <colgroup><col className="w-12" /><col className="w-[30%]" /><col /></colgroup>
                      <thead className="bg-gray-50 text-gray-500 whitespace-nowrap">
                        <tr>
                          <th className="px-3 py-3 font-medium">STT</th>
                          <th className="px-3 py-3 font-medium">Màu</th>
                          <th className="px-3 py-3 font-medium">Ảnh</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-100">
                        {newColors.map((color, index) => {
                          const urls = colorImageUrls[color] || [];
                          return (
                            <tr key={color} className="align-middle">
                              <td className="px-3 py-3 text-warm-500 tabular-nums">{index + 1}</td>
                              <td className="px-3 py-3">
                                <div className="flex items-center gap-2.5">
                                  <span className="h-4 w-4 shrink-0 rounded-full border border-gray-300" style={{ backgroundColor: colorSwatch(color) }} aria-hidden="true" />
                                  <div className="min-w-0">
                                    <p className="font-medium text-gray-900">{color}</p>
                                    <p className="text-xs text-gray-500">{urls.length ? `${urls.length} ảnh` : 'Chưa có ảnh, khách sẽ thấy ảnh chính'}</p>
                                  </div>
                                </div>
                              </td>
                              <td className="px-3 py-3">
                                <div className="flex flex-wrap items-center gap-2">
                                  {urls.map((url) => (
                                    <div key={url} className="relative w-28 h-28 rounded-xl overflow-hidden border border-gray-100">
                                      <img src={assetUrl(url)} alt={`Ảnh màu ${color}`} className="w-full h-full object-cover bg-gray-100" />
                                      <button type="button" onClick={() => setColorImageUrls((current) => ({ ...current, [color]: current[color].filter((item) => item !== url) }))}
                                        className="absolute top-1 right-1 p-1 rounded-lg bg-white/90 text-gray-600 hover:text-red-600" aria-label={`Bỏ ảnh màu ${color}`}>
                                        <Trash2 className="w-3 h-3" />
                                      </button>
                                    </div>
                                  ))}
                                  <button type="button" disabled={uploading} onClick={() => chooseFile(color)} title={`Thêm ảnh màu ${color}`}
                                    className="w-28 h-28 rounded-xl border border-dashed border-gray-300 text-gray-600 text-xs flex flex-col items-center justify-center gap-1 hover:border-primary-300 disabled:opacity-50">
                                    <ImagePlus className="w-4 h-4" /> Thêm ảnh
                                  </button>
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </>
          )}
      </div>
    </div>
  );
};

/**
 * /admin/products/add and /admin/products/:id/edit render the same component. A key per product gives each page its own
 * state: after "Thêm" navigates to the new product, the edit page starts loading instead of reusing the add page's state.
 */
const ProductForm = () => {
  const { id } = useParams();
  return <ProductFormContent key={id || 'new'} />;
};

export default ProductForm;
