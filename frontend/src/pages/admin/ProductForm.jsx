import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ArrowLeft, Trash2, Loader2, ImagePlus, RotateCcw, RefreshCw, ExternalLink, PackagePlus } from 'lucide-react';
import { adminCategoryApi, adminProductApi, adminUploadApi } from '../../services/adminApi';
import { assetUrl } from '../../services/apiClient';
import Loading from '../../components/shared/Loading';
import ErrorState from '../../components/shared/ErrorState';
import StatusBadge from '../../components/admin/StatusBadge';
import IdField from '../../components/admin/IdField';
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
import ProductImagesSection from './product/ProductImagesSection';
import ProductImportModal from './product/ProductImportModal';
import { ProductSalesSection, ProductStockHistorySection } from './product/ProductHistorySections';
import { formatDateTime } from '../../utils/formatDate';
import { toCategoryTree, categoryOptionLabel } from '../../utils/categoryTree';
import formatCurrency from '../../utils/formatCurrency';
import { DEFAULT_GENDER, inputClass, marginOf, toNumberOrNull } from './product/productFormOptions';

// priceBase is a number (null while empty)
const EMPTY_INFO = { categoryId: '', productName: '', slug: '', description: '', priceBase: null, allowCustomization: false, allowPair: false, pairPrice: null };

const TABS = [
  { key: 'variants', label: 'Biến thể & số lượng' },
  { key: 'images', label: 'Hình ảnh' },
  { key: 'sales', label: 'Lịch sử bán' },
  { key: 'stock', label: 'Lịch sử xuất nhập' },
];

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

/** "Lãi cặp 59.000 ₫ (13%) · Khách tiết kiệm 41.000 ₫": the highest cost counts when the variants cost differently. */
const PairMargin = ({ price, pairPrice, variants, cost }) => {
  if (price == null) return null;
  const pair = pairPrice ?? 2 * Number(price);
  const saved = 2 * Number(price) - Number(pair);
  const costs = variants ? costsOf(variants) : cost > 0 ? [Number(cost)] : [];
  const margin = costs.length > 0 ? marginOf(pair, 2 * Math.max(...costs)) : null;
  return (
    <p className={`text-xs font-medium ${margin?.loss ? 'text-red-600' : 'text-emerald-700'}`}>
      {margin && <>{margin.text.replace(/^(Lãi|Lỗ)/, '$1 cặp')} · </>}
      {saved > 0 && `Khách tiết kiệm ${formatCurrency(saved)}`}
      {saved === 0 && 'Bằng giá 2 áo mua lẻ'}
      {saved < 0 && <span className="text-amber-700">Giá cặp cao hơn 2 áo mua lẻ {formatCurrency(-saved)}</span>}
    </p>
  );
};

const MarginCell = ({ price, cost }) => {
  const margin = price != null && cost > 0 ? marginOf(price, cost) : null;
  return <td className={`px-3 py-2 text-xs font-semibold ${margin?.loss ? 'text-red-600' : 'text-emerald-700'}`}>{margin ? margin.text : '—'}</td>;
};

