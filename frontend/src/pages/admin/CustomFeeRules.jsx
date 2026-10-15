import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Info, Loader2, Pencil } from 'lucide-react';
import { adminCustomRequestApi } from '../../services/customRequestApi';
import { MoneyInput } from '../../components/ui/NumberInput';
import useToast from '../../hooks/useToast';
import useUnsavedChanges, { isDirty } from '../../hooks/useUnsavedChanges';
import { CHECK_FIELDS_MESSAGE } from '../../services/apiClient';
import Loading from '../../components/shared/Loading';
import ErrorState from '../../components/shared/ErrorState';
import MoneyText from '../../components/shared/MoneyText';
import { formatDateTime } from '../../utils/formatDate';

const MAX_FEE = 10000000;

const toDraft = (rule) => ({
  ruleName: rule.ruleName,
  feeAmount: Math.round(Number(rule.feeAmount || 0)),
  isActive: Boolean(rule.isActive),
});

const validate = (draft) => {
  const errors = {};
  if (!draft.ruleName.trim()) errors.ruleName = 'Vui lòng nhập tên loại phí';
  else if (draft.ruleName.trim().length > 100) errors.ruleName = 'Tên loại phí tối đa 100 ký tự';
  const fee = draft.feeAmount;
  if (fee === null || fee === undefined) errors.feeAmount = 'Vui lòng nhập mức phí';
  else if (fee < 0) errors.feeAmount = 'Mức phí không được âm';
  else if (fee > MAX_FEE) errors.feeAmount = 'Mức phí tối đa 10.000.000 ₫';
  return errors;
};

