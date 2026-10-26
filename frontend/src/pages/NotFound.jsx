import { Link } from 'react-router-dom';
import { SearchX } from 'lucide-react';

const NotFound = () => (
  <div className="min-h-[60vh] flex items-center justify-center px-4 py-16">
    <div className="text-center max-w-md">
      <div className="w-16 h-16 mx-auto mb-5 rounded-2xl bg-primary-50 text-primary-600 flex items-center justify-center">
        <SearchX className="w-8 h-8" />
      </div>
      <h1 className="text-2xl font-bold text-gray-900 mb-2">Không tìm thấy trang</h1>
      <p className="text-gray-500 text-sm mb-8">Đường dẫn không tồn tại hoặc đã được thay đổi.</p>
      <Link to="/" className="btn-primary">Về trang chủ</Link>
    </div>
  </div>
);

export default NotFound;
