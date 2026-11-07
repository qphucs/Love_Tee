import { CalendarDays, Palette, Ruler, Shirt, Sparkles } from 'lucide-react';
import { Badge } from '../ui';
import { assetUrl } from '../../services/apiClient';
import { STATUS_BADGE, STYLE_OPTIONS, optionLabel, quantityText } from '../../utils/customInquiry';
import { formatDate } from '../../utils/formatDate';

export const InquiryStatusBadge = ({ status, size = 'md' }) => {
  const badge = STATUS_BADGE[status] || { label: status, variant: 'neutral' };
  return <Badge variant={badge.variant} size={size}>{badge.label}</Badge>;
};

const Row = ({ icon: Icon, label, children }) => (
  <div className="flex items-start gap-2.5 text-sm">
    <Icon className="w-4 h-4 mt-0.5 text-warm-400 shrink-0" aria-hidden="true" />
    <span className="text-warm-500 w-28 shrink-0">{label}</span>
    <span className="text-ink font-medium min-w-0 break-words">{children}</span>
  </div>
);

/** Quick choices, chosen sample, description and note of an inquiry (customer detail and admin panel). */
const InquiryInfo = ({ inquiry }) => (
  <div className="space-y-5">
    <div className="grid gap-2.5">
      <Row icon={Shirt} label="Số lượng">{quantityText(inquiry.quantityType, inquiry.groupSize)}</Row>
      {inquiry.sizes && <Row icon={Ruler} label="Size">{inquiry.sizes}</Row>}
      {inquiry.shirtColor && <Row icon={Palette} label="Màu áo">{inquiry.shirtColor}</Row>}
      {inquiry.customStyle && <Row icon={Sparkles} label="Kiểu">{optionLabel(STYLE_OPTIONS, inquiry.customStyle)}</Row>}
      {inquiry.neededBy && <Row icon={CalendarDays} label="Cần nhận trước">{formatDate(inquiry.neededBy)}</Row>}
    </div>

    {inquiry.sampleTitle && (
      <div className="flex items-center gap-3 rounded-[14px] bg-warm-50 p-2.5">
        {inquiry.sampleImageUrl && (
          <img src={assetUrl(inquiry.sampleImageUrl)} alt="" className="w-14 h-14 rounded-[10px] object-cover" />
        )}
        <div className="text-sm">
          <p className="text-warm-500">Muốn giống mẫu</p>
          <p className="font-semibold text-ink">{inquiry.sampleTitle}</p>
        </div>
      </div>
    )}

    <div>
      <p className="text-xs font-semibold uppercase tracking-wider text-warm-500 mb-1.5">Yêu cầu thiết kế</p>
      <p className="text-sm text-ink whitespace-pre-line break-words">{inquiry.description}</p>
    </div>
    {inquiry.note && (
      <div>
        <p className="text-xs font-semibold uppercase tracking-wider text-warm-500 mb-1.5">Ghi chú</p>
        <p className="text-sm text-ink whitespace-pre-line break-words">{inquiry.note}</p>
      </div>
    )}
  </div>
);

export default InquiryInfo;
