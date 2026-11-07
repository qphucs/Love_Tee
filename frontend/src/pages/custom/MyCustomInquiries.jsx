import { Link } from 'react-router-dom';
import { ChevronRight, ImageIcon, Paintbrush, Plus } from 'lucide-react';
import { Button, Card, EmptyState, Skeleton } from '../../components/ui';
import ErrorState from '../../components/shared/ErrorState';
import Pagination from '../../components/shared/Pagination';
import { InquiryStatusBadge } from '../../components/custom-inquiry/InquiryInfo';
import usePaged from '../../hooks/usePaged';
import { customInquiryApi } from '../../services/customInquiryApi';
import { quantityText } from '../../utils/customInquiry';
import { formatDateTime } from '../../utils/formatDate';

/** /me/custom — the custom inquiries the customer sent, newest first. */
const MyCustomInquiries = () => {
  const { result, error, setPage, setSize } = usePaged((page, size) => customInquiryApi.getMine({ page, size }), 'mine');
  const items = result?.items || [];

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold text-warm-900">Yêu cầu custom</h2>
          <p className="text-sm text-warm-600 mt-1">Ý tưởng áo custom bạn đã gửi. Shop liên hệ trong vòng 24 giờ sau khi gửi.</p>
        </div>
        <Link to="/custom"><Button icon={Plus}>Gửi ý tưởng mới</Button></Link>
      </header>

      <Card className="p-4">
        {error ? <ErrorState title="Không tải được yêu cầu" message={error.message} />
          : !result ? <div className="space-y-3">{[0, 1, 2].map((key) => <Skeleton key={key} className="h-20 w-full" />)}</div>
            : items.length === 0 ? (
              <EmptyState icon={Paintbrush} title="Bắt đầu chiếc áo custom đầu tiên"
                description="Gửi ý tưởng và ảnh tham khảo, LoveTee sẽ gọi tư vấn và báo giá cho bạn."
                action={<Link to="/custom"><Button icon={Plus}>Gửi ý tưởng</Button></Link>} />
            ) : (
              <ul className="divide-y divide-warm-100">
                {items.map((item) => (
                  <li key={item.inquiryId}>
                    <Link to={`/me/custom/${item.inquiryId}`} className="flex items-center gap-3 py-3 px-1 hover:bg-warm-50 rounded-[12px]">
                      <div className="flex-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono font-semibold text-ink">{item.inquiryCode}</span>
                          <InquiryStatusBadge status={item.status} size="sm" />
                        </div>
                        <p className="text-sm text-warm-700 truncate mt-0.5">{item.descriptionPreview}</p>
                        <p className="text-xs text-warm-500 mt-0.5 flex flex-wrap items-center gap-x-2">
                          <span>{quantityText(item.quantityType, item.groupSize)}</span>
                          {item.imageCount > 0 && <span className="inline-flex items-center gap-1"><ImageIcon className="w-3 h-3" />{item.imageCount} ảnh</span>}
                          <span>Gửi lúc {formatDateTime(item.createdAt, { seconds: false })}</span>
                        </p>
                      </div>
                      <ChevronRight className="w-4 h-4 text-warm-400 shrink-0" />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
        {result && result.totalItems > 0 && (
          <Pagination className="mt-3" page={result.page} size={result.size} totalItems={result.totalItems}
            totalPages={result.totalPages} onPageChange={setPage} onSizeChange={setSize} />
        )}
      </Card>
    </div>
  );
};

export default MyCustomInquiries;
