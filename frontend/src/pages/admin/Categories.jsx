import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Plus, Edit, Power, FolderTree, ImageOff, Loader2, ArrowLeft, X } from 'lucide-react';
import { adminCategoryApi, adminProductApi } from '../../services/adminApi';
import { assetUrl } from '../../services/apiClient';
import StatusBadge from '../../components/admin/StatusBadge';
import { DetailGrid } from '../../components/admin/Drawer';
import ImageUploadField from '../../components/admin/ImageUploadField';
import Modal from '../../components/ui/Modal';
import Loading from '../../components/shared/Loading';
import ErrorState from '../../components/shared/ErrorState';
import Pagination from '../../components/shared/Pagination';
import RowActions from '../../components/shared/RowActions';
import SortHeader from '../../components/shared/SortHeader';
import useListQuery from '../../hooks/useListQuery';
import useConfirm from '../../hooks/useConfirm';
import useToast from '../../hooks/useToast';
import useUnsavedChanges, { isDirty } from '../../hooks/useUnsavedChanges';
import SearchBox from '../../components/shared/SearchBox';
import DateRangeFilter from '../../components/shared/DateRangeFilter';
import { dateRangeParams } from '../../utils/dateRange';
import Highlight from '../../components/shared/Highlight';
import NoResults from '../../components/shared/NoResults';
import { slugify } from '../../utils/searchText';
import formatCurrency from '../../utils/formatCurrency';
import { formatDateTime } from '../../utils/formatDate';

const EMPTY_FORM = { categoryName: '', slug: '', imageUrl: '' };
const inputClass = 'w-full px-4 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary-200';
const selectClass = 'bg-white border border-gray-200 rounded-xl px-4 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary-200';

const Thumb = ({ url, name, size = 'w-10 h-10' }) => (
  <div className={`${size} rounded-lg overflow-hidden bg-gray-100 shrink-0 flex items-center justify-center`}>
    {url ? <img src={assetUrl(url)} alt={name} className="w-full h-full object-cover" /> : <ImageOff className="w-4 h-4 text-gray-300" />}
  </div>
);

