import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, CheckCircle2, Clock, MessageCircle, Phone, XCircle } from 'lucide-react';
import { Card, Skeleton } from '../../components/ui';
import EmptyState from '../../components/shared/EmptyState';
import ErrorState from '../../components/shared/ErrorState';
import InquiryImages from '../../components/custom-inquiry/InquiryImages';
import InquiryInfo, { InquiryStatusBadge } from '../../components/custom-inquiry/InquiryInfo';
import { customInquiryApi } from '../../services/customInquiryApi';
import { DEFAULT_HOTLINE, formatPhone, telLink, zaloLink } from '../../utils/customInquiry';
import { formatDateTime } from '../../utils/formatDate';

const HotlineLinks = ({ hotline }) => (
  <span className="inline-flex flex-wrap gap-2 mt-3">
    <a href={telLink(hotline)} className="inline-flex items-center gap-1.5 h-10 px-3 rounded-[12px] bg-white text-sm font-bold text-ink">
      <Phone className="w-4 h-4" /> {formatPhone(hotline)}
    </a>
    <a href={zaloLink(hotline)} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 h-10 px-3 rounded-[12px] bg-white text-sm font-bold text-ink">
      <MessageCircle className="w-4 h-4" /> Zalo
    </a>
  </span>
);

/** What happens next, in the words of the notification the customer received. */
const StatusPanel = ({ inquiry, hotline }) => {
  if (inquiry.status === 'accepted') {
    return (
      <div className="rounded-[18px] bg-success-50 p-5 text-success-800">
        <p className="font-bold flex items-center gap-2"><CheckCircle2 className="w-5 h-5" /> Yêu cầu đã được tiếp nhận</p>
        <p className="text-sm mt-2">
          Cảm ơn bạn đã tin chọn LoveTee! Chúng tôi sẽ liên hệ với bạn qua số {formatPhone(inquiry.contactPhone)} (gọi điện hoặc Zalo)
          để tư vấn thiết kế và báo giá. Nếu sau 24 giờ bạn vẫn chưa nhận được liên hệ, mong bạn thông cảm và gọi hotline/Zalo
          {' '}{formatPhone(hotline)} để được hỗ trợ ngay.
        </p>
        <HotlineLinks hotline={hotline} />
      </div>
    );
  }
  if (inquiry.status === 'cancelled') {
    return (
      <div className="rounded-[18px] bg-danger-50 p-5 text-danger-800">
        <p className="font-bold flex items-center gap-2"><XCircle className="w-5 h-5" /> Yêu cầu chưa thể thực hiện</p>
        <p className="text-sm mt-2"><span className="font-semibold">Lý do:</span> {inquiry.cancelReason}</p>
        <p className="text-sm mt-1">Nếu cần trao đổi thêm, bạn vui lòng liên hệ hotline/Zalo {formatPhone(hotline)}.</p>
        <HotlineLinks hotline={hotline} />
      </div>
    );
  }
  return (
    <div className="rounded-[18px] bg-warning-50 p-5 text-warning-800">
      <p className="font-bold flex items-center gap-2"><Clock className="w-5 h-5" /> Đang chờ shop xác nhận</p>
      <p className="text-sm mt-2">
        {inquiry.overdue
          ? `Xin lỗi vì bạn phải chờ lâu. Bạn vui lòng gọi hoặc nhắn Zalo ${formatPhone(hotline)} để được hỗ trợ ngay.`
          : 'LoveTee sẽ xem yêu cầu và liên hệ bạn trong vòng 24 giờ. Bạn sẽ nhận được thông báo khi shop tiếp nhận.'}
      </p>
      {inquiry.overdue && <HotlineLinks hotline={hotline} />}
    </div>
  );
};

/** /me/custom/:id — one custom inquiry of the signed-in customer. */
const CustomInquiryDetail = () => {
  const { id } = useParams();
  const [inquiry, setInquiry] = useState(null);
  const [error, setError] = useState(null);
  const [hotline, setHotline] = useState(DEFAULT_HOTLINE);

  useEffect(() => {
    let cancelled = false;
    customInquiryApi.getMyDetail(id)
      .then((data) => !cancelled && setInquiry(data))
      .catch((err) => !cancelled && setError(err));
    customInquiryApi.getOptions().then((options) => !cancelled && options?.hotline && setHotline(options.hotline)).catch(() => {});
    return () => { cancelled = true; };
  }, [id]);

  if (error) {
    return error.status === 404 ? (
      <EmptyState title="Không tìm thấy yêu cầu" description="Yêu cầu không tồn tại hoặc không thuộc tài khoản của bạn."
        actionText="Yêu cầu custom của tôi" actionLink="/me/custom" />
    ) : <ErrorState title="Không tải được yêu cầu" message={error.message} />;
  }
  if (!inquiry) return <div className="space-y-3"><Skeleton className="h-10 w-1/2" /><Skeleton className="h-40 w-full" /></div>;

  return (
    <div className="space-y-5">
      <Link to="/me/custom" className="inline-flex items-center gap-1.5 text-sm text-warm-500 hover:text-primary-600">
        <ArrowLeft className="w-4 h-4" /> Yêu cầu custom của tôi
      </Link>
      <header className="flex flex-wrap items-center gap-3">
        <h2 className="text-2xl font-bold text-warm-900 font-mono">{inquiry.inquiryCode}</h2>
        <InquiryStatusBadge status={inquiry.status} />
        <span className="text-sm text-warm-500">Gửi lúc {formatDateTime(inquiry.createdAt, { seconds: false })}</span>
      </header>

      <StatusPanel inquiry={inquiry} hotline={hotline} />

      <div className="grid grid-cols-1 lg:grid-cols-5 gap-5">
        <Card className="lg:col-span-3 p-5"><InquiryInfo inquiry={inquiry} /></Card>
        <div className="lg:col-span-2 space-y-5">
          <Card className="p-5">
            <p className="text-xs font-semibold uppercase tracking-wider text-warm-500 mb-3">Ảnh tham khảo</p>
            <InquiryImages inquiry={inquiry} loadImage={customInquiryApi.getMyImage} columns="grid-cols-3" />
          </Card>
          <Card className="p-5 text-sm space-y-1.5">
            <p className="text-xs font-semibold uppercase tracking-wider text-warm-500 mb-2">Liên hệ của bạn</p>
            <p><span className="text-warm-500">Họ tên:</span> <span className="font-medium">{inquiry.contactName}</span></p>
            <p><span className="text-warm-500">Điện thoại:</span> <span className="font-medium">{formatPhone(inquiry.contactPhone)}</span></p>
            <p><span className="text-warm-500">Zalo:</span> <span className="font-medium">{formatPhone(inquiry.zaloPhone)}</span></p>
          </Card>
        </div>
      </div>
    </div>
  );
};

export default CustomInquiryDetail;
