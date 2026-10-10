import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Plus, Search, Edit, Eye, Power, FolderTree, ImageOff, Loader2 } from 'lucide-react';
import { adminCategoryApi, adminProductApi } from '../../services/adminApi';
import { assetUrl } from '../../services/apiClient';
import StatusBadge from '../../components/admin/StatusBadge';
import ConfirmDialog from '../../components/admin/ConfirmDialog';
import Notice from '../../components/admin/Notice';
import Drawer, { DetailGrid } from '../../components/admin/Drawer';
import ImageUploadField from '../../components/admin/ImageUploadField';
import Modal from '../../components/ui/Modal';
import Loading from '../../components/shared/Loading';
import ErrorState from '../../components/shared/ErrorState';
import Pagination from '../../components/shared/Pagination';
import SortHeader from '../../components/shared/SortHeader';
import useListParams, { useDebouncedSearch } from '../../hooks/useListParams';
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

/** Ids of the category and every category below it (they cannot become its parent: no loop). */
const descendantsOf = (categoryId, options) => {
  const result = new Set([categoryId]);
  let added = true;
  while (added) {
    added = false;
    options.forEach((option) => {
      if (option.parentId && result.has(option.parentId) && !result.has(option.categoryId)) {
        result.add(option.categoryId);
        added = true;
      }
    });
  }
  return result;
};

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
  const { params, page, size, setParams, setPage, setSize } = useListParams({ keyword: '', status: '', parentId: '', sort: '' });
  const applyKeyword = useCallback((keyword) => setParams({ keyword }), [setParams]);
  const [keywordInput, setKeywordInput] = useDebouncedSearch(params.keyword, applyKeyword);
  const [result, setResult] = useState(null);
  const [options, setOptions] = useState([]); // every category, for the parent drop-downs
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState(null);
  const [editing, setEditing] = useState(null); // { category?, form }
  const [formErrors, setFormErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [pendingToggle, setPendingToggle] = useState(null);
  const [toggling, setToggling] = useState(false);
  const [detail, setDetail] = useState(null); // { category, children } | { loading }

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [list, all] = await Promise.all([
        adminCategoryApi.getCategories({ ...params, page, size }),
        adminCategoryApi.getOptions(),
      ]);
      setResult(list);
      setOptions(all || []);
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, [params, page, size]);

  useEffect(() => {
    load();
  }, [load]);

  const openDetail = async (categoryId) => {
    setDetail({ loading: true });
    try {
      setDetail(await adminCategoryApi.getCategory(categoryId));
    } catch (err) {
      setDetail(null);
      setNotice({ type: 'error', text: err.message });
    }
  };

  const openForm = (category) => {
    setFormErrors({});
    setEditing(category
      ? { category, form: { categoryName: category.categoryName, slug: category.slug, parentId: category.parentId ? String(category.parentId) : '', imageUrl: category.imageUrl || '' } }
      : { form: { ...EMPTY_FORM } });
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
    if (form.slug && !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(form.slug)) errors.slug = 'Slug chỉ gồm chữ thường không dấu, số và dấu gạch ngang';
    if (!category && !form.imageUrl) errors.imageUrl = 'Vui lòng chọn ảnh cho danh mục';
    const duplicate = options.find((option) => option.categoryName.trim().toLowerCase() === form.categoryName.trim().toLowerCase()
      && option.categoryId !== category?.categoryId);
    if (duplicate) errors.categoryName = `Danh mục "${duplicate.categoryName}" đã tồn tại`;
    setFormErrors(errors);
    if (Object.keys(errors).length) return;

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
      setEditing(null);
      setNotice({ type: 'success', text: category ? `Đã cập nhật danh mục ${saved.categoryCode}.` : `Đã thêm danh mục ${saved.categoryCode} "${saved.categoryName}".` });
      load();
      if (detail?.category?.categoryId === saved.categoryId) openDetail(saved.categoryId);
    } catch (err) {
      setFormErrors({ form: err.message });
    } finally {
      setSaving(false);
    }
  };

  const confirmToggle = async () => {
    const nextActive = !pendingToggle.isActive;
    setToggling(true);
    try {
      await adminCategoryApi.updateCategoryStatus(pendingToggle.categoryId, nextActive);
      setNotice({ type: 'success', text: `${nextActive ? 'Đã bật' : 'Đã tắt'} danh mục ${pendingToggle.categoryCode} "${pendingToggle.categoryName}".` });
      load();
      if (detail?.category?.categoryId === pendingToggle.categoryId) openDetail(pendingToggle.categoryId);
    } catch (err) {
      setNotice({ type: 'error', text: err.message });
    } finally {
      setToggling(false);
      setPendingToggle(null);
    }
  };

  const parentOptions = useMemo(() => {
    if (!editing?.category) return options;
    const excluded = descendantsOf(editing.category.categoryId, options);
    return options.filter((option) => !excluded.has(option.categoryId));
  }, [editing, options]);

  const toggleBlocked = (() => {
    if (!pendingToggle) return null;
    if (pendingToggle.isActive) {
      const reasons = [];
      if (pendingToggle.activeProductCount > 0) reasons.push(`${pendingToggle.activeProductCount} sản phẩm đang bán`);
      if (pendingToggle.activeChildCount > 0) reasons.push(`${pendingToggle.activeChildCount} danh mục con đang hoạt động`);
      return reasons.length ? `Chưa tắt được: còn ${reasons.join(' và ')}. Hãy chuyển hoặc ngừng chúng trước.` : null;
    }
    const parent = options.find((option) => option.categoryId === pendingToggle.parentId);
    return parent && !parent.isActive ? `Hãy bật danh mục cha "${parent.categoryName}" trước.` : null;
  })();
  const items = result?.items || [];
  const toggleMessage = pendingToggle && (pendingToggle.isActive
    ? `Danh mục "${pendingToggle.categoryName}" sẽ bị ẩn khỏi cửa hàng. Chỉ tắt được khi không còn sản phẩm đang bán (hiện có ${pendingToggle.activeProductCount ?? 0}) và không còn danh mục con đang hoạt động (hiện có ${pendingToggle.activeChildCount ?? 0}).`
    : `Danh mục "${pendingToggle.categoryName}" sẽ hiển thị lại trên cửa hàng.`);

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

      <Notice notice={notice} onClose={() => setNotice(null)} />

      <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-4 flex flex-col lg:flex-row gap-3 justify-between">
        <div className="relative w-full lg:w-96">
          <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input type="search" value={keywordInput} onChange={(event) => setKeywordInput(event.target.value)} placeholder="Tìm theo mã, tên hoặc slug..."
            aria-label="Tìm danh mục" className="w-full pl-10 pr-4 py-2 bg-gray-50 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary-200" />
        </div>
        <div className="flex flex-wrap gap-3">
          <select value={params.parentId} onChange={(event) => setParams({ parentId: event.target.value })} className={selectClass} aria-label="Lọc theo danh mục cha">
            <option value="">Mọi danh mục cha</option>
            <option value="0">Danh mục cấp cao nhất</option>
            {options.filter((option) => options.some((child) => child.parentId === option.categoryId)).map((option) => (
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
          <div className="p-12 text-center text-gray-500">
            <FolderTree className="w-10 h-10 mx-auto mb-3 text-gray-300" />
            <p className="font-medium text-gray-700">Không có danh mục phù hợp</p>
          </div>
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
                  <tr key={category.categoryId} className="hover:bg-gray-50">
                    <td className="px-4 py-3"><Thumb url={category.imageUrl} name={category.categoryName} /></td>
                    <td className="px-4 py-3 font-mono text-xs text-gray-700">{category.categoryCode}</td>
                    <td className="px-4 py-3">
                      <button type="button" onClick={() => openDetail(category.categoryId)} className="font-medium text-gray-900 hover:text-primary-600 text-left">{category.categoryName}</button>
                      <p className="text-xs text-gray-400">{category.slug}</p>
                    </td>
                    <td className="px-4 py-3 text-gray-600">{category.parentName || '—'}</td>
                    <td className="px-4 py-3 text-right font-medium text-gray-900">{category.activeProductCount ?? 0}<span className="text-xs text-gray-400"> / {category.productCount ?? 0}</span></td>
                    <td className="px-4 py-3 text-right text-gray-700">{category.childCount ?? 0}</td>
                    <td className="px-4 py-3"><StatusBadge active={category.isActive} activeText="Đang hoạt động" inactiveText="Ngừng" /></td>
                    <td className="px-4 py-3 text-gray-500 text-xs">{formatDateTime(category.createdAt, { seconds: false })}</td>
                    <td className="px-4 py-3">
                      <div className="flex justify-end gap-1 text-gray-400">
                        <button type="button" onClick={() => openDetail(category.categoryId)} className="p-1.5 hover:text-primary-600" title="Xem chi tiết" aria-label={`Xem ${category.categoryName}`}><Eye className="w-4 h-4" /></button>
                        <button type="button" onClick={() => openForm(category)} className="p-1.5 hover:text-primary-600" title="Sửa" aria-label={`Sửa ${category.categoryName}`}><Edit className="w-4 h-4" /></button>
                        <button type="button" onClick={() => setPendingToggle(category)}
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

      <Modal open={Boolean(editing)} size="md" onClose={() => setEditing(null)} closeDisabled={saving}
        title={editing?.category ? `Sửa danh mục ${editing.category.categoryCode}` : 'Thêm danh mục'}
        footer={(
          <>
            <button type="button" onClick={() => setEditing(null)} disabled={saving} className="px-4 py-2 rounded-xl border border-gray-200 text-sm text-gray-600">Hủy</button>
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
              <input value={editing.form.slug} maxLength={100} onChange={(event) => updateForm('slug', event.target.value)} className={`${inputClass} mt-1`} placeholder="Để trống để tự tạo từ tên" />
              {formErrors.slug && <span className="text-xs text-red-600">{formErrors.slug}</span>}
            </label>
            <label className="block">
              <span className="font-medium text-gray-700">Danh mục cha</span>
              <select value={editing.form.parentId} onChange={(event) => updateForm('parentId', event.target.value)} className={`${inputClass} mt-1`}>
                <option value="">-- Không có (cấp cao nhất) --</option>
                {parentOptions.map((option) => (
                  <option key={option.categoryId} value={option.categoryId}>{option.categoryCode} · {option.categoryName}{option.isActive ? '' : ' (ngừng)'}</option>
                ))}
              </select>
              {editing.category && <span className="text-xs text-gray-400">Không chọn được chính nó hoặc danh mục con của nó.</span>}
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
          <button type="button" onClick={() => openForm(detail.category)} className="px-3 py-1.5 rounded-lg border border-gray-200 text-sm hover:bg-gray-50 inline-flex items-center gap-1">
            <Edit className="w-4 h-4" /> Sửa
          </button>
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

      <ConfirmDialog
        open={Boolean(pendingToggle)}
        title={pendingToggle?.isActive ? 'Tắt danh mục?' : 'Bật danh mục?'}
        message={toggleMessage}
        confirmText={pendingToggle?.isActive ? 'Tắt danh mục' : 'Bật danh mục'}
        danger={pendingToggle?.isActive}
        blocked={toggleBlocked}
        loading={toggling}
        onConfirm={confirmToggle}
        onCancel={() => setPendingToggle(null)}
      />
    </div>
  );
};

export default Categories;
