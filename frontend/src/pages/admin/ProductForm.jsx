import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams, useLocation } from 'react-router-dom';
import { ArrowLeft, Plus, Trash2, Loader2, Wand2 } from 'lucide-react';
import { adminCategoryApi, adminProductApi, adminStoreApi } from '../../services/adminApi';
import Loading from '../../components/shared/Loading';
import ErrorState from '../../components/shared/ErrorState';
import Notice from '../../components/admin/Notice';
import StatusBadge from '../../components/admin/StatusBadge';
import ProductVariantsSection from './product/ProductVariantsSection';
import ProductImagesSection from './product/ProductImagesSection';
import {
  COLOR_PRESETS, GENDER_LABELS, GENDER_OPTIONS, SIZE_PRESETS, inputClass, toNumberOrNull,
} from './product/productFormOptions';

const EMPTY_INFO = {
  categoryId: '',
  productName: '',
  slug: '',
  description: '',
  priceBase: '',
  allowCustomization: false,
  isActive: true,
};

/** Admin add/edit product. /admin/products/add creates; /admin/products/:id/edit edits. */
const ProductForm = () => {
  const { id } = useParams();
  const isEdit = Boolean(id);
  const navigate = useNavigate();
  const location = useLocation();

  const [categories, setCategories] = useState([]);
  const [stores, setStores] = useState([]);
  const [product, setProduct] = useState(null);
  const [info, setInfo] = useState(EMPTY_INFO);
  const [fieldErrors, setFieldErrors] = useState({});
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState(location.state?.notice || null);

  // Create mode only: generated variants and image URLs sent together with the product.
  const [selectedSizes, setSelectedSizes] = useState([]);
  const [selectedColors, setSelectedColors] = useState([]);
  const [customColor, setCustomColor] = useState('');
  const [generatorGender, setGeneratorGender] = useState('unisex');
  const [newVariants, setNewVariants] = useState([]);
  const [imageUrls, setImageUrls] = useState([]);
  const [imageUrlInput, setImageUrlInput] = useState('');

  const loadProduct = useCallback(async () => {
    if (!isEdit) return;
    const data = await adminProductApi.getProduct(id);
    setProduct(data);
    setInfo({
      categoryId: data.category ? String(data.category.categoryId) : '',
      productName: data.productName || '',
      slug: data.slug || '',
      description: data.description || '',
      priceBase: data.priceBase ?? '',
      allowCustomization: Boolean(data.allowCustomization),
      isActive: Boolean(data.isActive),
    });
  }, [id, isEdit]);

  const loadPage = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const [categoryList, storeList] = await Promise.all([
        adminCategoryApi.getCategories(),
        adminStoreApi.getActiveStores(),
      ]);
      setCategories(categoryList || []);
      setStores(storeList || []);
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
    } catch (err) {
      setNotice({ type: 'error', text: err.message });
    }
  };

  const changeInfo = (event) => {
    const { name, value, type, checked } = event.target;
    setInfo((previous) => ({ ...previous, [name]: type === 'checkbox' ? checked : value }));
    setFieldErrors((previous) => ({ ...previous, [name]: undefined }));
  };

  const validateInfo = () => {
    const errors = {};
    if (!info.productName.trim()) errors.productName = 'Vui lòng nhập tên sản phẩm';
    if (!info.categoryId) errors.categoryId = 'Vui lòng chọn danh mục';
    if (info.priceBase === '' || Number(info.priceBase) < 0) errors.priceBase = 'Giá bán phải lớn hơn hoặc bằng 0';
    if (info.slug && !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(info.slug)) {
      errors.slug = 'Slug chỉ gồm chữ thường không dấu, số và dấu gạch ngang';
    }
    setFieldErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const buildInfoPayload = () => ({
    categoryId: Number(info.categoryId),
    productName: info.productName.trim(),
    slug: info.slug.trim() || null,
    description: info.description.trim() || null,
    priceBase: Number(info.priceBase),
    allowCustomization: info.allowCustomization,
    isActive: info.isActive,
  });

  // ------------------------------------------------------------ create-mode helpers
  const toggleInList = (list, setList, value) =>
    setList(list.includes(value) ? list.filter((item) => item !== value) : [...list, value]);

  const addCustomColor = () => {
    const color = customColor.trim();
    if (color && !selectedColors.includes(color)) setSelectedColors([...selectedColors, color]);
    setCustomColor('');
  };

  const generateVariants = () => {
    const existing = new Set(newVariants.map((v) => `${v.gender}|${v.size}|${v.color}`.toLowerCase()));
    const generated = [];
    selectedSizes.forEach((size) => {
      selectedColors.forEach((color) => {
        const key = `${generatorGender}|${size}|${color}`.toLowerCase();
        if (!existing.has(key)) {
          generated.push({ key, gender: generatorGender, size, color, sku: '', priceOverride: '', initialStock: '0' });
        }
      });
    });
    setNewVariants([...newVariants, ...generated]);
  };

  const updateNewVariant = (key, field, value) =>
    setNewVariants(newVariants.map((variant) => (variant.key === key ? { ...variant, [field]: value } : variant)));

  const addImageUrl = () => {
    const url = imageUrlInput.trim();
    if (!/^https?:\/\/.+/.test(url)) {
      setNotice({ type: 'error', text: 'Đường dẫn ảnh phải bắt đầu bằng http:// hoặc https://' });
      return;
    }
    if (!imageUrls.includes(url)) setImageUrls([...imageUrls, url]);
    setImageUrlInput('');
  };

  // ------------------------------------------------------------ submit
  const handleSubmit = async (event) => {
    event.preventDefault();
    if (!validateInfo()) return;
    setSaving(true);
    setNotice(null);
    try {
      if (isEdit) {
        await adminProductApi.updateProduct(id, buildInfoPayload());
        await loadProduct();
        setNotice({ type: 'success', text: 'Đã lưu thông tin sản phẩm.' });
      } else {
        const created = await adminProductApi.createProduct({
          ...buildInfoPayload(),
          variants: newVariants.map((variant) => ({
            gender: variant.gender,
            size: variant.size,
            color: variant.color,
            sku: variant.sku.trim() || null,
            priceOverride: toNumberOrNull(variant.priceOverride),
            initialStock: toNumberOrNull(variant.initialStock),
          })),
          imageUrls,
        });
        navigate(`/admin/products/${created.productId}/edit`, {
          replace: true,
          state: { notice: { type: 'success', text: `Đã thêm sản phẩm "${created.productName}".` } },
        });
      }
    } catch (err) {
      setNotice({ type: 'error', text: err.message });
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <Loading text="Đang tải dữ liệu sản phẩm..." />;
  if (loadError) {
    return (
      <ErrorState
        title={loadError.status === 404 ? 'Không tìm thấy sản phẩm' : 'Không tải được dữ liệu'}
        message={loadError.message}
        onRetry={loadError.status === 404 ? undefined : loadPage}
      />
    );
  }

  return (
    <div className="space-y-6 pb-16">
      <div className="flex items-center gap-4">
        <button
          type="button"
          onClick={() => navigate('/admin/products')}
          className="p-2 hover:bg-white border border-transparent hover:border-gray-200 rounded-xl transition-all bg-gray-50/50"
          aria-label="Quay lại danh sách"
        >
          <ArrowLeft className="w-5 h-5 text-gray-600" />
        </button>
        <div className="flex-1">
          <h2 className="text-xl font-bold text-gray-900 flex items-center gap-3">
            {isEdit ? product?.productName : 'Thêm sản phẩm mới'}
            {isEdit && <StatusBadge active={product?.isActive} />}
          </h2>
          <div className="text-sm text-gray-500 mt-1">
            <Link to="/admin/products" className="hover:text-primary-600">Sản phẩm</Link>
            <span className="mx-1">/</span>
            <span className="text-gray-900">{isEdit ? 'Sửa sản phẩm' : 'Thêm sản phẩm'}</span>
          </div>
        </div>
      </div>

      <Notice notice={notice} onClose={() => setNotice(null)} />

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-6">
          {/* Only the basic info is a form; variant/image sections have their own forms and must not be nested. */}
          <form id="product-info-form" onSubmit={handleSubmit} noValidate className="bg-white rounded-2xl shadow-sm border border-gray-100 p-6 space-y-5">
            <h3 className="text-lg font-semibold text-gray-900">Thông tin cơ bản</h3>
            <div>
              <label htmlFor="productName" className="block text-sm font-medium text-gray-700 mb-1.5">
                Tên sản phẩm <span className="text-red-500">*</span>
              </label>
              <input id="productName" name="productName" value={info.productName} onChange={changeInfo} className={inputClass} placeholder="VD: Áo thun đôi Forever" />
              {fieldErrors.productName && <p className="text-xs text-red-500 mt-1">{fieldErrors.productName}</p>}
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              <div>
                <label htmlFor="categoryId" className="block text-sm font-medium text-gray-700 mb-1.5">
                  Danh mục <span className="text-red-500">*</span>
                </label>
                <select id="categoryId" name="categoryId" value={info.categoryId} onChange={changeInfo} className={inputClass}>
                  <option value="">-- Chọn danh mục --</option>
                  {categories.map((category) => (
                    <option key={category.categoryId} value={category.categoryId}>
                      {category.categoryName}{category.isActive ? '' : ' (đã ẩn)'}
                    </option>
                  ))}
                </select>
                {fieldErrors.categoryId && <p className="text-xs text-red-500 mt-1">{fieldErrors.categoryId}</p>}
                {categories.length === 0 && (
                  <p className="text-xs text-amber-600 mt-1">
                    Chưa có danh mục. <Link to="/admin/categories" className="underline">Tạo danh mục</Link>
                  </p>
                )}
              </div>
              <div>
                <label htmlFor="slug" className="block text-sm font-medium text-gray-700 mb-1.5">Slug (đường dẫn)</label>
                <input id="slug" name="slug" value={info.slug} onChange={changeInfo} className={inputClass} placeholder="Để trống để tự tạo từ tên" />
                {fieldErrors.slug && <p className="text-xs text-red-500 mt-1">{fieldErrors.slug}</p>}
              </div>
            </div>
            <div>
              <label htmlFor="description" className="block text-sm font-medium text-gray-700 mb-1.5">Mô tả</label>
              <textarea id="description" name="description" rows={5} value={info.description} onChange={changeInfo} className={`${inputClass} resize-y`} />
            </div>
          </form>

          {isEdit ? (
            <>
              <ProductVariantsSection
                productId={product.productId}
                priceBase={product.priceBase}
                variants={product.variants || []}
                stores={stores}
                onChanged={reloadProduct}
                onNotice={setNotice}
              />
              <ProductImagesSection
                productId={product.productId}
                images={product.images || []}
                onChanged={reloadProduct}
                onNotice={setNotice}
              />
            </>
          ) : (
            <>
              <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-6 space-y-5">
                <h3 className="text-lg font-semibold text-gray-900">Biến thể (size × màu)</h3>
                <div>
                  <p className="text-sm font-medium text-gray-700 mb-2">Size</p>
                  <div className="flex flex-wrap gap-2">
                    {SIZE_PRESETS.map((size) => (
                      <button
                        key={size}
                        type="button"
                        onClick={() => toggleInList(selectedSizes, setSelectedSizes, size)}
                        className={`min-w-10 h-10 px-3 rounded-xl border text-sm font-medium ${selectedSizes.includes(size) ? 'border-primary-500 bg-primary-50 text-primary-600' : 'border-gray-200 text-gray-600'}`}
                      >
                        {size}
                      </button>
                    ))}
                  </div>
                </div>
                <div>
                  <p className="text-sm font-medium text-gray-700 mb-2">Màu</p>
                  <div className="flex flex-wrap gap-2 mb-2">
                    {[...new Set([...COLOR_PRESETS, ...selectedColors])].map((color) => (
                      <button
                        key={color}
                        type="button"
                        onClick={() => toggleInList(selectedColors, setSelectedColors, color)}
                        className={`h-10 px-3 rounded-xl border text-sm ${selectedColors.includes(color) ? 'border-primary-500 bg-primary-50 text-primary-600' : 'border-gray-200 text-gray-600'}`}
                      >
                        {color}
                      </button>
                    ))}
                  </div>
                  <div className="flex gap-2 max-w-sm">
                    <input
                      value={customColor}
                      onChange={(event) => setCustomColor(event.target.value)}
                      onKeyDown={(event) => { if (event.key === 'Enter') { event.preventDefault(); addCustomColor(); } }}
                      className={inputClass}
                      placeholder="Màu khác, VD: Hồng pastel"
                    />
                    <button type="button" onClick={addCustomColor} className="px-3 rounded-xl border border-gray-200 text-sm" aria-label="Thêm màu">
                      <Plus className="w-4 h-4" />
                    </button>
                  </div>
                </div>
                <div className="flex flex-wrap items-end gap-3">
                  <label className="text-sm">
                    <span className="block font-medium text-gray-700 mb-2">Giới tính</span>
                    <select value={generatorGender} onChange={(event) => setGeneratorGender(event.target.value)} className={inputClass}>
                      {GENDER_OPTIONS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
                    </select>
                  </label>
                  <button
                    type="button"
                    disabled={!selectedSizes.length || !selectedColors.length}
                    onClick={generateVariants}
                    className="h-11 px-4 rounded-xl bg-gray-900 text-white text-sm font-medium flex items-center gap-2 disabled:opacity-40"
                  >
                    <Wand2 className="w-4 h-4" /> Tạo biến thể
                  </button>
                </div>

                {newVariants.length > 0 && (
                  <div className="overflow-x-auto border border-gray-100 rounded-xl">
                    <table className="w-full text-sm whitespace-nowrap">
                      <thead className="bg-gray-50 text-gray-500 text-left">
                        <tr>
                          <th className="px-3 py-2 font-medium">Biến thể</th>
                          <th className="px-3 py-2 font-medium">SKU</th>
                          <th className="px-3 py-2 font-medium">Giá riêng</th>
                          <th className="px-3 py-2 font-medium">Tồn ban đầu</th>
                          <th className="px-3 py-2" />
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-100">
                        {newVariants.map((variant) => (
                          <tr key={variant.key}>
                            <td className="px-3 py-2">{variant.size} / {variant.color} / {GENDER_LABELS[variant.gender]}</td>
                            <td className="px-3 py-2">
                              <input value={variant.sku} onChange={(e) => updateNewVariant(variant.key, 'sku', e.target.value)} className="w-36 px-2 py-1.5 border border-gray-200 rounded-lg" placeholder="Tự tạo" />
                            </td>
                            <td className="px-3 py-2">
                              <input type="number" min="0" value={variant.priceOverride} onChange={(e) => updateNewVariant(variant.key, 'priceOverride', e.target.value)} className="w-28 px-2 py-1.5 border border-gray-200 rounded-lg" placeholder="Giá gốc" />
                            </td>
                            <td className="px-3 py-2">
                              <input type="number" min="0" value={variant.initialStock} onChange={(e) => updateNewVariant(variant.key, 'initialStock', e.target.value)} className="w-20 px-2 py-1.5 border border-gray-200 rounded-lg" />
                            </td>
                            <td className="px-3 py-2 text-right">
                              <button
                                type="button"
                                onClick={() => setNewVariants(newVariants.filter((item) => item.key !== variant.key))}
                                className="p-1 text-gray-400 hover:text-red-600"
                                aria-label="Bỏ biến thể khỏi danh sách"
                                title="Bỏ khỏi danh sách (chưa lưu)"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-6 space-y-4">
                <h3 className="text-lg font-semibold text-gray-900">Hình ảnh (đường dẫn)</h3>
                <div className="flex gap-2">
                  <input
                    type="url"
                    value={imageUrlInput}
                    onChange={(event) => setImageUrlInput(event.target.value)}
                    onKeyDown={(event) => { if (event.key === 'Enter') { event.preventDefault(); addImageUrl(); } }}
                    className={inputClass}
                    placeholder="https://..."
                  />
                  <button type="button" onClick={addImageUrl} className="shrink-0 px-4 rounded-xl bg-gray-900 text-white text-sm">Thêm</button>
                </div>
                {imageUrls.length > 0 && (
                  <div className="grid grid-cols-3 sm:grid-cols-4 gap-3">
                    {imageUrls.map((url, index) => (
                      <div key={url} className="relative rounded-xl overflow-hidden border border-gray-100">
                        <img src={url} alt={`Ảnh ${index + 1}`} className="w-full aspect-square object-cover bg-gray-100" />
                        {index === 0 && <span className="absolute top-1 left-1 bg-primary-600 text-white text-[10px] px-2 py-0.5 rounded-full">Ảnh đại diện</span>}
                        <button
                          type="button"
                          onClick={() => setImageUrls(imageUrls.filter((item) => item !== url))}
                          className="absolute top-1 right-1 p-1 rounded-lg bg-white/90 text-gray-600 hover:text-red-600"
                          aria-label="Bỏ ảnh khỏi danh sách"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}
        </div>

        <div className="space-y-6">
          <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-6 space-y-5 lg:sticky lg:top-4">
            <h3 className="text-lg font-semibold text-gray-900">Giá & hiển thị</h3>
            <div>
              <label htmlFor="priceBase" className="block text-sm font-medium text-gray-700 mb-1.5">
                Giá bán gốc (₫) <span className="text-red-500">*</span>
              </label>
              <input id="priceBase" form="product-info-form" name="priceBase" type="number" min="0" value={info.priceBase} onChange={changeInfo} className={inputClass} placeholder="250000" />
              {fieldErrors.priceBase && <p className="text-xs text-red-500 mt-1">{fieldErrors.priceBase}</p>}
            </div>
            <label className="flex items-center gap-3 text-sm text-gray-700">
              <input type="checkbox" name="allowCustomization" checked={info.allowCustomization} onChange={changeInfo} className="rounded text-primary-500" />
              Cho phép in/thêu theo yêu cầu
            </label>
            <label className="flex items-center gap-3 text-sm text-gray-700">
              <input type="checkbox" name="isActive" checked={info.isActive} onChange={changeInfo} className="rounded text-primary-500" />
              Hiển thị trên cửa hàng
            </label>
            <button
              type="submit"
              form="product-info-form"
              disabled={saving}
              className="w-full py-3 rounded-xl bg-primary-600 text-white font-medium flex items-center justify-center gap-2 hover:bg-primary-700 disabled:opacity-60"
            >
              {saving && <Loader2 className="w-4 h-4 animate-spin" />}
              {isEdit ? 'Lưu thông tin' : 'Tạo sản phẩm'}
            </button>
            {!isEdit && (
              <p className="text-xs text-gray-500">
                Sau khi tạo, bạn có thể thêm/sửa biến thể, ảnh và tồn kho ở trang sửa sản phẩm.
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default ProductForm;
