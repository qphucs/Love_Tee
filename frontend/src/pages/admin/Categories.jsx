import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Plus, Edit, Eye, Power, FolderTree, FolderPlus, CornerDownRight, ImageOff, Loader2 } from 'lucide-react';
import { adminCategoryApi, adminProductApi } from '../../services/adminApi';
import { assetUrl } from '../../services/apiClient';
import StatusBadge from '../../components/admin/StatusBadge';
import Drawer, { DetailGrid } from '../../components/admin/Drawer';
import ImageUploadField from '../../components/admin/ImageUploadField';
import Modal from '../../components/ui/Modal';
import Loading from '../../components/shared/Loading';
import ErrorState from '../../components/shared/ErrorState';
import Pagination from '../../components/shared/Pagination';
import SortHeader from '../../components/shared/SortHeader';
import useListQuery from '../../hooks/useListQuery';
import useConfirm from '../../hooks/useConfirm';
import useToast from '../../hooks/useToast';
import useUnsavedChanges, { isDirty } from '../../hooks/useUnsavedChanges';
import SearchBox from '../../components/shared/SearchBox';
import Highlight from '../../components/shared/Highlight';
import NoResults from '../../components/shared/NoResults';
import { slugify } from '../../utils/searchText';
import { toCategoryTree } from '../../utils/categoryTree';
import formatCurrency from '../../utils/formatCurrency';
import { formatDateTime } from '../../utils/formatDate';

