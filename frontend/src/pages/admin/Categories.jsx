import { useCallback, useEffect, useState } from 'react';
import { Plus, Search, Edit, EyeOff, Eye, FolderTree, RotateCw, Loader2, X } from 'lucide-react';
import { adminCategoryApi } from '../../services/adminApi';
import StatusBadge from '../../components/admin/StatusBadge';
import ConfirmDialog from '../../components/admin/ConfirmDialog';
import Notice from '../../components/admin/Notice';
import Loading from '../../components/shared/Loading';

const EMPTY_FORM = { categoryName: '', slug: '', parentId: '', isActive: true };
const inputClass = 'w-full px-4 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary-200';

const Categories = () => {
  const [keywordInput, setKeywordInput] = useState('');
  const [keyword, setKeyword] = useState('');
  const [status, setStatus] = useState('');
  const [categories, setCategories] = useState([]);
  const [allCategories, setAllCategories] = useState([]); // for the parent dropdown
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState(null);
  const [editing, setEditing] = useState(null); // { categoryId?, form }
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);
  const [pendingToggle, setPendingToggle] = useState(null);
  const [toggling, setToggling] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => setKeyword(keywordInput.trim()), 300);
    return () => clearTimeout(timer);
  }, [keywordInput]);

  const loadCategories = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [filtered, all] = await Promise.all([
        adminCategoryApi.getCategories({ keyword, status }),
        adminCategoryApi.getCategories(),
      ]);
      setCategories(filtered || []);
      setAllCategories(all || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [keyword, status]);

  useEffect(() => {
    loadCategories();
  }, [loadCategories]);

  const openCreate = () => {
    setFormError('');
    setEditing({ form: { ...EMPTY_FORM } });
  };

  const openEdit = (category) => {
    setFormError('');
    setEditing({
      categoryId: category.categoryId,
      form: {
        categoryName: category.categoryName,
        slug: category.slug,
        parentId: category.parentId ? String(category.parentId) : '',
        isActive: Boolean(category.isActive),
      },
    });
  };

  const updateForm = (name, value) => setEditing((previous) => ({ ...previous, form: { ...previous.form, [name]: value } }));

  const saveCategory = async (event) => {
    event.preventDefault();
    const { form, categoryId } = editing;
    if (!form.categoryName.trim()) {
      setFormError('Vui lòng nhập tên danh mục.');
      return;
    }
    if (form.slug && !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(form.slug)) {
      setFormError('Slug chỉ gồm chữ thường không dấu, số và dấu gạch ngang.');
      return;
    }
    const payload = {
      categoryName: form.categoryName.trim(),
      slug: form.slug.trim() || null,
      parentId: form.parentId ? Number(form.parentId) : null,
      isActive: form.isActive,
    };
    setSaving(true);
    setFormError('');
    try {
      if (categoryId) {
        await adminCategoryApi.updateCategory(categoryId, payload);
      } else {
        await adminCategoryApi.createCategory(payload);
      }
      setEditing(null);
      setNotice({ type: 'success', text: categoryId ? 'Đã cập nhật danh mục.' : 'Đã thêm danh mục.' });
      loadCategories();
    } catch (err) {
      setFormError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const confirmToggle = async () => {
    const nextActive = !pendingToggle.isActive;
    setToggling(true);
    try {
      await adminCategoryApi.updateCategoryStatus(pendingToggle.categoryId, nextActive);
      setNotice({ type: 'success', text: `${nextActive ? 'Đã hiện' : 'Đã ẩn'} danh mục "${pendingToggle.categoryName}".` });
      loadCategories();
    } catch (err) {
      setNotice({ type: 'error', text: err.message });
    } finally {
      setToggling(false);
      setPendingToggle(null);
    }
  };

  // A category cannot be its own parent.
  const parentOptions = allCategories.filter((category) => category.categoryId !== editing?.categoryId);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h2 className="text-xl font-bold text-gray-900">Danh mục sản phẩm</h2>
          <p className="text-sm text-gray-500">Ẩn danh mục sẽ ẩn luôn các sản phẩm thuộc danh mục đó khỏi cửa hàng.</p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="px-4 py-2 bg-primary-600 text-white rounded-xl text-sm font-medium flex items-center gap-2 hover:bg-primary-700 shadow-sm"
        >
          <Plus className="w-4 h-4" /> Thêm danh mục
        </button>
      </div>

      <Notice notice={notice} onClose={() => setNotice(null)} />

      <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-4 flex flex-col sm:flex-row gap-3 justify-between">
        <div className="relative w-full sm:w-80">
          <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            value={keywordInput}
            onChange={(event) => setKeywordInput(event.target.value)}
            placeholder="Tìm theo tên hoặc slug..."
            className="w-full pl-10 pr-4 py-2 bg-gray-50 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary-200"
          />
        </div>
        <select
          value={status}
          onChange={(event) => setStatus(event.target.value)}
          className="bg-white border border-gray-200 rounded-xl px-4 py-2 text-sm"
          aria-label="Lọc theo trạng thái"
        >
          <option value="">Tất cả trạng thái</option>
          <option value="active">Đang hiển thị</option>
          <option value="inactive">Đã ẩn</option>
        </select>
      </div>

      <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
        {loading ? (
          <Loading text="Đang tải danh mục..." />
        ) : error ? (
          <div className="p-10 text-center">
            <p className="text-red-600 text-sm mb-4">Không tải được danh mục: {error}</p>
            <button type="button" onClick={loadCategories} className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-gray-900 text-white text-sm">
              <RotateCw className="w-4 h-4" /> Thử lại
            </button>
          </div>
        ) : categories.length === 0 ? (
          <div className="p-12 text-center text-gray-500">
            <FolderTree className="w-10 h-10 mx-auto mb-3 text-gray-300" />
            <p className="font-medium text-gray-700">Không có danh mục phù hợp</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm whitespace-nowrap">
              <thead className="bg-gray-50 text-gray-500">
                <tr>
                  <th className="px-6 py-4 font-medium">Tên danh mục</th>
                  <th className="px-6 py-4 font-medium">Slug</th>
                  <th className="px-6 py-4 font-medium">Danh mục cha</th>
                  <th className="px-6 py-4 font-medium">Số sản phẩm</th>
                  <th className="px-6 py-4 font-medium">Trạng thái</th>
                  <th className="px-6 py-4 font-medium text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {categories.map((category) => (
                  <tr key={category.categoryId} className="hover:bg-gray-50">
                    <td className="px-6 py-4 font-medium text-gray-900">{category.categoryName}</td>
                    <td className="px-6 py-4 text-gray-500">{category.slug}</td>
                    <td className="px-6 py-4 text-gray-600">{category.parentName || '—'}</td>
                    <td className="px-6 py-4 text-gray-900">{category.productCount ?? 0}</td>
                    <td className="px-6 py-4">
                      <StatusBadge active={category.isActive} activeText="Đang hiển thị" />
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex justify-end gap-2 text-gray-400">
                        <button type="button" onClick={() => openEdit(category)} className="p-1 hover:text-primary-600" title="Sửa" aria-label={`Sửa ${category.categoryName}`}>
                          <Edit className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setPendingToggle(category)}
                          className={`p-1 ${category.isActive ? 'hover:text-red-600' : 'hover:text-green-600'}`}
                          title={category.isActive ? 'Ẩn danh mục' : 'Hiện danh mục'}
                          aria-label={category.isActive ? `Ẩn ${category.categoryName}` : `Hiện ${category.categoryName}`}
                        >
                          {category.isActive ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {editing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-gray-900/50" onClick={() => !saving && setEditing(null)} />
          <div role="dialog" aria-modal="true" className="relative bg-white rounded-2xl shadow-xl w-full max-w-md p-6">
            <div className="flex items-center justify-between mb-5">
              <h3 className="text-lg font-semibold text-gray-900">{editing.categoryId ? 'Sửa danh mục' : 'Thêm danh mục'}</h3>
              <button type="button" onClick={() => setEditing(null)} className="text-gray-400 hover:text-gray-600" aria-label="Đóng">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={saveCategory} noValidate className="space-y-4">
              {formError && <p className="text-sm text-red-600 bg-red-50 rounded-lg p-2">{formError}</p>}
              <label className="block text-sm">
                <span className="font-medium text-gray-700">Tên danh mục *</span>
                <input value={editing.form.categoryName} onChange={(e) => updateForm('categoryName', e.target.value)} className={`${inputClass} mt-1`} />
              </label>
              <label className="block text-sm">
                <span className="font-medium text-gray-700">Slug</span>
                <input value={editing.form.slug} onChange={(e) => updateForm('slug', e.target.value)} className={`${inputClass} mt-1`} placeholder="Để trống để tự tạo" />
              </label>
              <label className="block text-sm">
                <span className="font-medium text-gray-700">Danh mục cha</span>
                <select value={editing.form.parentId} onChange={(e) => updateForm('parentId', e.target.value)} className={`${inputClass} mt-1`}>
                  <option value="">-- Không có --</option>
                  {parentOptions.map((category) => (
                    <option key={category.categoryId} value={category.categoryId}>{category.categoryName}</option>
                  ))}
                </select>
              </label>
              <label className="flex items-center gap-2 text-sm text-gray-700">
                <input type="checkbox" checked={editing.form.isActive} onChange={(e) => updateForm('isActive', e.target.checked)} className="rounded text-primary-500" />
                Hiển thị trên cửa hàng
              </label>
              <div className="flex justify-end gap-3 pt-2">
                <button type="button" onClick={() => setEditing(null)} disabled={saving} className="px-4 py-2 rounded-xl border border-gray-200 text-sm text-gray-600">Hủy</button>
                <button type="submit" disabled={saving} className="px-4 py-2 rounded-xl bg-primary-600 text-white text-sm font-medium flex items-center gap-2 disabled:opacity-60">
                  {saving && <Loader2 className="w-4 h-4 animate-spin" />} Lưu
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(pendingToggle)}
        title={pendingToggle?.isActive ? 'Ẩn danh mục?' : 'Hiện danh mục?'}
        message={pendingToggle?.isActive
          ? `Danh mục "${pendingToggle?.categoryName}" và ${pendingToggle?.productCount ?? 0} sản phẩm thuộc danh mục sẽ không hiển thị trên cửa hàng. Dữ liệu vẫn được giữ nguyên.`
          : `Danh mục "${pendingToggle?.categoryName}" sẽ hiển thị lại trên cửa hàng.`}
        confirmText={pendingToggle?.isActive ? 'Ẩn danh mục' : 'Hiện danh mục'}
        danger={pendingToggle?.isActive}
        loading={toggling}
        onConfirm={confirmToggle}
        onCancel={() => setPendingToggle(null)}
      />
    </div>
  );
};

export default Categories;
