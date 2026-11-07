import { useCallback, useEffect, useState } from 'react';
import { Edit, Images, Plus } from 'lucide-react';
import { Badge, Button, Card, Input, Modal, Switch } from '../../components/ui';
import ImageUploadField from '../../components/admin/ImageUploadField';
import ErrorState from '../../components/shared/ErrorState';
import Loading from '../../components/shared/Loading';
import NoResults from '../../components/shared/NoResults';
import useToast from '../../hooks/useToast';
import { assetUrl } from '../../services/apiClient';
import { adminCustomInquiryApi } from '../../services/customInquiryApi';

const EMPTY = { title: '', imageUrl: '', displayOrder: 0, isActive: true };

/** /admin/custom/samples — "Mẫu khách đã làm" shown on the custom page: add, edit, show / hide (never deleted). */
const CustomSamples = () => {
  const [samples, setSamples] = useState(null);
  const [error, setError] = useState(null);
  const [editing, setEditing] = useState(null); // { sampleId?, ...form }
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const toast = useToast();

  const load = useCallback(() => adminCustomInquiryApi.getSamples()
    .then((data) => { setSamples(data); setError(null); })
    .catch(setError), []);
  useEffect(() => { load(); }, [load]);

  const open = (sample) => {
    setErrors({});
    setEditing(sample ? { ...sample } : { ...EMPTY, displayOrder: (samples?.length || 0) + 1 });
  };

  const save = async () => {
    const found = {};
    if (!editing.title.trim()) found.title = 'Vui lòng nhập tên mẫu';
    if (!editing.imageUrl) found.imageUrl = 'Vui lòng tải ảnh mẫu';
    setErrors(found);
    if (Object.keys(found).length) return;
    setSaving(true);
    try {
      const body = { title: editing.title.trim(), imageUrl: editing.imageUrl, displayOrder: Number(editing.displayOrder) || 0, isActive: editing.isActive };
      if (editing.sampleId) await adminCustomInquiryApi.updateSample(editing.sampleId, body);
      else await adminCustomInquiryApi.createSample(body);
      toast.success(editing.sampleId ? 'Đã cập nhật mẫu' : 'Đã thêm mẫu');
      setEditing(null);
      load();
    } catch (err) {
      setErrors(Object.fromEntries((err.fieldErrors || []).map(({ field, message }) => [field, message])));
    } finally {
      setSaving(false);
    }
  };

  const toggle = async (sample) => {
    await adminCustomInquiryApi.updateSample(sample.sampleId, { ...sample, isActive: !sample.isActive });
    toast.success(sample.isActive ? `Đã ẩn "${sample.title}"` : `Đã hiện "${sample.title}"`);
    load();
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-ink">Mẫu khách đã làm</h2>
          <p className="text-sm text-warm-500 mt-1">Hiện ở trang Áo custom; khách bấm "Tôi muốn giống mẫu này" để gắn mẫu vào yêu cầu. Mẫu ẩn không hiện cho khách.</p>
        </div>
        <Button icon={Plus} onClick={() => open(null)}>Thêm mẫu</Button>
      </div>

      {error ? <ErrorState title="Không tải được mẫu" message={error.message} onRetry={load} />
        : !samples ? <Loading text="Đang tải mẫu..." />
          : samples.length === 0 ? (
            <Card><NoResults icon={Images} emptyText="Chưa có mẫu nào. Thêm vài ảnh áo khách đã làm để gợi ý cho khách mới." /></Card>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
              {samples.map((sample) => (
                <Card key={sample.sampleId} className={`overflow-hidden ${sample.isActive ? '' : 'opacity-60'}`}>
                  <img src={assetUrl(sample.imageUrl)} alt={sample.title} className="w-full aspect-square object-cover" />
                  <div className="p-3 space-y-2">
                    <p className="text-sm font-semibold text-ink line-clamp-2 min-h-10">{sample.title}</p>
                    <div className="flex items-center gap-2 text-xs text-warm-500">
                      <span>Thứ tự {sample.displayOrder}</span>
                      <Badge size="sm" variant={sample.isActive ? 'success' : 'neutral'}>{sample.isActive ? 'Đang hiện' : 'Đang ẩn'}</Badge>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <Switch checked={sample.isActive} onChange={() => toggle(sample)} aria-label={sample.isActive ? 'Ẩn mẫu' : 'Hiện mẫu'} />
                      <Button size="sm" variant="outline" icon={Edit} onClick={() => open(sample)}>Sửa</Button>
                    </div>
                  </div>
                </Card>
              ))}
            </div>
          )}

      <Modal open={Boolean(editing)} title={editing?.sampleId ? 'Sửa mẫu' : 'Thêm mẫu'} onClose={() => !saving && setEditing(null)}
        closeDisabled={saving}
        footer={(
          <>
            <Button variant="secondary" onClick={() => setEditing(null)} disabled={saving}>Hủy</Button>
            <Button onClick={save} loading={saving}>Lưu</Button>
          </>
        )}>
        {editing && (
          <div className="space-y-4">
            <ImageUploadField label="Ảnh mẫu" required folder="custom-samples" value={editing.imageUrl}
              onChange={(imageUrl) => setEditing((current) => ({ ...current, imageUrl }))} error={errors.imageUrl} />
            <Input label="Tên mẫu" required maxLength={150} value={editing.title} placeholder="Áo đôi in chữ ký 2 bạn"
              onChange={(event) => setEditing((current) => ({ ...current, title: event.target.value }))} error={errors.title} />
            <Input label="Thứ tự hiển thị" type="number" min={0} value={editing.displayOrder} helperText="Số nhỏ hiện trước"
              onChange={(event) => setEditing((current) => ({ ...current, displayOrder: event.target.value }))} error={errors.displayOrder} />
            <Switch label="Hiện trên trang Áo custom" checked={editing.isActive}
              onChange={(isActive) => setEditing((current) => ({ ...current, isActive }))} />
          </div>
        )}
      </Modal>
    </div>
  );
};

export default CustomSamples;