/** Products of a category (and its sub-categories), paged on the server. */
const CategoryProducts = ({ categoryId }) => {
  const [page, setPage] = useState(0);
  const [size, setSize] = useState(10);
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    let cancelled = false;
    adminProductApi.getProducts({ categoryId, page, size })
      .then((data) => { if (!cancelled) { setResult(data); setError(null); } })
      .catch((err) => { if (!cancelled) setError(err); });
    return () => { cancelled = true; };
  }, [categoryId, page, size]);

  if (error) return <ErrorState title="Không tải được sản phẩm" message={error.message} />;
  if (!result) return <Loading text="Đang tải sản phẩm..." />;
  if (!result.items.length) return <p className="text-sm text-gray-500 py-6 text-center">Chưa có sản phẩm nào.</p>;
  return (
    <div className="border border-gray-100 rounded-xl overflow-hidden">
      <table className="w-full text-sm">
        <thead className="bg-gray-50 text-gray-500 text-left">
          <tr><th className="px-3 py-2 font-medium">Sản phẩm</th><th className="px-3 py-2 font-medium text-right">Giá</th><th className="px-3 py-2 font-medium text-right">Tồn</th></tr>
        </thead>
        <tbody className="divide-y divide-gray-50">
          {result.items.map((product) => (
            <tr key={product.productId} className={product.isActive ? '' : 'opacity-60'}>
              <td className="px-3 py-2">
                <Link to={`/admin/products/${product.productId}/edit`} className="hover:text-primary-600 font-medium">{product.productName}</Link>
                {!product.isActive && <span className="ml-2 text-[11px] text-gray-500">Ngừng kinh doanh</span>}
              </td>
              <td className="px-3 py-2 text-right">{formatCurrency(product.minPrice)}</td>
              <td className="px-3 py-2 text-right">{product.totalStock}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <Pagination page={result.page} size={result.size} totalItems={result.totalItems} totalPages={result.totalPages}
        onPageChange={setPage} onSizeChange={(value) => { setSize(value); setPage(0); }} />
    </div>
  );
};

const Categories = () => {
  const list = useListQuery({
    // shows the active categories first; 'all' is the explicit "Tất cả trạng thái" (an empty value would fall back to the default)
    defaults: { status: 'active', sort: '', from: '', to: '' },
    fetcher: ({ status, from, to, ...query }, options) => adminCategoryApi.getCategories({
      ...query, status: status === 'all' ? '' : status, ...dateRangeParams(from, to),
    }, options),
  });
  const { params, setParams, setPage, setSize, result, loading, error, keyword, reload } = list;
  const toast = useToast();
  const confirm = useConfirm();
  const [options, setOptions] = useState([]); // every category, for the duplicate-name check
  const [editing, setEditing] = useState(null); // { category?, form, initial }
  const [formErrors, setFormErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [detail, setDetail] = useState(null); // { category, children } | { loading }
  const { guardClose, release } = useUnsavedChanges(isDirty(editing?.form, editing?.initial));
  const closeForm = guardClose(() => setEditing(null));

  const loadOptions = useCallback(() => {
    adminCategoryApi.getOptions().then((all) => setOptions(all || [])).catch(() => {});
  }, []);
  useEffect(() => {
    loadOptions();
  }, [loadOptions]);
  const load = useCallback(() => {
    reload();
    loadOptions();
  }, [reload, loadOptions]);

  // Escape goes back to the list (unless the edit form or a confirmation is open)
  useEffect(() => {
    if (!detail || editing) return undefined;
    const onKey = (event) => {
      if (event.key === 'Escape' && !document.querySelector('[role="dialog"], [role="alertdialog"]')) setDetail(null);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [detail, editing]);

  const openDetail = async (categoryId) => {
    setDetail({ loading: true });
    try {
      setDetail(await adminCategoryApi.getCategory(categoryId));
    } catch (err) {
      setDetail(null);
      toast.error(err.message);
    }
  };

  /** category: the one to edit, or null to add. */
  const openForm = (category) => {
    setFormErrors({});
    const form = category
      ? { categoryName: category.categoryName, slug: category.slug, imageUrl: category.imageUrl || '' }
      : { ...EMPTY_FORM };
    setEditing({ category, form, initial: form });
  };

  const updateForm = (name, value) => {
    setEditing((previous) => ({ ...previous, form: { ...previous.form, [name]: value } }));
    setFormErrors((previous) => ({ ...previous, [name]: undefined, form: undefined }));
  };

  const save = async (event) => {
    event.preventDefault();
    const { form, category } = editing;
    const errors = {};
    if (!form.categoryName.trim()) errors.categoryName = 'Vui lòng nhập tên danh mục';
    else if (form.categoryName.trim().length > 100) errors.categoryName = 'Tên danh mục tối đa 100 ký tự';
    if (form.slug.trim() && !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(form.slug.trim())) errors.slug = 'Slug chỉ gồm chữ thường không dấu, số và dấu gạch ngang';
    if (!category && !form.imageUrl) errors.imageUrl = 'Vui lòng chọn ảnh cho danh mục';
    const duplicate = options.find((option) => option.categoryName.trim().toLowerCase() === form.categoryName.trim().toLowerCase()
      && option.categoryId !== category?.categoryId);
    if (duplicate) errors.categoryName = `Danh mục "${duplicate.categoryName}" đã tồn tại`;
    setFormErrors(errors);
    if (Object.keys(errors).length) {
      toast.error('Vui lòng kiểm tra lại các trường được đánh dấu');
      return;
    }

    const payload = {
      categoryName: form.categoryName.trim(),
      slug: form.slug.trim() || null,
      // categories have no parent in the UI any more; an old sub-category keeps the one it already had
      parentId: category?.parentId ?? null,
      imageUrl: form.imageUrl || null,
    };
    setSaving(true);
    try {
      const saved = category
        ? await adminCategoryApi.updateCategory(category.categoryId, payload)
        : await adminCategoryApi.createCategory(payload);
      release();
      setEditing(null);
      toast.success(category ? `Đã lưu danh mục ${saved.categoryCode}` : `Đã thêm danh mục ${saved.categoryCode} "${saved.categoryName}"`);
      load();
      if (detail?.category?.categoryId === saved.categoryId) openDetail(saved.categoryId);
    } catch (err) {
      setFormErrors({ form: err.message });
    } finally {
      setSaving(false);
    }
  };

  /** Why a category cannot be turned off (or on) now; shown in the box instead of the confirm button. */
  const toggleBlockedReason = (category) => {
    if (category.isActive) {
      const reasons = [];
      if (category.activeProductCount > 0) reasons.push(`${category.activeProductCount} sản phẩm đang bán`);
      return reasons.length ? `Chưa tắt được: còn ${reasons.join(' và ')}. Hãy chuyển hoặc ngừng chúng trước.` : null;
    }
    const parent = options.find((option) => option.categoryId === category.parentId);
    return parent && !parent.isActive ? `Hãy bật danh mục "${parent.categoryName}" chứa nó trước.` : null;
  };

  const toggleCategory = async (category) => {
    const nextActive = !category.isActive;
    const ok = await confirm({
      title: category.isActive ? `Tắt danh mục ${category.categoryCode}?` : `Bật danh mục ${category.categoryCode}?`,
      message: category.isActive
        ? `Danh mục "${category.categoryName}" sẽ bị ẩn khỏi cửa hàng. Chỉ tắt được khi không còn sản phẩm đang bán.`
        : `Danh mục "${category.categoryName}" sẽ hiển thị lại trên cửa hàng.`,
      details: category.isActive ? [
        `Sản phẩm đang bán: ${category.activeProductCount ?? 0}`,
      ] : [],
      blocked: toggleBlockedReason(category),
      confirmText: category.isActive ? 'Tắt danh mục' : 'Bật danh mục',
      tone: category.isActive ? 'danger' : 'default',
      onConfirm: () => adminCategoryApi.updateCategoryStatus(category.categoryId, nextActive),
    });
    if (!ok) return;
    toast.success(`${nextActive ? 'Đã bật' : 'Đã tắt'} danh mục ${category.categoryCode}`);
    load();
    if (detail?.category?.categoryId === category.categoryId) openDetail(category.categoryId);
  };

  const items = result?.items || [];

  return (
    <div className="list-page space-y-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h2 className="text-xl font-bold text-gray-900">Danh mục sản phẩm</h2>
          <p className="text-sm text-gray-500">Hệ thống dùng xoá mềm: danh mục được tắt chứ không bị xoá. Mã danh mục tự sinh.</p>
        </div>
        <button type="button" onClick={() => openForm(null)}
          className="px-4 py-2 bg-primary-600 text-white rounded-xl text-sm font-medium flex items-center gap-2 hover:bg-primary-700 shadow-sm">
          <Plus className="w-4 h-4" /> Thêm danh mục
        </button>
      </div>

      {!detail && (
      <>
      <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-4 flex flex-col lg:flex-row gap-3 justify-between">
        <SearchBox {...list.search} className="lg:w-96" placeholder="Tìm theo mã, tên, slug…" ariaLabel="Tìm danh mục" />
        <div className="flex flex-wrap gap-3">
          <select value={params.status} onChange={(event) => setParams({ status: event.target.value })} className={selectClass} aria-label="Lọc theo trạng thái">
            <option value="all">Tất cả trạng thái</option>
            <option value="active">Đang hoạt động</option>
            <option value="inactive">Ngừng</option>
          </select>
          <DateRangeFilter from={params.from} to={params.to} onChange={setParams} label="Ngày tạo" />
        </div>
      </div>

      <div className="list-card bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
        {loading && !result ? <Loading text="Đang tải danh mục..." /> : error ? (
          <div className="p-4"><ErrorState title="Không tải được danh mục" message={error.message} onRetry={load} /></div>
        ) : items.length === 0 ? (
          <NoResults keyword={keyword} emptyText="Không có danh mục phù hợp" icon={FolderTree} onClear={list.search.onClear} />
        ) : (
          <div className={`list-scroll overflow-x-auto ${loading ? 'opacity-60' : ''}`}>
            <table className="w-full text-left text-base">
              {/* four columns of the same width, every cell starts at the same left edge as its header */}
              <colgroup><col className="w-16" /><col className="w-28" /><col className="w-[36%]" /><col className="w-40" /><col className="w-48" /><col className="w-52" /></colgroup>
              <thead className="bg-gray-50 text-gray-600 text-sm">
                <tr>
                  <th className="px-6 py-3 font-medium">STT</th>
                  <th className="px-6 py-3 font-medium">Ảnh</th>
                  <SortHeader field="name" label="Tên danh mục" sort={params.sort} onSort={(sort) => setParams({ sort })} className="!px-6" />
                  <th className="px-6 py-3 font-medium">SP đang bán</th>
                  <th className="px-6 py-3 font-medium">Trạng thái</th>
                  <th className="px-6 py-3 font-medium text-right">Chức năng</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {items.map((category, index) => (
                  <tr key={category.categoryId} onClick={() => openDetail(category.categoryId)} className="cursor-pointer hover:bg-gray-50">
                    <td className="px-6 py-4 text-gray-500 tabular-nums">{(result.page ?? 0) * (result.size ?? 10) + index + 1}</td>
                    <td className="px-6 py-4"><Thumb url={category.imageUrl} name={category.categoryName} size="w-16 h-16" /></td>
                    <td className="px-6 py-4">
                      <div className="flex items-start gap-1.5">
                        <div>
                          <button type="button" onClick={(event) => { event.stopPropagation(); openDetail(category.categoryId); }} className="text-lg font-semibold text-gray-900 hover:text-primary-600 text-left"><Highlight text={category.categoryName} keyword={keyword} /></button>
                          <p className="text-sm text-gray-400"><Highlight text={category.slug} keyword={keyword} /></p>
                        </div>
                      </div>
                    </td>
                    <td className="px-6 py-4 text-lg font-semibold text-gray-900">{category.activeProductCount ?? 0}<span className="text-sm font-normal text-gray-400"> / {category.productCount ?? 0}</span></td>
                    <td className="px-6 py-4"><StatusBadge active={category.isActive} activeText="Đang hoạt động" inactiveText="Ngừng" /></td>
                    <td className="px-6 py-4"><RowActions onDetail={() => openDetail(category.categoryId)} onEdit={() => openForm(category)} label={category.categoryName} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {result && !error && (
          <Pagination page={result.page} size={result.size} totalItems={result.totalItems} totalPages={result.totalPages}
            onPageChange={setPage} onSizeChange={setSize} />
        )}
      </div>
      </>
      )}

      {detail && (
        <section aria-label="Chi tiết danh mục" className="bg-white rounded-2xl border border-gray-100 shadow-sm">
          <div className="border-b border-gray-100 px-6 py-4 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <button type="button" onClick={() => setDetail(null)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 -ml-2 rounded-lg text-sm font-medium text-gray-600 hover:text-primary-600 hover:bg-gray-50 whitespace-nowrap">
                <ArrowLeft className="w-4 h-4" aria-hidden="true" /> Quay lại danh sách
              </button>
              <h2 className="text-lg font-bold text-gray-900 truncate">{detail.category ? `${detail.category.categoryCode} · ${detail.category.categoryName}` : 'Danh mục'}</h2>
              {detail.category && <StatusBadge active={detail.category.isActive} activeText="Đang hoạt động" inactiveText="Ngừng" />}
            </div>
            <button type="button" onClick={() => setDetail(null)} className="p-1.5 rounded-lg text-gray-400 hover:text-gray-600 hover:bg-gray-100" aria-label="Đóng">
              <X className="w-5 h-5" />
            </button>
          </div>
          <div className="p-6 space-y-6">
            {detail.category && (
              <div className="flex gap-2">
                <button type="button" onClick={() => openForm(detail.category)} className="px-4 py-2 rounded-xl bg-primary-600 text-white text-sm font-semibold hover:bg-primary-700 inline-flex items-center gap-1.5">
                  <Edit className="w-4 h-4" /> Sửa
                </button>
                <button type="button" onClick={() => toggleCategory(detail.category)}
                  className={`px-4 py-2 rounded-xl border text-sm font-semibold inline-flex items-center gap-1.5 ${detail.category.isActive
                    ? 'border-red-200 text-red-600 hover:bg-red-50' : 'border-green-200 text-green-700 hover:bg-green-50'}`}>
                  <Power className="w-4 h-4" /> {detail.category.isActive ? 'Tắt danh mục' : 'Bật danh mục'}
                </button>
              </div>
            )}
            {detail?.loading ? <Loading text="Đang tải danh mục..." /> : detail?.category && (
          <>
            <div className="flex gap-4">
              <Thumb url={detail.category.imageUrl} name={detail.category.categoryName} size="w-28 h-28" />
              <DetailGrid rows={[
                ['Mã', <span key="code" className="font-mono">{detail.category.categoryCode}</span>],
                ['Slug', detail.category.slug],
                ['Sản phẩm đang bán', `${detail.category.activeProductCount} / ${detail.category.productCount}`],
                ['Ngày tạo', formatDateTime(detail.category.createdAt, { seconds: false })],
                ['Cập nhật', formatDateTime(detail.category.updatedAt, { seconds: false })],
              ]} />
            </div>
            <section>
              <h3 className="font-semibold text-gray-900 mb-2">Sản phẩm thuộc danh mục</h3>
              <CategoryProducts key={detail.category.categoryId} categoryId={detail.category.categoryId} />
            </section>
          </>
        )}
          </div>
        </section>
      )}

      <Modal open={Boolean(editing)} size="md" onClose={closeForm} closeDisabled={saving}
        title={editing?.category ? `Sửa danh mục ${editing.category.categoryCode}` : 'Thêm danh mục'}
        footer={(
          <>
            <button type="button" onClick={closeForm} disabled={saving} className="px-4 py-2 rounded-xl border border-gray-200 text-sm text-gray-600">Hủy</button>
            <button type="submit" form="category-form" disabled={saving} className="px-4 py-2 rounded-xl bg-primary-600 text-white text-sm font-medium flex items-center gap-2 disabled:opacity-60">
              {saving && <Loader2 className="w-4 h-4 animate-spin" />} Lưu
            </button>
          </>
        )}>
        {editing && (
          <form id="category-form" onSubmit={save} noValidate className="space-y-4 text-sm">
            {formErrors.form && <p className="text-red-600 bg-red-50 rounded-lg p-2">{formErrors.form}</p>}
            <label className="block">
              <span className="font-medium text-gray-700">Tên danh mục *</span>
              <input value={editing.form.categoryName} maxLength={100} onChange={(event) => updateForm('categoryName', event.target.value)} className={`${inputClass} mt-1`} />
              {formErrors.categoryName && <span className="text-xs text-red-600">{formErrors.categoryName}</span>}
            </label>
            <label className="block">
              <span className="font-medium text-gray-700">Slug</span>
              <input value={editing.form.slug} maxLength={100} onChange={(event) => updateForm('slug', event.target.value)} className={`${inputClass} mt-1`}
                placeholder={slugify(editing.form.categoryName) || 'Để trống để tự tạo từ tên'} />
              {!editing.form.slug && <span className="text-xs text-gray-400">Để trống: hệ thống tạo slug từ tên khi lưu.</span>}
              {formErrors.slug && <span className="text-xs text-red-600">{formErrors.slug}</span>}
            </label>
            <ImageUploadField value={editing.form.imageUrl} onChange={(url) => updateForm('imageUrl', url)} folder="categories"
              label="Ảnh danh mục" required={!editing.category} error={formErrors.imageUrl} />
          </form>
        )}
      </Modal>
    </div>
  );
};

export default Categories;