/** /admin/custom/fee-rules — custom fee table (6.2), admin. */
const CustomFeeRules = () => {
  const [rules, setRules] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [editingId, setEditingId] = useState(null);
  const [draft, setDraft] = useState(null);
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const toast = useToast();
  const editedRule = rules.find((rule) => rule.ruleId === editingId);
  const { guardClose, release } = useUnsavedChanges(Boolean(editedRule) && isDirty(draft, toDraft(editedRule)));

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setRules((await adminCustomRequestApi.getFeeRules()) || []);
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const startEdit = (rule) => {
    setEditingId(rule.ruleId);
    setDraft(toDraft(rule));
    setErrors({});
  };

  const closeEdit = () => {
    setEditingId(null);
    setDraft(null);
    setErrors({});
  };
  const cancelEdit = guardClose(closeEdit);

  const save = async (rule) => {
    const found = validate(draft);
    setErrors(found);
    if (Object.keys(found).length) {
      toast.error(CHECK_FIELDS_MESSAGE);
      return;
    }
    setSaving(true);
    try {
      const updated = await adminCustomRequestApi.updateFeeRule(rule.ruleId, {
        ruleName: draft.ruleName.trim(),
        feeAmount: draft.feeAmount,
        isActive: draft.isActive,
      });
      setRules((current) => current.map((item) => (item.ruleId === updated.ruleId ? updated : item)));
      toast.success(`Đã lưu loại phí ${updated.ruleKey} "${updated.ruleName}"`);
      release();
      closeEdit();
    } catch (err) {
      // apiClient showed the error; field errors also go under their fields
      setErrors(Object.fromEntries((err.fieldErrors || []).map((item) => [item.field, item.message])));
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <Loading text="Đang tải bảng phí..." />;
  if (error) return <ErrorState title="Không tải được bảng phí" message={error.message} onRetry={load} />;

  return (
    <div className="space-y-5 max-w-5xl">
      <div>
        <Link to="/admin/custom" className="inline-flex items-center gap-1.5 text-sm text-gray-500 hover:text-primary-600 mb-2">
          <ArrowLeft className="w-4 h-4" /> Yêu cầu Custom
        </Link>
        <h2 className="text-xl font-bold text-gray-900">Bảng phí custom</h2>
        <p className="flex items-start gap-2 text-sm text-sky-800 bg-sky-50 rounded-xl px-3 py-2 mt-3">
          <Info className="w-4 h-4 mt-0.5 shrink-0" />
          Thay đổi chỉ áp dụng cho yêu cầu mới hoặc yêu cầu được gửi lại. Các yêu cầu đã gửi giữ nguyên phí dự kiến; phí chốt do nhân viên nhập khi duyệt.
        </p>
      </div>

      <div className="bg-white rounded-2xl border border-gray-100 overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-gray-50 text-gray-500 text-left">
            <tr>
              <th className="px-4 py-3 font-medium">Mã</th>
              <th className="px-4 py-3 font-medium">Tên loại phí</th>
              <th className="px-4 py-3 font-medium text-right">Mức phí</th>
              <th className="px-4 py-3 font-medium">Trạng thái</th>
              <th className="px-4 py-3 font-medium">Cập nhật</th>
              <th className="px-4 py-3" />
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-50">
            {rules.map((rule) => {
              const editing = editingId === rule.ruleId;
              return (
                <tr key={rule.ruleId} className={editing ? 'bg-primary-50/40 align-top' : 'align-middle'}>
                  <td className="px-4 py-3 font-mono text-xs text-gray-500">{rule.ruleKey}</td>
                  <td className="px-4 py-3">
                    {editing ? (
                      <>
                        <input value={draft.ruleName} maxLength={100} aria-label="Tên loại phí"
                          onChange={(event) => setDraft({ ...draft, ruleName: event.target.value })}
                          className="w-full px-3 py-1.5 border border-gray-200 rounded-lg" />
                        {errors.ruleName && <p className="text-xs text-red-600 mt-1">{errors.ruleName}</p>}
                      </>
                    ) : <span className="font-medium text-gray-900">{rule.ruleName}</span>}
                  </td>
                  <td className="px-4 py-3 text-right">
                    {editing ? (
                      <>
                        <MoneyInput aria-label="Mức phí" value={draft.feeAmount} onValueChange={(value) => setDraft({ ...draft, feeAmount: value })}
                          min={0} max={MAX_FEE} allowEmpty={false} label="Mức phí" messages={{ max: 'Mức phí tối đa 10.000.000 ₫' }}
                          error={errors.feeAmount} wrapperClassName="inline-block text-left"
                          className="w-40 px-3 py-1.5 border border-gray-200 rounded-lg text-right" />
                      </>
                    ) : <MoneyText value={rule.feeAmount} className="font-semibold text-gray-900" />}
                  </td>
                  <td className="px-4 py-3">
                    {editing ? (
                      <label className="inline-flex items-center gap-2">
                        <input type="checkbox" checked={draft.isActive} onChange={(event) => setDraft({ ...draft, isActive: event.target.checked })}
                          className="rounded text-primary-600" />
                        Đang áp dụng
                      </label>
                    ) : (
                      <span className={`px-2.5 py-1 rounded-full text-xs font-semibold ${rule.isActive ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-500'}`}>
                        {rule.isActive ? 'Đang áp dụng' : 'Tạm tắt'}
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-xs text-gray-500 whitespace-nowrap">{formatDateTime(rule.updatedAt)}</td>
                  <td className="px-4 py-3 text-right whitespace-nowrap">
                    {editing ? (
                      <div className="inline-flex gap-2">
                        <button type="button" onClick={cancelEdit} disabled={saving} className="px-3 py-1.5 rounded-lg border border-gray-200 text-xs">Hủy</button>
                        <button type="button" onClick={() => save(rule)} disabled={saving}
                          className="px-3 py-1.5 rounded-lg bg-primary-600 text-white text-xs font-semibold inline-flex items-center gap-1 disabled:opacity-60">
                          {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />} Lưu
                        </button>
                      </div>
                    ) : (
                      <button type="button" onClick={() => startEdit(rule)} disabled={editingId !== null}
                        className="inline-flex items-center gap-1 text-xs font-medium text-primary-600 hover:underline disabled:opacity-40 disabled:no-underline">
                        <Pencil className="w-3.5 h-3.5" /> Sửa
                      </button>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export default CustomFeeRules;