/**
 * /admin/products/add creates a product, its variants (size × colour), images and, when wanted, the first stock receipt in one request;
 * /admin/products/:id/edit is the product page: information, variants with the stock of each store, images,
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
      allowPair: Boolean(data.allowPair),
      pairPrice: data.pairPrice == null ? null : Number(data.pairPrice),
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

  // Refresh only stock columns so unsaved product edits remain intact.
  useEffect(() => {
    if (!isEdit || tab !== 'variants') return undefined;
    const controller = new AbortController();
    let pending = false;
    const refresh = async () => {
      if (document.hidden || pending) return;
      pending = true;
      try {
        const latest = await adminProductApi.getProduct(id, { silent: true, signal: controller.signal });
        if (!controller.signal.aborted) setProduct((current) => current && String(current.productId) === String(id) ? {
          ...current,
          variants: current.variants.map((variant) => {
            const fresh = latest.variants.find((item) => item.variantId === variant.variantId);
            return fresh ? { ...variant, stockQuantity: fresh.stockQuantity, reservedQuantity: fresh.reservedQuantity,
              availableQuantity: fresh.availableQuantity } : variant;
          }),
        } : current);
      } catch { /* retry next time */ }
      finally { pending = false; }
    };
    const timer = setInterval(refresh, 5000);
    window.addEventListener('focus', refresh);
    return () => { controller.abort(); clearInterval(timer); window.removeEventListener('focus', refresh); };
  }, [id, isEdit, tab]);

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
  const importAmount = importLines.reduce((sum, line) => sum + line.quantity * line.unitCost, 0);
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
    if (info.slug.trim() && !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(info.slug.trim())) errors.slug = 'Slug chỉ gồm chữ thường không dấu, số và dấu gạch ngang';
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
    pairPrice: info.pairPrice,
  });

  // ------------------------------------------------------------ create-mode helpers
  // the variant table follows size × colour; a chip chosen again brings back the lines taken out of it
  const toggleSize = (size) => {
    setSelectedSizes((list) => (list.includes(size) ? list.filter((item) => item !== size) : [...list, size]));
    setRemovedVariants((list) => list.filter((key) => !key.startsWith(`${size}|`.toLowerCase())));
  };
  const toggleColor = (color) => {
    setSelectedColors((list) => (list.includes(color) ? list.filter((item) => item !== color) : [...list, color]));
    setRemovedVariants((list) => list.filter((key) => !key.endsWith(`|${color}`.toLowerCase())));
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
            lines: importLines.map(({ key, quantity, unitCost }) => {
              const variant = newVariants.find((item) => item.key === key);
              return { size: variant.size, color: variant.color, quantity, unitCost };
            }),
          },
        });
        release();
        // the toast stays while the page changes
        toast.success(created.importDocumentCode
          ? `Đã tạo sản phẩm ${created.productCode} "${created.productName}" và lập phiếu ${created.importDocumentCode}.`
          : `Đã tạo sản phẩm ${created.productCode} "${created.productName}". Số lượng đang là 0, hãy nhập kho để bán.`);
        navigate(`/admin/products/${created.productId}/edit`, { replace: true });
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
            {isEdit && <span className="font-mono text-base text-gray-500">{product?.productCode}</span>}
            <span className="truncate">{isEdit ? product?.productName : 'Thêm sản phẩm mới'}</span>
            {isEdit && <StatusBadge active={product?.isActive} activeText="Đang kinh doanh" inactiveText="Ngừng kinh doanh" />}
          </h2>
          <div className="text-sm text-gray-500 mt-1">
            <Link to="/admin/products" className="hover:text-primary-600">Sản phẩm</Link>
            <span className="mx-1">/</span>
            <span className="text-gray-900">{isEdit ? 'Chi tiết sản phẩm' : 'Thêm sản phẩm'}</span>
            {isEdit && (
              <span className="ml-3 text-xs">Tạo {formatDateTime(product?.createdAt, { seconds: false })} · Cập nhật {formatDateTime(product?.updatedAt, { seconds: false })}</span>
            )}
          </div>
        </div>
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

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-6">
          <form id="product-info-form" onSubmit={handleSubmit} noValidate className="bg-white rounded-2xl shadow-sm border border-gray-100 p-6 space-y-5">
            <h3 className="text-lg font-semibold text-gray-900">Thông tin cơ bản</h3>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              <IdField value={isEdit ? product?.productCode : null} />
              <div className="md:col-span-2">
                <label htmlFor="productName" className="block text-sm font-medium text-gray-700 mb-1.5">Tên sản phẩm <span className="text-red-500">*</span></label>
                <input id="productName" name="productName" value={info.productName} maxLength={200} onChange={changeInfo} className={inputClass} placeholder="VD: Áo thun đôi Forever" />
                {(fieldErrors.productName || nameConflict) && <p role="alert" className="text-xs text-red-500 mt-1">{fieldErrors.productName || nameConflict}</p>}
              </div>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              <div>
                <label htmlFor="categoryId" className="block text-sm font-medium text-gray-700 mb-1.5">Danh mục <span className="text-red-500">*</span></label>
                <select id="categoryId" name="categoryId" value={info.categoryId} onChange={changeInfo} className={inputClass}>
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
                <label htmlFor="slug" className="block text-sm font-medium text-gray-700 mb-1.5">Slug (đường dẫn)</label>
                <input id="slug" name="slug" value={info.slug} maxLength={200} onChange={changeInfo} className={inputClass}
                  placeholder={slugify(info.productName) || 'Để trống để tự tạo từ tên'} />
                {fieldErrors.slug && <p className="text-xs text-red-500 mt-1">{fieldErrors.slug}</p>}
              </div>
            </div>
            <div>
              <label htmlFor="description" className="block text-sm font-medium text-gray-700 mb-1.5">Mô tả</label>
              <textarea id="description" name="description" rows={4} value={info.description} onChange={changeInfo} className={`${inputClass} resize-y`} />
            </div>
          </form>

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
              {tab === 'images' && (
                <ProductImagesSection product={product} onChanged={reloadProduct} onNotice={notify} />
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
              <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-6 space-y-5">
                <div>
                  <h3 className="text-lg font-semibold text-gray-900">Biến thể (size × màu)</h3>
                  <p className="text-xs text-gray-500">Chọn size và màu, bảng biến thể tự cập nhật. ID (SKU) tự sinh dạng ID-MÀU-SIZE khi lưu.</p>
                </div>
                <div>
                  <p className="text-sm font-medium text-gray-700 mb-2">Size</p>
                  <div className="flex flex-wrap gap-2">
                    {attributes.activeSizes.map(({ name: size }) => (
                      <button key={size} type="button" onClick={() => toggleSize(size)}
                        aria-pressed={selectedSizes.includes(size)}
                        className={`min-w-10 h-10 px-3 rounded-xl border text-sm font-medium ${selectedSizes.includes(size) ? 'border-primary-500 bg-primary-50 text-primary-600' : 'border-gray-200 text-gray-600'}`}>
                        {size}
                      </button>
                    ))}
                    {!attributes.loading && attributes.activeSizes.length === 0 && (
                      <p className="text-sm text-amber-600">Chưa có size nào đang dùng. Hãy thêm hoặc bật size trong "Size & màu sắc".</p>
                    )}
                  </div>
                </div>
                <div>
                  <p className="text-sm font-medium text-gray-700 mb-2">Màu</p>
                  <div className="flex flex-wrap gap-2 mb-2">
                    {attributes.activeColors.map(({ name: color, hexCode }) => (
                      <button key={color} type="button" onClick={() => toggleColor(color)}
                        aria-pressed={selectedColors.includes(color)}
                        className={`h-10 px-3 rounded-xl border text-sm inline-flex items-center gap-2 ${selectedColors.includes(color) ? 'border-primary-500 bg-primary-50 text-primary-600' : 'border-gray-200 text-gray-600'}`}>
                        <span className="w-4 h-4 rounded-full border border-gray-300 keep-round" style={{ backgroundColor: hexCode }} aria-hidden="true" />
                        {color}
                      </button>
                    ))}
                    {!attributes.loading && attributes.activeColors.length === 0 && (
                      <p className="text-sm text-amber-600">Chưa có màu nào đang dùng. Hãy thêm hoặc bật màu trong "Size & màu sắc".</p>
                    )}
                  </div>
                  <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-gray-500">
                    Cần size hoặc màu mới?
                    <Link to="/admin/product-attributes" target="_blank" rel="noopener"
                      className="inline-flex items-center gap-1 font-medium text-primary-600 hover:underline">
                      Quản lý size & màu sắc <ExternalLink className="w-3 h-3" aria-hidden="true" />
                    </Link>
                    <button type="button" onClick={attributes.reload} disabled={attributes.loading}
                      className="inline-flex items-center gap-1 font-medium text-gray-600 hover:text-primary-600 disabled:opacity-50">
                      <RefreshCw className={`w-3 h-3 ${attributes.loading ? 'animate-spin' : ''}`} aria-hidden="true" /> Tải lại danh sách
                    </button>
                  </p>
                </div>
                {newVariants.length > 0 && (
                  <div className="overflow-x-auto border border-gray-100 rounded-xl">
                    <table className="w-full text-sm whitespace-nowrap">
                      <thead className="bg-gray-50 text-gray-500 text-left">
                        <tr>
                          <th className="px-3 py-2 font-medium">ID</th>
                          <th className="px-3 py-2 font-medium">Biến thể</th>
                          <th className="px-3 py-2 font-medium">Giá bán riêng (trống = giá chung)</th>
                          <th className="px-3 py-2 font-medium">Lãi</th>
                          <th className="px-3 py-2" />
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-100">
                        {newVariants.map((variant) => (
                          <tr key={variant.key}>
                            <td className="px-3 py-2 text-xs text-gray-500">Tự sinh sau khi lưu</td>
                            <td className="px-3 py-2">{variant.size} / {variant.color}</td>
                            <td className="px-3 py-2">
                              <MoneyInput value={newPrices[variant.key] ?? null} onValueChange={(value) => setNewPrices((current) => ({ ...current, [variant.key]: value }))} min={0} label="Giá riêng" aria-label={`Giá riêng ${variant.size} / ${variant.color}`} className="w-32 px-2 py-1.5 border border-gray-200 rounded-lg" placeholder="Theo giá chung" />
                            </td>
                            <MarginCell price={newPrices[variant.key] ?? info.priceBase} cost={purchasePrice} />
                            <td className="px-3 py-2 text-right">
                              <button type="button" onClick={() => setRemovedVariants((list) => [...list, variant.key])}
                                className="p-1 text-gray-400 hover:text-red-600" aria-label="Bỏ biến thể khỏi danh sách" title="Bỏ khỏi danh sách (chưa lưu)">
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-3 rounded-xl border border-primary-100 bg-primary-50/50 p-4">
                  <PackagePlus className="w-5 h-5 text-primary-600 shrink-0" aria-hidden="true" />
                  <div className="flex-1 min-w-[14rem] text-sm">
                    <p className="font-semibold text-gray-900">
                      Số lượng nhập kho: {importLines.length ? `${importTotal} / ${draftImport.declaredQuantity} cái · ${formatCurrency(importAmount)}` : 'chưa nhập'}
                    </p>
                    {importUneven && <p role="alert" className="text-xs font-medium text-red-600">Số lượng các biến thể ({importTotal}) không bằng tổng số lượng nhập ({draftImport.declaredQuantity}). Hãy mở Nhập kho và chia đủ.</p>}
                    <p className="text-xs text-gray-600">{newVariants.length} biến thể. Bấm Nhập kho để nhập tổng số lượng, giá gốc và chia cho từng biến thể. Phiếu nhập được lưu cùng lúc với sản phẩm.</p>
                  </div>
                  {importLines.length > 0 && (
                    <button type="button" onClick={() => setDraftImport(null)} className="text-xs font-medium text-gray-600 hover:text-red-600">Bỏ phiếu</button>
                  )}
                  <button type="button" disabled={newVariants.length === 0} onClick={() => setImportOpen(true)}
                    className="px-3 py-2 rounded-xl border border-primary-600 bg-white text-primary-600 text-sm font-medium hover:bg-primary-50 disabled:opacity-40">
                    Nhập kho
                  </button>
                </div>
              </div>

              {importOpen && (
                <ProductImportModal productName={info.productName.trim()} priceBase={info.priceBase} initial={draftImport} initialCost={purchasePrice}
                  rows={newVariants.map((variant) => ({ key: variant.key, label: `${variant.size} / ${variant.color}`, stock: 0 }))}
                  onClose={() => setImportOpen(false)}
                  onSave={(answers) => {
                    setDraftImport(answers);
                    if (answers.commonCost) setPurchasePrice(answers.commonCost);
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
                {newColors.length === 0 && <p className="text-sm text-gray-500">Chọn size và màu để thêm ảnh theo màu.</p>}
                {newColors.map((color) => (
                  <div key={color} className="flex flex-wrap items-center gap-3 border border-gray-100 rounded-xl p-3">
                    <p className="w-24 font-semibold text-sm text-gray-900">{color}</p>
                    {(colorImageUrls[color] || []).map((url) => (
                      <div key={url} className="relative w-20 h-20 rounded-lg overflow-hidden border border-gray-100">
                        <img src={assetUrl(url)} alt={`Ảnh màu ${color}`} className="w-full h-full object-cover bg-gray-100" />
                        <button type="button" onClick={() => setColorImageUrls((current) => ({ ...current, [color]: current[color].filter((item) => item !== url) }))}
                          className="absolute top-1 right-1 p-1 rounded-lg bg-white/90 text-gray-600 hover:text-red-600" aria-label={`Bỏ ảnh màu ${color}`}>
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    ))}
                    <button type="button" disabled={uploading} onClick={() => chooseFile(color)}
                      className="px-3 py-2 rounded-xl border border-dashed border-gray-300 text-gray-700 text-xs font-medium inline-flex items-center gap-1 hover:border-primary-300 disabled:opacity-50">
                      <ImagePlus className="w-3.5 h-3.5" /> Thêm ảnh
                    </button>
                    <span className="text-xs text-gray-500">Dùng cho mọi size màu {color}</span>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>

        <div className="space-y-6">
          <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-6 space-y-5 lg:sticky lg:top-4">
            <h3 className="text-lg font-semibold text-gray-900">Giá & tuỳ chọn</h3>
            {isEdit ? (
              <p className="flex justify-between gap-3 rounded-xl bg-gray-50 px-3.5 py-3 text-sm">
                <span className="text-gray-600">Giá vốn (từ phiếu nhập)</span>
                <strong>{costRange(product?.variants) || 'Chưa nhập kho'}</strong>
              </p>
            ) : (
              <div>
                <label htmlFor="purchasePrice" className="block text-sm font-medium text-gray-700 mb-1.5">Giá gốc / giá nhập (₫)</label>
                <MoneyInput id="purchasePrice" value={purchasePrice} min={0} label="Giá gốc" className={inputClass} placeholder="200.000" onValueChange={setPurchasePrice} />
                <p className="mt-1.5 text-xs text-gray-500">Ghi vào phiếu nhập kho đầu tiên</p>
              </div>
            )}
            <div>
              <label htmlFor="priceBase" className="block text-sm font-medium text-gray-700 mb-1.5">Giá bán chung (₫) <span className="text-red-500">*</span></label>
              <MoneyInput id="priceBase" value={info.priceBase} min={0} allowEmpty={false} label="Giá bán" className={inputClass} placeholder="250.000"
                error={fieldErrors.priceBase}
                onValueChange={(value) => { setInfo((previous) => ({ ...previous, priceBase: value })); setFieldErrors((previous) => ({ ...previous, priceBase: undefined })); }} />
              <PriceMargin price={info.priceBase} variants={isEdit ? product?.variants : null} cost={purchasePrice} />
              {isEdit && product?.variants?.length > 0 && (() => {
                // which variants actually sell at this price: those without their own price (giá riêng)
                const shared = product.variants.filter((variant) => variant.priceOverride == null).length;
                return (
                  <p className={`mt-1.5 text-xs ${shared === 0 ? 'text-amber-700' : 'text-gray-500'}`}>
                    {shared === 0
                      ? 'Đang không áp dụng: tất cả biến thể đều có giá riêng. Sửa giá ở bảng biến thể bên dưới.'
                      : `Áp dụng cho ${shared}/${product.variants.length} biến thể không có giá riêng.`}
                  </p>
                );
              })()}
            </div>
            <label className="flex items-center gap-3 text-sm text-gray-700">
              <input type="checkbox" name="allowCustomization" checked={info.allowCustomization} onChange={changeInfo} className="rounded text-primary-500" />
              Cho phép in/thêu theo yêu cầu (custom)
            </label>
            {(() => {
              const canPair = isEdit ? (product?.variants || []).some((variant) => variant.isActive) : newVariants.length > 0;
              return (
                <div className="rounded-xl border border-primary-100 bg-primary-50/40 p-3.5 space-y-2.5">
                  <label className="flex items-center gap-3 text-sm font-medium text-gray-800">
                    <input type="checkbox" name="allowPair" checked={info.allowPair} disabled={!canPair && !info.allowPair} onChange={changeInfo} className="rounded text-primary-500" />
                    Cho phép mua theo cặp
                  </label>
                  {!canPair && <p className="text-xs text-gray-500">Cần ít nhất 1 biến thể đang bán.</p>}
                  {info.allowPair && (
                    <>
                      <label className="block text-sm text-gray-700">
                        Giá cặp (2 cái) – trống = 2 × giá bán
                        <MoneyInput value={info.pairPrice} min={0} label="Giá cặp" className={`${inputClass} mt-1 font-semibold`}
                          placeholder={info.priceBase ? new Intl.NumberFormat('vi-VN').format(2 * info.priceBase) : ''}
                          onValueChange={(value) => setInfo((previous) => ({ ...previous, pairPrice: value }))} />
                      </label>
                      <PairMargin price={info.priceBase} pairPrice={info.pairPrice} variants={isEdit ? product?.variants : null} cost={purchasePrice} />
                    </>
                  )}
                </div>
              );
            })()}
            {isEdit && (
              <div className="rounded-xl bg-gray-50 p-3 text-sm space-y-1">
                <p className="flex justify-between"><span className="text-gray-500">Tổng số lượng (biến thể đang bán)</span><strong>{product?.totalStock}</strong></p>
                <p className="flex justify-between"><span className="text-gray-500">Số biến thể</span><strong>{product?.variants?.length || 0}</strong></p>
              </div>
            )}
            <button type="submit" form="product-info-form" disabled={saving || Boolean(nameConflict) || importUneven}
              className="w-full py-3 rounded-xl bg-primary-600 text-white font-medium flex items-center justify-center gap-2 hover:bg-primary-700 disabled:opacity-60">
              {saving && <Loader2 className="w-4 h-4 animate-spin" />}
              {isEdit ? 'Lưu thông tin' : 'Tạo sản phẩm'}
            </button>
            {!isEdit && <p className="text-xs text-gray-500">Lưu sản phẩm, các biến thể và phiếu nhập kho trong cùng một lần. Chưa nhập kho thì sản phẩm có số lượng 0.</p>}
          </div>
        </div>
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