const EMPTY_FORM = { categoryName: '', slug: '', parentId: '', imageUrl: '' };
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
          <tr><th className="px-3 py-2 font-medium">Mã</th><th className="px-3 py-2 font-medium">Sản phẩm</th><th className="px-3 py-2 font-medium text-right">Giá</th><th className="px-3 py-2 font-medium text-right">Tồn</th></tr>
        </thead>
        <tbody className="divide-y divide-gray-50">
          {result.items.map((product) => (
            <tr key={product.productId} className={product.isActive ? '' : 'opacity-60'}>
              <td className="px-3 py-2 font-mono text-xs">{product.productCode}</td>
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
    defaults: { status: '', parentId: '', sort: '' },
    fetcher: (query, options) => adminCategoryApi.getCategories(query, options),
  });
  const { params, setParams, setPage, setSize, result, loading, error, keyword, reload } = list;
  const toast = useToast();
  const confirm = useConfirm();
  const [options, setOptions] = useState([]); // every category, for the parent drop-downs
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

  const openDetail = async (categoryId) => {
    setDetail({ loading: true });
    try {
      setDetail(await adminCategoryApi.getCategory(categoryId));
    } catch (err) {
      setDetail(null);
      toast.error(err.message);
    }
  };

  /** category: the one to edit, or null to add; parentId: parent chosen up front ("Thêm danh mục con"). */
  const openForm = (category, parentId = null) => {
    setFormErrors({});
    const form = category
      ? { categoryName: category.categoryName, slug: category.slug, parentId: category.parentId ? String(category.parentId) : '', imageUrl: category.imageUrl || '' }
      : { ...EMPTY_FORM, parentId: parentId ? String(parentId) : '' };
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
      parentId: form.parentId ? Number(form.parentId) : null,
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
      if (category.activeChildCount > 0) reasons.push(`${category.activeChildCount} danh mục con đang hoạt động`);
      return reasons.length ? `Chưa tắt được: còn ${reasons.join(' và ')}. Hãy chuyển hoặc ngừng chúng trước.` : null;
    }
    const parent = options.find((option) => option.categoryId === category.parentId);
    return parent && !parent.isActive ? `Hãy bật danh mục cha "${parent.categoryName}" trước.` : null;
  };

  const toggleCategory = async (category) => {
    const nextActive = !category.isActive;
    const ok = await confirm({
      title: category.isActive ? `Tắt danh mục ${category.categoryCode}?` : `Bật danh mục ${category.categoryCode}?`,
      message: category.isActive
        ? `Danh mục "${category.categoryName}" sẽ bị ẩn khỏi cửa hàng. Chỉ tắt được khi không còn sản phẩm đang bán và không còn danh mục con đang hoạt động.`
        : `Danh mục "${category.categoryName}" sẽ hiển thị lại trên cửa hàng.`,
      details: category.isActive ? [
        `Sản phẩm đang bán: ${category.activeProductCount ?? 0}`,
        `Danh mục con đang hoạt động: ${category.activeChildCount ?? 0}`,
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

  // Two levels only: a parent is a top-level category (not the edited one itself).
  const topLevel = useMemo(() => toCategoryTree(options).filter((option) => !option.depth), [options]);
  const parentOptions = useMemo(
    () => topLevel.filter((option) => option.categoryId !== editing?.category?.categoryId),
    [topLevel, editing],
  );
  // A category with sub-categories stays at the top level (backend rule); same count source as the table.
  const editedChildCount = editing?.category
    ? options.filter((option) => option.parentId === editing.category.categoryId).length
    : 0;
  // An active (or new) category cannot be put under a parent that is off.
  const parentMustBeActive = !editing?.category || editing.category.isActive;

  const items = result?.items || [];

  return (
    <div className="space-y-6">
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

      <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-4 flex flex-col lg:flex-row gap-3 justify-between">
        <SearchBox {...list.search} className="lg:w-96" placeholder="Tìm theo mã, tên, slug…" ariaLabel="Tìm danh mục" />
        <div className="flex flex-wrap gap-3">
          <select value={params.parentId} onChange={(event) => setParams({ parentId: event.target.value })} className={selectClass} aria-label="Lọc theo danh mục cha">
            <option value="">Mọi danh mục cha</option>
            <option value="0">Danh mục cấp cao nhất</option>
            {topLevel.map((option) => (
              <option key={option.categoryId} value={option.categoryId}>Con của {option.categoryName}</option>
            ))}
          </select>
          <select value={params.status} onChange={(event) => setParams({ status: event.target.value })} className={selectClass} aria-label="Lọc theo trạng thái">
            <option value="">Tất cả trạng thái</option>
            <option value="active">Đang hoạt động</option>
            <option value="inactive">Ngừng</option>
          </select>
        </div>
      </div>

      <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
        {loading && !result ? <Loading text="Đang tải danh mục..." /> : error ? (
          <div className="p-4"><ErrorState title="Không tải được danh mục" message={error.message} onRetry={load} /></div>
        ) : items.length === 0 ? (
          <NoResults keyword={keyword} emptyText="Không có danh mục phù hợp" icon={FolderTree} onClear={list.search.onClear} />
        ) : (
          <div className={`overflow-x-auto ${loading ? 'opacity-60' : ''}`}>
            <table className="w-full text-left text-sm whitespace-nowrap">
              <thead className="bg-gray-50 text-gray-500">
                <tr>
                  <th className="px-4 py-3 font-medium">Ảnh</th>
                  <SortHeader field="code" label="Mã" sort={params.sort} onSort={(sort) => setParams({ sort })} />
                  <SortHeader field="name" label="Tên danh mục" sort={params.sort} onSort={(sort) => setParams({ sort })} />
                  <th className="px-4 py-3 font-medium">Danh mục cha</th>
                  <th className="px-4 py-3 font-medium text-right">SP đang bán</th>
                  <th className="px-4 py-3 font-medium text-right">DM con</th>
                  <th className="px-4 py-3 font-medium">Trạng thái</th>
                  <SortHeader field="createdAt" label="Ngày tạo" sort={params.sort} onSort={(sort) => setParams({ sort })} first="desc" />
                  <th className="px-4 py-3 font-medium text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {items.map((category) => (
                  <tr key={category.categoryId} className={`hover:bg-gray-50 ${category.parentId ? 'bg-gray-50/40' : ''}`}>
                    <td className="px-4 py-3"><Thumb url={category.imageUrl} name={category.categoryName} /></td>
                    <td className="px-4 py-3 font-mono text-xs text-gray-700"><Highlight text={category.categoryCode} keyword={keyword} /></td>
                    <td className="px-4 py-3">
                      <div className={`flex items-start gap-1.5 ${category.parentId ? 'pl-5' : ''}`}>
                        {category.parentId && <CornerDownRight className="w-4 h-4 text-gray-300 mt-0.5 shrink-0" aria-hidden="true" />}
                        <div>
                          <button type="button" onClick={() => openDetail(category.categoryId)} className="font-medium text-gray-900 hover:text-primary-600 text-left"><Highlight text={category.categoryName} keyword={keyword} /></button>
                          <p className="text-xs text-gray-400"><Highlight text={category.slug} keyword={keyword} /></p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-gray-600">{category.parentName || '—'}</td>
                    <td className="px-4 py-3 text-right font-medium text-gray-900">{category.activeProductCount ?? 0}<span className="text-xs text-gray-400"> / {category.productCount ?? 0}</span></td>
                    <td className="px-4 py-3 text-right text-gray-700">{category.childCount ?? 0}</td>
                    <td className="px-4 py-3"><StatusBadge active={category.isActive} activeText="Đang hoạt động" inactiveText="Ngừng" /></td>
                    <td className="px-4 py-3 text-gray-500 text-xs">{formatDateTime(category.createdAt, { seconds: false })}</td>
                    <td className="px-4 py-3">
                      <div className="flex justify-end gap-1 text-gray-400">
                        <button type="button" onClick={() => openDetail(category.categoryId)} className="p-1.5 hover:text-primary-600" title="Xem chi tiết" aria-label={`Xem ${category.categoryName}`}><Eye className="w-4 h-4" /></button>
                        {!category.parentId && (
                          <button type="button" onClick={() => openForm(null, category.categoryId)} disabled={!category.isActive}
                            className="p-1.5 hover:text-primary-600 disabled:opacity-30 disabled:hover:text-gray-400"
                            title={category.isActive ? 'Thêm danh mục con' : 'Bật danh mục trước khi thêm danh mục con'}
                            aria-label={`Thêm danh mục con cho ${category.categoryName}`}>
                            <FolderPlus className="w-4 h-4" />
                          </button>
                        )}
                        <button type="button" onClick={() => openForm(category)} className="p-1.5 hover:text-primary-600" title="Sửa" aria-label={`Sửa ${category.categoryName}`}><Edit className="w-4 h-4" /></button>
                        <button type="button" onClick={() => toggleCategory(category)}
                          className={`p-1.5 ${category.isActive ? 'hover:text-red-600' : 'hover:text-green-600'}`}
                          title={category.isActive ? 'Tắt danh mục' : 'Bật danh mục'} aria-label={category.isActive ? `Tắt ${category.categoryName}` : `Bật ${category.categoryName}`}>
                          <Power className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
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

      <Modal open={Boolean(editing)} size="md" onClose={closeForm} closeDisabled={saving}
        title={editing?.category ? `Sửa danh mục ${editing.category.categoryCode}` : editing?.initial.parentId ? 'Thêm danh mục con' : 'Thêm danh mục'}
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
            <div>
              <span className="block font-medium text-gray-700 mb-1">Mã danh mục</span>
              <p className="font-mono text-gray-900">{editing.category?.categoryCode || 'Tự sinh khi lưu (DM0001, DM0002...)'}</p>
            </div>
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
            <label className="block">
              <span className="font-medium text-gray-700">Danh mục cha</span>
              <select value={editing.form.parentId} onChange={(event) => updateForm('parentId', event.target.value)}
                disabled={editedChildCount > 0} className={`${inputClass} mt-1 disabled:opacity-60`}>
                <option value="">-- Không có (cấp cao nhất) --</option>
                {parentOptions.map((option) => (
                  <option key={option.categoryId} value={option.categoryId}
                    disabled={parentMustBeActive && !option.isActive && String(option.categoryId) !== editing.form.parentId}>
                    {option.categoryCode} · {option.categoryName}{option.isActive ? '' : ' (ngừng)'}
                  </option>
                ))}
              </select>
              <span className="text-xs text-gray-400">
                {editedChildCount > 0
                  ? `Danh mục đang có ${editedChildCount} danh mục con nên luôn ở cấp cao nhất.`
                  : 'Danh mục có 2 cấp: chỉ chọn được danh mục cấp cao nhất làm danh mục cha.'}
              </span>
            </label>
            <ImageUploadField value={editing.form.imageUrl} onChange={(url) => updateForm('imageUrl', url)} folder="categories"
              label="Ảnh danh mục" required={!editing.category} error={formErrors.imageUrl} />
          </form>
        )}
      </Modal>

      <Drawer open={Boolean(detail)} onClose={() => setDetail(null)}
        title={detail?.category ? `${detail.category.categoryCode} · ${detail.category.categoryName}` : 'Danh mục'}
        badge={detail?.category && <StatusBadge active={detail.category.isActive} activeText="Đang hoạt động" inactiveText="Ngừng" />}
        actions={detail?.category && (
          <div className="flex gap-2">
            {!detail.category.parentId && detail.category.isActive && (
              <button type="button" onClick={() => openForm(null, detail.category.categoryId)} className="px-3 py-1.5 rounded-lg border border-gray-200 text-sm hover:bg-gray-50 inline-flex items-center gap-1">
                <FolderPlus className="w-4 h-4" /> Thêm danh mục con
              </button>
            )}
            <button type="button" onClick={() => openForm(detail.category)} className="px-3 py-1.5 rounded-lg border border-gray-200 text-sm hover:bg-gray-50 inline-flex items-center gap-1">
              <Edit className="w-4 h-4" /> Sửa
            </button>
          </div>
        )}>
        {detail?.loading ? <Loading text="Đang tải danh mục..." /> : detail?.category && (
          <>
            <div className="flex gap-4">
              <Thumb url={detail.category.imageUrl} name={detail.category.categoryName} size="w-28 h-28" />
              <DetailGrid rows={[
                ['Mã', <span key="code" className="font-mono">{detail.category.categoryCode}</span>],
                ['Slug', detail.category.slug],
                ['Danh mục cha', detail.category.parentName],
                ['Sản phẩm đang bán', `${detail.category.activeProductCount} / ${detail.category.productCount}`],
                ['Ngày tạo', formatDateTime(detail.category.createdAt, { seconds: false })],
                ['Cập nhật', formatDateTime(detail.category.updatedAt, { seconds: false })],
              ]} />
            </div>
            <section>
              <h3 className="font-semibold text-gray-900 mb-2">Danh mục con ({detail.children.length})</h3>
              {detail.children.length === 0 ? <p className="text-sm text-gray-500">Không có danh mục con.</p> : (
                <ul className="divide-y divide-gray-50 border border-gray-100 rounded-xl">
                  {detail.children.map((child) => (
                    <li key={child.categoryId} className="px-3 py-2 flex items-center gap-3 text-sm">
                      <Thumb url={child.imageUrl} name={child.categoryName} size="w-8 h-8" />
                      <span className="font-mono text-xs text-gray-500">{child.categoryCode}</span>
                      <button type="button" onClick={() => openDetail(child.categoryId)} className="flex-1 text-left font-medium hover:text-primary-600">{child.categoryName}</button>
                      <span className="text-xs text-gray-500">{child.activeProductCount} SP đang bán</span>
                      <StatusBadge active={child.isActive} activeText="Đang hoạt động" inactiveText="Ngừng" />
                    </li>
                  ))}
                </ul>
              )}
            </section>
            <section>
              <h3 className="font-semibold text-gray-900 mb-2">Sản phẩm thuộc danh mục <span className="font-normal text-gray-500 text-sm">(kể cả danh mục con)</span></h3>
              <CategoryProducts key={detail.category.categoryId} categoryId={detail.category.categoryId} />
            </section>
          </>
        )}
      </Drawer>
    </div>
  );
};

export default Categories;
